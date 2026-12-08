use std::collections::HashMap;
use std::path::PathBuf;

use openrize_core::ai::chat::{self, ModelPrompt, Proposal};
use openrize_core::ai::prompt::{self, LlmRequest};
use serde::Deserialize;
use serde_json::{json, Value};

use super::provider::{
    Availability, Capabilities, Classified, Egress, EmbedModel, Provider, ProviderId, ProviderKind,
};
use super::sidecar::{self, Sidecar};

pub struct AppleProvider {
    sidecar: Sidecar,
}

impl AppleProvider {
    pub fn new() -> Self {
        Self {
            sidecar: Sidecar::new(),
        }
    }

    #[cfg_attr(not(test), allow(dead_code))]
    pub fn at(path: PathBuf) -> Self {
        Self {
            sidecar: Sidecar::at(path),
        }
    }

    pub fn is_installed(&self) -> bool {
        self.sidecar.is_installed()
    }

    pub fn sidecar_capabilities(&self) -> Option<&sidecar::Capabilities> {
        self.sidecar.capabilities()
    }

    pub fn sidecar_mut(&mut self) -> &mut Sidecar {
        &mut self.sidecar
    }
}

pub fn id_for(caps: Option<&sidecar::Capabilities>) -> ProviderId {
    let model = match caps {
        Some(caps) => format!("{}:{}", caps.os, caps.llm),
        None => "unknown:unknown".to_string(),
    };
    ProviderId {
        kind: ProviderKind::Apple,
        model,
    }
}

pub fn capabilities_of(caps: &sidecar::Capabilities) -> Capabilities {
    Capabilities {
        llm: if caps.llm == "available" {
            Availability::Ready
        } else {
            Availability::Unavailable(caps.llm.clone())
        },
        embed: caps.embed.then(|| EmbedModel {
            dimension: caps.embed_dimension,
            model: format!("nlembedding-en-r{}", caps.embed_revision),
        }),
        personal: caps.personal,
        egress: Egress::OnDevice,
    }
}

fn classify_params(request: &LlmRequest, samples: u32, temperature: Option<f64>) -> Value {
    let built = prompt::build(request);
    let mut params = json!({
        "instructions": built.system,
        "prompt": built.user,
        "fields": prompt::fields(request),
        "samples": samples,
    });
    if let Some(temperature) = temperature {
        params["temperature"] = json!(temperature);
    }
    params
}

fn parse_params(prompt: &ModelPrompt) -> Value {
    json!({
        "instructions": prompt.system,
        "prompt": prompt.user,
        "fields": chat::fields(),
        "samples": 1,
    })
}

fn proposal(mut reply: ClassifyReply) -> Result<Proposal, String> {
    if reply.samples.is_empty() {
        return Err("the on-device model returned no answer".to_string());
    }
    let mut fields = reply.samples.swap_remove(0);
    let mut take = |key: &str| fields.remove(key).unwrap_or_default();
    Ok(Proposal {
        command: take("command"),
        timer: take("timer"),
        project: take("project"),
        length: take("for"),
        when: take("when"),
        description: take("description"),
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ClassifyReply {
    samples: Vec<HashMap<String, String>>,
    #[serde(default)]
    latency_ms: u64,
}

fn classified(reply: ClassifyReply, request: &LlmRequest) -> Result<Classified, String> {
    if reply.samples.is_empty() {
        return Err("the on-device model returned no samples".to_string());
    }
    let samples: Vec<prompt::Sample> = reply
        .samples
        .iter()
        .map(|fields| prompt::sample_from(|key| fields.get(key).map(String::as_str), request))
        .collect();
    let (category, project, description) = prompt::tally(&samples, request.projects.is_some());
    Ok(Classified {
        category,
        project,
        description,
        samples: samples.len() as u32,
        latency_ms: reply.latency_ms,
    })
}

impl Provider for AppleProvider {
    fn id(&self) -> ProviderId {
        id_for(self.sidecar.capabilities())
    }

    fn capabilities(&mut self) -> Result<Capabilities, String> {
        self.sidecar.probe().map(|caps| capabilities_of(&caps))
    }

    fn classify(
        &mut self,
        request: &LlmRequest,
        samples: u32,
        temperature: Option<f64>,
    ) -> Result<Classified, String> {
        let reply: ClassifyReply = self.sidecar.call(
            "classify",
            classify_params(request, samples, temperature),
            sidecar::TIMEOUT_CLASSIFY,
        )?;
        classified(reply, request)
    }

    fn embed(&mut self, texts: &[String]) -> Result<Vec<Option<Vec<f32>>>, String> {
        #[derive(Deserialize)]
        struct Embedded {
            vectors: Vec<Option<Vec<f32>>>,
        }
        let reply: Embedded =
            self.sidecar
                .call("embed", json!({ "texts": texts }), sidecar::TIMEOUT_QUICK)?;
        Ok(reply.vectors)
    }

    fn parse(&mut self, prompt: &ModelPrompt) -> Result<Proposal, String> {
        let reply: ClassifyReply =
            self.sidecar
                .call("classify", parse_params(prompt), sidecar::TIMEOUT_CLASSIFY)?;
        proposal(reply)
    }

    fn pid(&self) -> Option<u32> {
        self.sidecar.pid()
    }

    fn is_running(&self) -> bool {
        self.sidecar.is_running()
    }

    fn stop_if_idle(&mut self) -> bool {
        self.sidecar.stop_if_idle()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn caps(llm: &str) -> sidecar::Capabilities {
        sidecar::Capabilities {
            llm: llm.to_string(),
            embed: true,
            embed_dimension: 512,
            embed_revision: 2,
            personal: true,
            os: "26.1".to_string(),
            version: "1".to_string(),
        }
    }

    fn choice(id: &str, name: &str) -> prompt::Choice {
        prompt::Choice {
            id: id.into(),
            name: name.into(),
            description: None,
            hint: None,
        }
    }

    fn request() -> LlmRequest {
        LlmRequest {
            features: "Apps: Xcode 70%, Terminal 30%".into(),
            categories: vec![choice("c1", "Coding"), choice("c2", "Email")],
            projects: Some(vec![choice("p1", "Alpha"), choice("p2", "Alpha")]),
            examples: vec![prompt::Example {
                features: "Apps: Mail 90%".into(),
                category: "Email".into(),
                project: None,
            }],
            custom: "Be terse.".into(),
        }
    }

    #[test]
    fn apples_model_is_asked_the_prompt_rust_builds() {
        let request = request();
        let built = prompt::build(&request);
        let params = classify_params(&request, 3, Some(0.7));
        assert_eq!(params["instructions"], built.system);
        assert_eq!(params["prompt"], built.user);
        assert_eq!(params["fields"], json!(prompt::fields(&request)));
        assert_eq!(
            params["fields"][2]["choices"],
            json!(["Alpha", "Alpha (2)", "No project"])
        );
        assert_eq!(params["samples"], 3);
        assert_eq!(params["temperature"], 0.7);
        assert!(classify_params(&request, 1, None)
            .get("temperature")
            .is_none());
    }

    #[test]
    fn apples_samples_are_counted_as_the_local_models_are() {
        let request = request();
        let sample = |category: &str, project: &str, description: &str| {
            HashMap::from([
                ("category".to_string(), category.to_string()),
                ("project".to_string(), project.to_string()),
                ("description".to_string(), description.to_string()),
            ])
        };
        let reply = ClassifyReply {
            samples: vec![
                sample("Coding", "Alpha (2)", "Shipped the release"),
                sample("Gardening", "Beta", "Shipped the release"),
                sample("Coding", "No project", ""),
            ],
            latency_ms: 42,
        };
        let classified = classified(reply, &request).unwrap();
        assert_eq!(classified.samples, 3);
        assert_eq!(classified.latency_ms, 42);
        assert_eq!(classified.category.samples, 3);
        assert_eq!(
            classified.category.counts,
            HashMap::from([(Some("c1".to_string()), 2)])
        );
        let project = classified.project.unwrap();
        assert_eq!(
            project.counts,
            HashMap::from([(Some("p2".to_string()), 1), (None, 2)])
        );
        assert_eq!(
            classified.description.as_deref(),
            Some("Shipped the release")
        );

        let local: Vec<prompt::Sample> = [
            r#"{"category":"Coding","project":"Alpha (2)","description":"Shipped the release"}"#,
            r#"{"category":"Gardening","project":"Beta","description":"Shipped the release"}"#,
            r#"{"category":"Coding","project":"No project","description":""}"#,
        ]
        .iter()
        .map(|reply| prompt::parse_reply(reply, &request).unwrap())
        .collect();
        let (category, project, description) = prompt::tally(&local, true);
        assert_eq!(category.counts, classified.category.counts);
        assert_eq!(
            project.unwrap().counts,
            HashMap::from([(Some("p2".to_string()), 1), (None, 2)])
        );
        assert_eq!(description, classified.description);
    }

    #[test]
    fn apples_model_is_asked_for_one_greedy_command() {
        let prompt = chat::prompt("start headspan", &[]);
        let params = parse_params(&prompt);
        assert_eq!(params["instructions"], prompt.system);
        assert_eq!(params["prompt"], "Message: start headspan");
        assert_eq!(params["samples"], 1);
        assert!(params.get("temperature").is_none());
        assert_eq!(params["fields"][0]["name"], "command");
        assert_eq!(params["fields"][3]["name"], "for");

        let reply = ClassifyReply {
            samples: vec![HashMap::from([
                ("command".to_string(), "timers start".to_string()),
                ("timer".to_string(), "headspan".to_string()),
                ("for".to_string(), String::new()),
            ])],
            latency_ms: 700,
        };
        let parsed = proposal(reply).unwrap();
        assert_eq!(parsed.command, "timers start");
        assert_eq!(parsed.timer, "headspan");
        assert!(parsed.when.is_empty());
        assert!(proposal(ClassifyReply {
            samples: vec![],
            latency_ms: 0
        })
        .is_err());
    }

    #[test]
    fn a_reply_without_samples_is_an_error() {
        let reply = ClassifyReply {
            samples: vec![],
            latency_ms: 0,
        };
        assert!(classified(reply, &request()).is_err());
    }

    #[test]
    fn the_tag_keeps_todays_model_version_form() {
        assert_eq!(id_for(Some(&caps("available"))).tag(), "fm:26.1:available");
    }

    #[test]
    fn capabilities_map_from_the_sidecar() {
        let ready = capabilities_of(&caps("available"));
        assert!(ready.llm.is_ready());
        assert_eq!(
            ready.embed,
            Some(EmbedModel {
                dimension: 512,
                model: "nlembedding-en-r2".to_string()
            })
        );
        assert_eq!(
            capabilities_of(&caps("modelNotReady")).llm,
            Availability::Unavailable("modelNotReady".to_string())
        );
    }
}
