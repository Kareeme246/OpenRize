use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(not(any(target_os = "macos", windows)), allow(dead_code))]
pub enum LoginItemState {
    Enabled,
    Disabled,
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    RequiresApproval,
    #[cfg_attr(windows, allow(dead_code))]
    Unsupported,
}

#[cfg_attr(target_os = "macos", path = "login_item/macos.rs")]
#[cfg_attr(windows, path = "login_item/windows.rs")]
#[cfg_attr(
    not(any(target_os = "macos", windows)),
    path = "login_item/unsupported.rs"
)]
mod imp;

pub fn state() -> LoginItemState {
    imp::state()
}

pub fn refresh() {
    imp::refresh();
}

pub fn set(enabled: bool) -> Result<LoginItemState, String> {
    let current = state();
    let already = match current {
        LoginItemState::Enabled | LoginItemState::RequiresApproval => enabled,
        LoginItemState::Disabled => !enabled,
        LoginItemState::Unsupported => false,
    };
    if !already {
        imp::set(enabled)?;
    }
    Ok(state())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn states_serialize_for_the_frontend() {
        assert_eq!(
            serde_json::to_string(&LoginItemState::RequiresApproval).unwrap(),
            "\"requiresApproval\""
        );
        assert_eq!(
            serde_json::to_string(&LoginItemState::Unsupported).unwrap(),
            "\"unsupported\""
        );
    }
}
