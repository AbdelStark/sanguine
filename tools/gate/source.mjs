// What the gates that scan Blood sources share.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

// The gate could not do its work: exit code 2.
export class CannotRun extends Error {}

// The compiler accepts white space and comments between the parts of a token, so the scans do too.
export const GAP = String.raw`(?:\s|//[^\n]*)`;

export const lineAt = (text, index) => text.slice(0, index).split("\n").length;
const spaces = (s) => s.replace(/[^\n]/g, " ");
const strings = /"(?:\\.|[^"\\\n])*"|\/\/[^\n]*/g;
// Same length and lines as the source, without comments, and in the second form without string contents.
export const uncommented = (text) => text.replace(strings, (s) => (s[0] === "/" ? spaces(s) : s));
export const bare = (text) => text.replace(strings, spaces);

// The `.blood` files under some folders. Untracked files count: a violation is reported before the file is added.
export function sources(root, folders) {
  const git = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...folders], { cwd: root, encoding: "utf8" });
  if (git.error || git.status !== 0) throw new CannotRun(`git ls-files: ${git.error?.message ?? git.stderr.trim()}`);
  return [...new Set(git.stdout.split("\0"))].filter((f) => f.endsWith(".blood") && existsSync(join(root, f))).sort();
}
