use openrize_core::ai::arbiter::Votes;
use openrize_core::ai::chat::{ModelPrompt, Proposal};
use openrize_core::ai::prompt::{LlmRequest, PROMPT_VERSION};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProviderKind {
    Apple,
    Local,
    None,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProviderId {
    pub kind: ProviderKind,
    pub model: String,
}

impl ProviderId {
    pub fn tag(&self) -> String {
        match self.kind {
            ProviderKind::Apple => format!("fm:{}", self.model),
            ProviderKind::Local => format!("local:{} p{PROMPT_VERSION}", self.model),
            ProviderKind::None => "none".to_string(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Egress {
    OnDevice,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Availability {
    Ready,
    Unavailable(String),
}

impl Availability {
    pub fn is_ready(&self) -> bool {
        matches!(self, Availability::Ready)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EmbedModel {
    pub dimension: usize,
    pub model: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Capabilities {
    pub llm: Availability,
    pub embed: Option<EmbedModel>,
    pub personal: bool,
    pub egress: Egress,
}

#[derive(Debug, Clone)]
pub struct Classified {
    pub category: Votes,
    pub project: Option<Votes>,
    pub description: Option<String>,
    pub samples: u32,
    pub latency_ms: u64,
}

pub trait Provider: Send {
    fn id(&self) -> ProviderId;

    fn capabilities(&mut self) -> Result<Capabilities, String>;

    fn classify(
        &mut self,
        request: &LlmRequest,
        samples: u32,
        temperature: Option<f64>,
    ) -> Result<Classified, String>;

    fn embed(&mut self, texts: &[String]) -> Result<Vec<Option<Vec<f32>>>, String>;

    fn parse(&mut self, prompt: &ModelPrompt) -> Result<Proposal, String>;

    fn start(&mut self) -> Result<(), String> {
        Ok(())
    }

    fn pid(&self) -> Option<u32>;

    fn is_running(&self) -> bool;

    fn stop_if_idle(&mut self) -> bool;
}
