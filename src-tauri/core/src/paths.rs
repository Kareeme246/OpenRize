use std::path::{Path, PathBuf};

use crate::APP_IDENTIFIER;

pub const DATABASE_FILE: &str = "activity.db";

pub const LOCK_FILE: &str = "app.lock";

pub const ACCOUNTS_FILE: &str = "accounts.json";

pub const SWITCH_FILE: &str = "switch.json";

pub const CONFIG_DIR: &str = "config";

pub const ACCOUNTS_DIR: &str = "accounts";

pub const MODELS_DIR: &str = "models";

pub const ML_DIR: &str = "ml";

pub fn app_data_dir() -> Option<PathBuf> {
    let local = local_data_dir()?;
    Some(match legacy_data_dir() {
        Some(legacy) => crate::data_location::choose(&legacy, &local),
        None => local,
    })
}

pub fn local_data_dir() -> Option<PathBuf> {
    dirs::data_local_dir().map(|dir| dir.join(APP_IDENTIFIER))
}

pub fn model_file(models_dir: &Path, name: &str) -> Option<PathBuf> {
    let mut parts = Path::new(name).components();
    let plain = matches!(
        (parts.next(), parts.next()),
        (Some(std::path::Component::Normal(part)), None) if part == name
    );
    plain.then(|| models_dir.join(name))
}

pub fn model_artifact(ml_dir: &Path, stored: &str) -> Option<PathBuf> {
    let artifact = Path::new(stored)
        .canonicalize()
        .ok()
        .zip(ml_dir.canonicalize().ok())
        .filter(|(path, ml_dir)| {
            path.parent() == Some(ml_dir) && path.extension().is_some_and(|ext| ext == "mlmodelc")
        })
        .map(|(path, _)| path);
    if artifact.is_none() {
        eprintln!("ignoring a model path that is not a model in {ml_dir:?}: {stored}");
    }
    artifact
}

pub fn legacy_data_dir() -> Option<PathBuf> {
    if cfg!(windows) {
        dirs::data_dir().map(|dir| dir.join(APP_IDENTIFIER))
    } else {
        None
    }
}

pub fn app_cache_dir() -> Option<PathBuf> {
    dirs::cache_dir().map(|dir| dir.join(APP_IDENTIFIER))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_model_setting_must_be_a_plain_file_name() {
        let dir = Path::new("models");
        assert_eq!(model_file(dir, "tiny.gguf"), Some(dir.join("tiny.gguf")));
        for name in ["", ".", "..", "../x.gguf", "a/b.gguf", "/etc/passwd"] {
            assert_eq!(model_file(dir, name), None, "{name}");
        }
    }

    #[test]
    fn a_stored_model_path_must_be_a_model_directly_inside_the_ml_folder() {
        let root = std::env::temp_dir().join(format!("openrize-paths-{}", std::process::id()));
        let ml = root.join(ML_DIR);
        let model = ml.join("category-1.mlmodelc");
        let nested = ml.join("deeper").join("project-1.mlmodelc");
        let outside = root.join("victim.mlmodelc");
        for dir in [&model, &nested, &outside, &ml.join("notes")] {
            std::fs::create_dir_all(dir).unwrap();
        }
        let stored = |path: &Path| path.to_string_lossy().to_string();

        assert_eq!(
            model_artifact(&ml, &stored(&model)),
            Some(model.canonicalize().unwrap())
        );
        let rejected = [
            stored(&root),
            stored(&ml),
            stored(&outside),
            stored(&nested),
            stored(&ml.join("notes")),
            stored(&ml.join("missing.mlmodelc")),
            stored(&ml.join("..").join("victim.mlmodelc")),
            "category-1.mlmodelc".to_string(),
            String::new(),
        ];
        for path in &rejected {
            assert_eq!(model_artifact(&ml, path), None, "{path}");
        }
        #[cfg(unix)]
        {
            let link = ml.join("link.mlmodelc");
            std::os::unix::fs::symlink(&outside, &link).unwrap();
            assert_eq!(model_artifact(&ml, &stored(&link)), None);
        }
        let _ = std::fs::remove_dir_all(root);
    }
}
