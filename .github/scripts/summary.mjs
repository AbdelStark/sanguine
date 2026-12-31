#!/usr/bin/env node
// Prints a conformance report as Markdown for the summary of a job (RFC-0021, OB-5).
// Usage: summary.mjs REPORT    Exit: 0 printed, 2 could not read the report.
import { readFileSync } from "node:fs";

const SHOWN = 64; // The differential report has the same limit. A summary page holds 1 MiB.

function plain(v) {
  if (v === undefined || v === null) throw new Error("a member is missing");
  return String(v).replace(/\s+/g, " ");
}

// A value of a report is data: nothing in it may act as Markdown or HTML.
const text = (v) => plain(v).replace(/[\\`*_{}[\]<>()#+!|~&]/g, "\\$&");

function table(head, rows) {
  const line = (cells) => `| ${cells.map(text).join(" | ")} |`;
  return [line(head), `|${"---|".repeat(head.length)}`, ...rows.map(line), ""];
}

// The four spaces of a code block, inside a list item. No character is special in it.
const command = (v) => ["", `      ${plain(v)}`, ""];

const place = (f) => [f.member === undefined ? "" : `, ${text(f.member)}`, f.offset === undefined ? "" : ` at offset ${text(f.offset)}`, f.component === undefined ? "" : ` (${text(f.component)})`].join("");

const failures = (total, listed, print) => [
  ...listed.slice(0, SHOWN).flatMap((f) => [`- ${print(f)}`, ...command(f.reproduce)]),
  ...(total > Math.min(listed.length, SHOWN) ? [`${total - Math.min(listed.length, SHOWN)} more in the report.`, ""] : []),
];

function kat(r) {
  const skipped = (s) => Object.values(s.skipped).reduce((a, b) => a + b, 0);
  return [
    `#### ${text(r.set)}: ${text(r.result)}`, "",
    ...table(["Parameter set", "Passed", "Failed", "Skipped by scope"], r.by_parameter_set.map((s) => [s.profile, s.passed, s.failed, skipped(s)])),
    ...(r.counts_match ? [] : ["The counts are not those of the lock file.", ""]),
    ...failures(r.totals.failed, r.failures, (f) => `${text(f.parameter_set)}, ${f.tg_id === undefined ? "" : `group ${text(f.tg_id)}, `}case ${text(f.tc_id ?? f.case)}: ${text(f.reason)}${place(f)}`),
  ];
}

function diff(r) {
  return [
    `#### Replay on ${text(r.target)}: ${text(r.result)}`, "",
    ...table(["Suite", "Records", "Mismatches"], r.suites.map((s) => [s.suite, s.records, s.mismatches])),
    ...r.seeds.map((s) => `- seed of ${text(s.suite)}: ${text(s.seed)}`), "",
    ...(r.coverage.missing.length ? [`Points without a record: ${r.coverage.missing.map(text).join(", ")}`, ""] : []),
    ...(r.constants.differences.length ? [`Constants that differ: ${r.constants.differences.map(text).join(", ")}`, ""] : []),
    ...failures(r.mismatch_total, r.mismatches, (m) =>
      `${text(m.point)}${m.profile === undefined ? "" : `, ${text(m.profile)}`}, case ${text(m.case)}${m.seed === undefined ? "" : `, seed ${text(m.seed)}`}: ${text(m.kind)}${m.outcome === undefined ? "" : ` ${text(m.outcome)}`}${place(m)}`),
  ];
}

function golf(r) {
  const failed = r.vectors.filter((v) => v.failed.length);
  return [
    `#### Checker on ${text(r.input.file)}: ${text(r.result)}`, "",
    ...table(["Profile", "Path", "Ceiling", "In scope", "Within", "Above", "Fewest", "Most"], r.cells.map((c) =>
      [c.profile, c.path, c.enforced ? "enforced" : "reported", c.in_scope, c.within, c.exceeds_ceiling, c.min_compressions, c.max_compressions])),
    ...(r.missing_cells ? [`Cells without a valid record: ${r.missing_cells.map(text).join(", ")}`, ""] : []),
    ...failed.slice(0, SHOWN).map((v) => `- ${text(v.profile)}, case ${text(v.case)}: ${v.failed.map(text).join(", ")}`),
    ...(failed.length > SHOWN ? [`${failed.length - SHOWN} more in the report.`] : []),
  ];
}

const RENDER = { "sanguine.kat-report/v1": kat, "sanguine.diff-report/v1": diff, "sanguine.golf-report/v1": golf };

try {
  const report = JSON.parse(readFileSync(process.argv[2], "utf8"));
  if (!Object.hasOwn(RENDER, report?.schema)) throw new Error(`no summary for the schema ${report?.schema}`);
  console.log(RENDER[report.schema](report).join("\n"));
} catch (e) {
  console.error(`summary: ${process.argv[2]}: ${e.message}`);
  process.exitCode = 2;
}
