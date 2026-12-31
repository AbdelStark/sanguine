// What the tests of the golden set and of the generator share.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../../", import.meta.url));

// Runs the executable that `lake build` leaves in the package.
export function run(...args) {
  const result = spawnSync(join(root, "spec/.lake/build/bin/sanguine-spec"), args,
    { encoding: "utf8", maxBuffer: 2 ** 28 });
  assert.ifError(result.error);
  return result;
}

const read = (name) => JSON.parse(readFileSync(join(root, "vectors/schema", name), "utf8"));
const known = new Set(["$schema", "$id", "$defs", "$ref", "type", "required", "additionalProperties", "properties",
  "const", "enum", "minimum", "maximum", "pattern", "oneOf", "items", "minItems", "maxItems"]);

// The part of JSON Schema that the schemas of this repository use. A keyword outside it is an error, not a pass.
export function validator(name) {
  const schema = read(name);
  return (value) => check(value, schema, schema);
}

export const valid = validator("trace.v1.schema.json");

function check(value, rule, schema) {
  for (const keyword of Object.keys(rule)) assert.ok(known.has(keyword), `keyword ${keyword} is not supported`);
  if (rule.$ref) return check(value, schema.$defs[rule.$ref.replace("#/$defs/", "")], schema);
  if ("const" in rule && value !== rule.const) return false;
  if (rule.enum && !rule.enum.includes(value)) return false;
  if (rule.oneOf && rule.oneOf.filter((option) => check(value, option, schema)).length !== 1) return false;
  if (rule.type === "integer")
    return Number.isInteger(value) && value >= (rule.minimum ?? -Infinity) && value <= (rule.maximum ?? Infinity);
  if (rule.type === "string") return typeof value === "string" && new RegExp(rule.pattern ?? "").test(value);
  if (rule.type === "boolean") return typeof value === "boolean";
  if (rule.type === "array")
    return Array.isArray(value) && value.length >= (rule.minItems ?? 0) && value.length <= (rule.maxItems ?? Infinity) && value.every((item) => check(item, rule.items, schema));
  if (rule.type !== undefined && rule.type !== "object") throw new Error(`type ${rule.type} is not supported`);
  if (rule.type !== "object") return true;
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return (rule.required ?? []).every((name) => name in value) && Object.entries(value).every(([name, member]) => {
    const own = rule.properties?.[name] ?? rule.additionalProperties;
    return own === false ? false : own === undefined || check(member, own, schema);
  });
}

// Rules TR-2 and TR-3 of RFC-0016.
export function canonical({ v, suite, case: number, point, profile, in: input, out, expect, seed }) {
  const sorted = (members) => Object.fromEntries(Object.entries(members).sort(([a], [b]) => (a < b ? -1 : 1)));
  return JSON.stringify({ v, suite, case: number, point, profile, in: sorted(input), out: sorted(out), expect, seed });
}
