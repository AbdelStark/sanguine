// Writes RESULTS.md from the documents in results/.
//
// node bench/versus/report.mjs [--check]

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTROL, LANE_TITLES, caseTitle, control, readResults, rows, time } from "./lib/tables.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, "RESULTS.md");
const percent = (share) => `${(100 * share).toFixed(share < 0.001 ? 2 : 1)} percent`;
const number = (r) => (r >= 100 ? r.toFixed(0) : r >= 10 ? r.toFixed(1) : r.toFixed(2));

/** Natural order, so that ML-KEM-512 comes before ML-KEM-1024. */
const order = (a, b) => a.localeCompare(b, "en", { numeric: true });

function caseSection(document, id) {
  const out = [`### ${caseTitle(id)}`, "", `\`${id}\``, ""];
  for (const lane of Object.keys(LANE_TITLES)) {
    const list = rows(document, id, lane);
    if (list.length < 2) continue;
    out.push(`| ${lane[0].toUpperCase()}${lane.slice(1)} | Language | Time | 95% interval | sanguine = 1 | 95% interval |`, "|---|---|--:|--:|--:|--:|");
    for (const { entry, own, median, interval, relative, check } of list) {
      const name = `${entry.library}${check === "round-trip" ? " (randomised)" : ""}`;
      out.push(`| ${own ? `**${name}**` : name} | ${entry.language} | ${time(median)} | ${time(interval[0])} to ${time(interval[1])} | ${own ? "**1**" : number(relative.ratio)} | ${own ? "" : `${number(relative.interval[0])} to ${number(relative.interval[1])}`} |`);
    }
    out.push("");
  }
  return out;
}

function documentSection(document) {
  const { machine, settings } = document;
  const again = control(document);
  const facts = [
    ["Machine", `${machine.cpu}, ${machine.virtual ? "virtual machine, " : ""}${machine.processors} processors, pinned to processor ${machine.pinned_to}`],
    ["CPU features used by libraries", machine.features.join(", ")],
    ["System", `${machine.os}, Linux ${machine.kernel}`],
    ["Started", `${document.started_at}, took ${document.minutes} minutes`],
    ["Rounds", `${settings.rounds}, one process per library, case and round, in random order (seed ${settings.seed})`],
    ["Stolen processor time", percent(document.stolen_time)],
    ["sanguine", `tree \`${document.library_tree.slice(0, 12)}\` of \`pkg/sanguine\``],
    ["Control: sanguine against itself", `${again.cases} cases; typical difference ${percent(again.typical)}, largest ${percent(again.largest)}; the interval misses 1 in ${again.outside}`],
  ];
  const out = [`## ${document.label}`, "", "| | |", "|---|---|", ...facts.map(([name, value]) => `| ${name} | ${value} |`), ""];
  for (const id of Object.keys(document.cases).sort(order)) out.push(...caseSection(document, id));
  return out;
}

const documents = readResults(join(here, "results"));
const implementations = new Map(documents.flatMap((d) => d.implementations.filter(({ id }) => id !== CONTROL).map((entry) => [entry.id, entry])));
const text = [
  "# Results",
  "",
  "Written by `node bench/versus/report.mjs` from the files in [results/](results). Do not edit.",
  "",
  "Lower is better everywhere. A time is the median over the rounds. The last two columns divide the time by the one of sanguine in the same table: 0.5 takes half as long, 2 takes twice as long. If the interval contains 1, the two are not told apart. [README.md](README.md) explains the method and its limits.",
  "",
  "**sanguine must not be used to protect real data, keys or funds.** A fast result here says nothing about safety.",
  "",
  ...documents.flatMap(documentSection),
  "## Libraries and builds",
  "",
  "| Library | Version | Lane | Build | Notes |",
  "|---|---|---|---|---|",
  ...[...implementations.values()].map((e) => `| [${e.library}](${e.source}) | ${e.version} | ${e.lane} | ${e.build.replaceAll("|", "\\|")} | ${[e.private_key === "seed" ? "Reads private keys as seeds." : "", e.notes].filter(Boolean).join(" ").replaceAll("|", "\\|")} |`),
  "",
].join("\n");

if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== text) {
    console.error("RESULTS.md is not what report.mjs writes");
    process.exitCode = 1;
  }
} else writeFileSync(file, text);
