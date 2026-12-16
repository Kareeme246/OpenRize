import { useState } from "react";
import { Toggle } from "../../components/SegmentedControl";
import { writeLocal } from "../../lib/localStore";
import { HAS_PERMISSIONS } from "../../lib/platform";
import { DevToolsSetting } from "./DevToolsSetting";
import { SettingGroup, SettingRow } from "./SettingParts";

const ADVANCED_DEVELOPER_MODE_KEY = "openrize.advancedDeveloperMode";

function readAdvancedDeveloperMode(): boolean {
  try {
    return window.localStorage.getItem(ADVANCED_DEVELOPER_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeAdvancedDeveloperMode(on: boolean): void {
  writeLocal(ADVANCED_DEVELOPER_MODE_KEY, on ? "1" : "0");
}

export function DeveloperSection() {
  const [enabled, setEnabled] = useState(readAdvancedDeveloperMode);

  const change = (on: boolean): void => {
    setEnabled(on);
    writeAdvancedDeveloperMode(on);
  };

  return (
    <div className="flex flex-col gap-4">
      <SettingGroup title="Advanced Developer Mode">
        <SettingRow
          title="Advanced Developer Mode"
          description="Show developer tools in this dev build. Kept on this device."
        >
          <Toggle
            checked={enabled}
            label="Advanced Developer Mode"
            onChange={change}
          />
        </SettingRow>
      </SettingGroup>
      {enabled && HAS_PERMISSIONS && <DevToolsSetting />}
    </div>
  );
}
