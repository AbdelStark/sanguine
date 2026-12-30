// What the gates that scan Blood sources share.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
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

// The output of `blood --json map` with some flags, or the saved output in `file`.
export function bloodMap(root, file, flags) {
  let text;
  if (file) text = readFileSync(file, "utf8");
  else {
    const r = spawnSync("blood", ["--json", "--frozen", "map", ...flags], { cwd: root, encoding: "utf8", maxBuffer: 2 ** 28 });
    if (r.error) throw new CannotRun(`blood: ${r.error.message}`);
    text = r.stdout;
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new CannotRun("the map is not JSON");
  }
}

// The tier table of RFC-0002, from layering.rules: the tier of each library folder and the folders it may depend on, and
// the folders of other packages.
export function layeringRules(dir) {
  const tiers = new Map();
  const packages = [];
  for (const line of readFileSync(join(dir, "layering.rules"), "utf8").split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const rule = /^([012]) (\S+):((?: \S+)*)$/.exec(line);
    const other = /^package (\S+)$/.exec(line);
    if (rule) tiers.set(rule[2], { tier: Number(rule[1]), to: rule[3].split(" ").filter(Boolean) });
    else if (other) packages.push(other[1]);
    else throw new CannotRun(`layering.rules: cannot parse ${line}`);
  }
  return { tiers, packages };
}
