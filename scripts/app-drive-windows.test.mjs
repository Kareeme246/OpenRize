import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = join(REPO_ROOT, "scripts", "app-drive-windows.mjs");
const IDENTIFIER = "com.offlinestudios.openrize.drive7";

test("stop deletes a session's Local AppData folder and leaves Roaming alone", (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "app-drive-windows-test-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const roaming = join(root, "roaming", IDENTIFIER);
  const local = join(root, "local", IDENTIFIER);
  const workspace = createHash("sha1").update(REPO_ROOT.toLowerCase()).digest("hex").slice(0, 10);
  const session = join(root, "tmp", "openrize-app-drive", workspace, "d7");
  for (const dir of [roaming, local, session]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(session, "meta.json"), JSON.stringify({ id: "d7", identifier: IDENTIFIER, pid: 2 ** 22 + 7 }));

  const run = spawnSync(process.execPath, [SCRIPT, "stop", "--all", "--dry-run", "--json"], {
    encoding: "utf8",
    env: {
      ...process.env,
      TMPDIR: join(root, "tmp"),
      TEMP: join(root, "tmp"),
      TMP: join(root, "tmp"),
      APPDATA: join(root, "roaming"),
      LOCALAPPDATA: join(root, "local"),
    },
  });
  assert.equal(run.status, 0, run.stderr);
  const [plan] = JSON.parse(run.stdout).sessions;
  assert.deepEqual(plan.deleted, [local, session]);
});
