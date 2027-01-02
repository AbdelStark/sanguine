# RFC-0020: Site, Docs and Playground

- Status: Accepted
- Authors: AbdelStark
- Created: 2026-12-30
- Target milestone: v0.1-M6 Benchmarks, docs, playground

## Summary

The project site is a static site with no client framework and no third-party resource at run
time. It has a landing page, documentation pages rendered from Markdown at build time, a
benchmark page that displays the `sanguine.bench/v1` documents of the deploying CI run, and a
playground. The playground runs the `sanguine.wasm` built from the same commit inside a Web
Worker and talks to it through a small message protocol, `sanguine.playground/v1`. This RFC fixes
the page list, the build pipeline, the Worker architecture and protocol, the example catalogue,
the security and accessibility requirements, the integrity display and the tests.

## Motivation

PRD section 2 lists the site content: a landing page with the compatibility model, schemes, proof
status and latest benchmark numbers; developer documentation; and a playground with five named
examples. PRD section 3, FR10 adds four constraints: the playground executes real exports of a
module built from the same commit, never JavaScript cryptography; live entropy comes from
`crypto.getRandomValues`; the replay, state and validation layers are bound to controls; and
everything runs in a Web Worker so that slow hash-based signatures never block the page.
Deployment happens only after every gate succeeds.

A demonstration site for cryptography carries two specific risks. A reader may take the library
for production software (risk R-8 in [00 — Overview](../spec/00-overview.md#risk-register)), and a
site that loads code from elsewhere cannot honestly say what it executes. The design answers both:
a fixed banner on every page, and a site whose every byte comes from one commit and one CI run.

## Goals

- Every cryptographic result on the site comes from an export of the deployed module.
- The main thread never calls a Wasm export and stays responsive during any operation.
- No third-party origin, no stored data, no network request after the site's own files are loaded.
- Pages that are usable with a keyboard and a screen reader.
- A build that is a deterministic function of the repository and the artefacts of one CI run.

## Non-Goals

- Compiling or editing Blood source in the browser (PRD section 2, out of scope).
- A client framework, a bundler, a service worker, offline support, analytics, user accounts.
- Syntax highlighting of code blocks, search, internationalisation, a dark theme switch.
- Isolation between page and Worker. The Worker exists for responsiveness; both share an origin.
- Browser-side benchmarks. Elapsed times shown by the playground are readouts, not results.

## Proposed Design

### Information architecture

| Output in `site/dist/` | Source | Content | PRD item |
|---|---|---|---|
| `index.html` | `site/pages/index.html` | Banner; what sanguine is; the compatibility model as a table of tier, Rh marker and scheme; the 20 profiles; proof status from the axiom report; the latest benchmark figures for six representative cases; links | Section 2, landing page |
| `docs/installation.html` | `site/docs/installation.md` | Toolchain pin, adding the dependency by git tag, building native and Wasm | Section 2, developer documentation |
| `docs/services-and-layers.html` | `site/docs/services-and-layers.md` | `Marrow`, `Assay`, `VeinState`, their layers and capability rows | Section 2; FR1 |
| `docs/wholeblood.html` | `site/docs/wholeblood.md` | Linear secrets, sinks, what the compiler rejects | Section 2; FR2 |
| `docs/api-reference.html` | `site/docs/api-reference.md` plus generated signatures | The facade, with signatures taken from the compiler | Section 2; FR4 |
| `docs/lean-architecture.html` | `site/docs/lean-architecture.md` | Models, theorems, traces, what the proofs do not say | Section 2; FR7 |
| `docs/shrincsplus.html` | `site/docs/shrincsplus.md` | The experimental profile slot and the checker | Section 2 |
| `benchmarks.html` | `site/pages/benchmarks.html` | Both benchmark documents as tables with bars; runner metadata; the shared-runner notice | Section 4 (`site/`), FR9 |
| `playground.html` | `site/pages/playground.html` | The five examples and the layer controls | FR10 |
| `wasm/sanguine.wasm` | `wasm` job artefact | The module | FR10 |
| `data/build.json`, `data/bench-native.json`, `data/bench-wasm32.json`, `data/axioms.json` | CI artefacts | Build identity, benchmark documents, axiom report | FR9, FR10 |
| `docs/index.html`, `docs/examples.html`, `docs/profiles.html`, `docs/webassembly.html`, `docs/status.html` | `site/docs/` | Introduction, the programs of `examples/`, the profile types, the host interface, what exists | Section 2 |
| `docs/spec/`, `docs/rfcs/`, `docs/changelog.html`, `docs/contributing.html`, `docs/security.html` | The files of the repository | The specification, the design records and the project files | Section 2 |
| `data/site.json` | Written by the builder | Commit and toolchain of the site | |
| `js/*.mjs`, `assets/*` | `site/js/`, `site/assets/`, `branding/`, `tools/wasm-host/sanguine.mjs` | Scripts, style sheets, fonts and logos | |

Every page has the same header (project name, four navigation links), the banner, and a footer
with the commit. The links are Documentation (`docs/index.html`), Benchmarks, Playground
and Source (the repository). The footer names the commit that the
builder ran on. The playground names the member `commit` of `build.json`. The six cases of the landing page are
`mlkem.768.transfuse`, `mlkem.768.absorb`, `mldsa.65.seal`, `mldsa.65.verify`,
`slhdsa.sha2-128f.seal` and `shrincs.seal.stateful`. Their figure, and the length of the bars on
the benchmark page, is `median_ns`. Documentation pages are complete without JavaScript. The benchmark page and the
landing-page figures are filled in by script from the JSON files; without JavaScript they show
links to those files.

### Banner

The following text appears on every page, as the first content after the header, and is not
dismissible:

> sanguine is a reference implementation for study and testing. It is not audited, makes no
> constant-time guarantees, and must not be used to protect real data. Keys and signatures shown
> on this site are demonstration values.

The text lives in one place, the member `warning` of `site/site.mjs`. Test `site.banner` compares
it with the quote above and looks for it on every page.

### Build pipeline

The site is built by `site/build.mjs`, a Node.js program without dependencies, with its own
renderer for the part of Markdown that this repository uses, `site/markdown.mjs`. Five sibling
projects share both files; what is particular to sanguine is in `site/site.mjs`. An earlier version
of this RFC planned a Blood program, `sanguine.site`, with the package `md`. The Node program came
first, for the interim site, and did everything that the plan asked for. A second builder would
have added a package with file capabilities and no benefit for a reader.

```
node site/stage.mjs && node site/build.mjs
```

| Step | Input | Output | Failure |
|---|---|---|---|
| 1. Stage, `site/stage.mjs` | `sanguine.wasm` and `build.json` in the root, the two documents in `bench/out/`, `spec/.lake/axioms.json`, `tools/wasm-host/sanguine.mjs`, and the output of `blood map --sig` | Files in `site/in/` (ignored by git) | Exit 1 naming the missing file, or if `build.json` is the record of another module. With `--partial`, for development, a missing document becomes an empty one and `build.json` is made from the local module |
| 2. Copy | `site/in/`, `site/js/`, `site/assets/`, `branding/` | `wasm/`, `data/`, `js/`, `assets/` | Exit 1 naming the missing file |
| 3. Render documentation | `site/docs/*.md`, the specification, the RFCs and the project files that `site.mjs` lists | `docs/**/*.html` | Exit 1 for a file without a first-level heading, or for a link to a file that does not exist |
| 4. Assemble pages | `site/pages/*.html` | Pages with header, banner and footer. A `{{name}}` in a page, or alone in a paragraph of a Markdown file, is replaced by a fragment that `site.mjs` makes from files of the repository | Exit 1 naming the unknown placeholder |
| 5. Check links | `site/dist/` | none | Exit 1 naming each internal link or anchor that leads nowhere, and each page that loads something from another origin |

The fragments `signatures_marrow`, `signatures_pulse`, `signatures_clot`, `signatures_assay`,
`signatures_dialysis` and `signatures_fault` are preformatted blocks with the public signatures of
one namespace, filtered from `signatures.txt`, so the reference cannot drift from the code. The
fragments `code_*` are the files of `examples/`. Raw HTML in Markdown is escaped.

`data/build.json` is written by CI and copied unchanged:

```json
{"commit": "<40 hex digits>", "wasm_sha256": "<64 hex digits>", "wasm_bytes": 0, "abi_version": 1, "blood": "0.0.27", "lean": "v4.37.0"}
```

(`0` is a placeholder.) The builder writes a record of its own to `data/site.json`. The build writes
no timestamp, so building twice from the same inputs gives identical output (SITE-4).

### Worker architecture

```mermaid
sequenceDiagram
  participant U as User
  participant P as Page (main thread)
  participant W as Worker
  participant M as sanguine.wasm
  P->>W: create module Worker
  P->>W: request id 1, op init
  W-->>P: progress id 1, phase loading
  W->>W: fetch module bytes, compute SHA-256
  W->>M: instantiate from those bytes
  W->>M: sg_abi_version, sg_profile_sizes, sg_session_new
  W-->>P: result id 1 (hash, ABI version, profiles)
  U->>P: press Run
  P->>W: request id 2, op seal
  P->>P: start elapsed timer
  W-->>P: progress id 2, phase running
  W->>M: sg_seal
  M->>W: sg_host_entropy(pointer, length)
  W-->>M: 0 after crypto.getRandomValues
  M-->>W: status and signature
  W->>M: sg_marrow_log, sg_assay_drain
  W-->>P: result id 2 (signature, draws, audit, elapsed)
  P->>P: stop timer, render
  U->>P: press Cancel during a later request
  P->>W: terminate
  P->>W: create new Worker, op init
```

In prose: the page creates one module Worker and sends `init`. The Worker fetches the module as
bytes, hashes exactly those bytes with `crypto.subtle.digest`, compares the hash with
`data/build.json`, instantiates the module from the same bytes, checks the ABI version and opens
one session. Every later request is one message; the Worker calls the exports through the wrapper
of [RFC-0018](RFC-0018-wasm-abi-and-build.md), then reads the draw log and the audit log, and
replies. The page starts a timer when it sends a request and stops it when the reply arrives.
Cancelling terminates the Worker and creates a new one.

| File | Thread | Responsibility |
|---|---|---|
| `js/playground.mjs` | Main | Controls, validation of inputs, rendering |
| `js/controller.mjs` | Main | The Worker lifecycle, the timer, the kinds of failure. No DOM access, so that Node can test it |
| `js/examples.mjs` | Main, and Node in tests | The five examples as sequences of requests |
| `js/bytes.mjs` | Main | Shows a byte string as a picture, its first bytes and its full value |
| `js/landing.mjs` | Main | The exchange, the theorems and the six figures of the landing page |
| `js/worker.mjs` | Worker | Binds `onmessage` to the handler; about ten lines |
| `js/protocol.mjs` | Worker, and Node in tests | The request handler: validates a request, calls the wrapper, builds replies |
| `js/sanguine.mjs` | Worker | The wrapper, copied unchanged from `tools/wasm-host/` |
| `js/hex.mjs`, `js/schedule.mjs` | Main | Hexadecimal parsing and validation; the draw schedule used to label seed inputs |
| `js/bench.mjs` | Main | Renders benchmark tables and bars as SVG |

The entropy import is `crypto.getRandomValues` on a view of the module memory created inside the
call. It returns 0 on success and 1 if the call throws or the length exceeds 65,536; it never
throws (H-3 of RFC-0018).

Responsiveness rules UI-1 to UI-3 of
[08 — Performance budget](../spec/08-performance-budget.md#playground-responsiveness) apply:
the main thread never calls an export; it shows elapsed time while a request is pending; a request
is abandoned only by terminating the Worker. An export is one synchronous call, so no progress
inside an operation exists. The `progress` reply reports a phase, and an example that consists of
several requests shows which step is running.

### Protocol `sanguine.playground/v1`

Messages are structured-clone objects. Byte strings are `Uint8Array`. A 64-bit counter is a
decimal string, and so are `a`, `b` and `c` of an audit entry. `profile` is a `ProfileId` code.
`purpose`, `tag` and `class` are the names of the library's variants, such as `"MlKemD"`; `len`
and `offset` are numbers; `fed` is the number of segments the module accepted. The table of
profile names is transcribed into `protocol.mjs`, because no export returns names.

| Message | Shape |
|---|---|
| Request | `{ v: 1, id: <positive integer>, op: <string>, args: <object> }` |
| Progress | `{ v: 1, id, type: "progress", phase: "loading" \| "running" }` |
| Result | `{ v: 1, id, type: "result", value: <object>, draws: [{ purpose, len, offset }], audit: [{ tag, class, a, b, c }], elapsed_ms: <number> }` |
| Error | `{ v: 1, id, type: "error", code: <string>, status: <integer or null>, message: <string>, draws, audit }` |

| `op` | `args` | `value` | Exports called |
|---|---|---|---|
| `init` | `{}` | `{ abi, sha256, bytes, commit, matches_build, profiles: [{ code, name, sizes }] }` | `sg_abi_version`, `sg_profile_sizes`, `sg_session_new` |
| `configure` | `{ marrow: "live" \| "replay", assay: "strict" \| "audit" }` | `{}` | `sg_marrow_mode`, `sg_assay_mode` |
| `feed` | `{ segments: [{ purpose, bytes }] }` | `{ fed }` | `sg_marrow_feed` |
| `keygen` | `{ profile }` | `{ public, secret }` | `sg_keygen` |
| `transfuse` | `{ profile, public }` | `{ ciphertext, shared }` | `sg_transfuse` |
| `absorb` | `{ profile, secret, ciphertext }` | `{ shared }` | `sg_absorb` |
| `seal` | `{ profile, secret, context, message, deterministic }` | `{ signature }` | `sg_seal` or `sg_seal_deterministic` |
| `verify` | `{ profile, public, context, message, signature }` | `{ valid }` | `sg_verify` |
| `keygen_vein` | `{ profile, shape: "unbalanced" \| "balanced", depth }` | `{ public, secret, key }` | `sg_keygen_vein` |
| `seal_vein` | `{ profile, key, context, message }` | `{ signature, path: "stateful" \| "stateless", counter, reason }` | `sg_seal_vein` |
| `vein_fault` | `{ key, kind: "lose" \| "mark_uncertain" \| "exhaust" \| "fail_next_write" \| "seek", counter }` | `{ applied }` | `sg_vein_fault` |
| `vein_peek` | `{ key }` | `{ next }` (`null` when `sg_vein_peek` reports no next counter: no record, or a record that is not `Active`) | `sg_vein_peek` |

`reason` is `null` for a stateful signature and one of `"missing"`, `"uncertain"`, `"exhausted"`,
`"out_of_range"` otherwise; `counter` is `null` for a stateless one. `sg_hash`, `sg_ntt` and
`sg_trace_point` have no request: the playground does not use them.

| Error `code` | Cause | `status` |
|---|---|---|
| `bad_request` | `v` is not 1, unknown `op`, missing or ill-typed argument, or an operation before `init` succeeded. No export was called | `null` |
| `rejected` | A constructor rejected an input | `-1` to `-4` |
| `marrow` | Entropy failure or replay script error | `-16` to `-18` |
| `fault` | `Fault.LoopBound` or `Fault.GrindExhausted` | `-32`, `-33` |
| `abi` | Interface misuse; an allocation or a session that the wrapper could not obtain ([RFC-0018](RFC-0018-wasm-abi-and-build.md#failure-modes)); or an unexpected ABI version at `init` | `-64` to `-67`, or `null` |
| `load` | The module could not be fetched or instantiated | `null` |
| `integrity` | The computed SHA-256 differs from `data/build.json`. The module is not instantiated | `null` |
| `trap` | An exception left an export. The Worker replies and closes itself | `null` |

Rules: the Worker handles one request at a time, in arrival order; the page keeps at most one
request pending and disables the Run controls meanwhile; every request receives exactly one
`result` or `error`; `v` guards against a cached Worker from an older deployment, in which case
the page asks for a reload.

### Cancellation and Worker loss

| Event | Detection | Response |
|---|---|---|
| User presses Cancel | Main thread | `terminate()`, new Worker, `init`. The page says that the Worker was restarted and that the replay script, the counter state and the SHRINCS keys of the session are gone; it clears the SHRINCS panel |
| `trap` error | Reply | Same as Cancel, with the failed operation named |
| Worker `error` or `messageerror` event | Event | Same as Cancel |
| `init` does not answer within 30 seconds | Main-thread timer | Error state with a Retry button |
| A cryptographic request takes long | Not an error | The elapsed timer runs; Cancel is available. No time limit is applied, because a Worker inside a synchronous export cannot answer, and a long signature is indistinguishable from a stuck one |

ML-KEM, ML-DSA and SLH-DSA key bytes are held by the page as demonstration values and remain
usable after a restart. SHRINCS keys live in the session and do not.

### Controls and examples

Global controls: Marrow (Live or KatReplay), Assay (Strict or Audit). The page shows the selected
layers, the draw log and audit log of each request of the last run, the elapsed time, and the
module hash and commit ([05 — Observability](../spec/05-observability.md#playground)). The draw
log is empty under Live, because `sg_marrow_log` writes nothing in that mode
([RFC-0018](RFC-0018-wasm-abi-and-build.md)); an example that shows draws says that it needs
KatReplay.

| Example | Controls | Requests | What the reader observes |
|---|---|---|---|
| ML-KEM round trip | Parameter set; "flip one ciphertext bit"; "drop the last ciphertext byte" | `keygen`, `transfuse`, `absorb` | Untouched: the two secrets are equal. Bit flipped: `absorb` succeeds and returns a different secret, with no error and an empty audit log (implicit rejection). Byte dropped: `rejected` with class `Length`, and under Audit the record `CiphertextLength` with both lengths |
| ML-DSA sign and verify | Parameter set; message; context; hedged or deterministic; "alter the message before verifying" | `keygen`, `seal`, `verify` | Signature length; `valid`; under KatReplay the draw log of `seal` shows `MlDsaRnd` when hedged and is empty when deterministic |
| SLH-DSA signing | One of the 12 parameter sets (default an `f` set); `s` sets are labelled as slow | `keygen`, `seal`, `verify` | Elapsed time per call while the page stays usable; Cancel; signature length |
| SHRINCS with state faults | Profile: SHRINCS, or ShrincsPlusRef with the word experimental in its label (rule XP-4 of [RFC-0014](RFC-0014-shrincsplus-profile-slot-and-checker.md)); Structure (default unbalanced, depth 4); Sign; buttons Lose state, Mark uncertain, Exhaust, Fail next write; Seek forward with a counter field | `keygen_vein`, `seal_vein`, `vein_fault`, `vein_peek`, `verify` | For each signature: path, counter or fallback reason, length, and the next counter of the store. After Lose state the next signature is stateless with reason `missing`. With the default structure (five leaves) the sixth signature is stateless with reason `exhausted`. The page lists the counters used and states that none repeats |
| KatReplay inspection | Operation; one hexadecimal field per scheduled draw; "leave out the last one" | `configure`, `feed`, the operation | The draw log as a table of purpose, length and offset; identical output on every run, except that a SHRINCS key generated twice from one seed in one session meets its existing counter record, so its signatures continue at the stored counter; `marrow` errors when the script is short or out of order |

Message and context fields are text and are sent as UTF-8. The SLH-DSA and SHRINCS examples sign a
fixed demonstration message with the empty context.

The Operation control of KatReplay inspection offers `keygen`, `transfuse`, `seal`, `keygen_vein`
and `seal_vein`. An operation that needs a key is preceded by its key generation as a step of its
own, with its own scheduled fields. Running the example sets the global Marrow control to
KatReplay, so the displayed layer is the session's. Any other example that draws while Marrow is
set to KatReplay has no script: it ends with the `marrow` error, shown like any other.

The five fault controls map one to one to `VeinState.VolatileControl` operations `lose`,
`mark_uncertain`, `exhaust`, `fail_next_write` and the forward-only `seek`
([RFC-0013](RFC-0013-veinstate-and-safe-fallback.md)). A backward `seek` is shown as "not applied".

Seed entry for KatReplay is validated on the page before anything is sent:

| Check | Message next to the field |
|---|---|
| Characters other than hexadecimal digits and white space | "Use hexadecimal digits 0-9 and a-f only." |
| Odd number of digits | "A byte needs two digits." |
| Length differs from the scheduled draw | "This draw needs N bytes; you entered M." |

The schedule (purpose and length per operation) comes from
[RFC-0005](RFC-0005-marrow-entropy-service.md) and is data in `js/schedule.mjs`; test
`playground.schedule` compares it with the draw log the module returns. Run is disabled while a
field is invalid. A "fill with demonstration bytes" button enters the bytes `00, 01, 02, ...`,
starting again at `00` in each field.

### Security posture

Every page carries this policy as the first element after the character set declaration:

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'">
```

| Rule | Statement |
|---|---|
| No inline code | No `<script>` without `src`, no event-handler attribute, no `<style>`, no `style` attribute. Bars are SVG elements created by script |
| No third-party origin | No script, style, font, image or request from another origin. External links are plain `<a>` elements with `rel="noopener noreferrer"`; the build adds the attribute to every `<a>` whose `href` is absolute, in pages and in rendered Markdown |
| Nothing stored | No `localStorage`, `sessionStorage`, `indexedDB`, cookie or cache API |
| Nothing sent | After the page's own files and the module are loaded, no request is made |
| Demonstration secrets | Next to its Run controls the playground states, in its own wording, that sanguine must not be used to protect real data and that keys generated there must not be used elsewhere. This is the statement that [06 — Security](../spec/06-security.md) requires inside the playground; the banner text itself stays unique on the page (`site.banner`) |
| Relative URLs | Every internal URL is relative, so the site works under any base path |

Limits, stated on purpose. GitHub Pages does not let a site set response headers, so the policy
is a `<meta>` element: `frame-ancestors` and reporting are unavailable, and the policy starts to
apply only where the element is parsed. A Worker loaded from a URL takes its policy from its own
response headers, so the Worker runs without one; it is first-party code, and test
`site.worker.static` checks that it contains exactly two `fetch` calls, each of a relative literal
URL (the module and `data/build.json`), and no other network or storage interface. The Worker boundary is not a security boundary
([06 — Security](../spec/06-security.md#wasm-and-browser)).

### Integrity display

The playground shows the SHA-256 computed in the browser from the bytes that were instantiated,
the commit from `data/build.json`, and whether the two hashes agree. A disagreement means that the
page and the module come from different deployments, usually a stale cache; the Worker refuses to
instantiate and the page asks for a reload. The comparison does not protect against a malicious
host, which could change both files. A reader who wants an independent check compares the
displayed hash with the `wasm` job summary of the CI run and with the release artefact
([RFC-0021](RFC-0021-ci-gates-and-change-isolation.md)).

### Accessibility

Target: WCAG 2.2 level AA for all pages.

| Requirement | Implementation |
|---|---|
| Keyboard | Native `button`, `select`, `input`, `textarea` and `details` elements only; a skip link; visible focus on every control |
| Names | Every control has a `<label>`; validation messages are tied to their field with `aria-describedby` |
| Announcements | Results go to one region with `aria-live="polite"`; errors use `role="alert"`; the running timer is not a live region, and completion is announced once with the elapsed time |
| Long values | Keys and signatures are shown as length plus the first 16 bytes, with the full value in a read-only `textarea`; nothing forces a screen reader through thousands of digits |
| Colour and contrast | Text contrast at least 4.5 to 1, control boundaries at least 3 to 1; a state such as "stateless" or "invalid" is always written as text, never colour alone |
| Layout | Usable at 200 percent zoom and at a width of 320 CSS pixels; tables scroll inside their own container |
| Motion | No animation; `prefers-reduced-motion` needs no special case |
| Structure | One `h1` per page, ordered headings, `lang="en"`, table headers with `scope` |

### Deployment

The `site` job builds `site/dist/` from the commit and from artefacts of the same workflow run;
the `deploy` job publishes it to GitHub Pages only on `main` and only after every other job
succeeded. Workflow files, permissions and the gate are fixed by
[RFC-0021](RFC-0021-ci-gates-and-change-isolation.md).

### Invariants

| Id | Invariant |
|---|---|
| SITE-1 | Every file in `site/dist/` is built from the deployed commit or is an artefact of the same workflow run |
| SITE-2 | Every cryptographic result shown comes from an export of the deployed module. Site scripts contain no cryptography except `crypto.subtle.digest` for the integrity display and `crypto.getRandomValues` for the entropy import |
| SITE-3 | No third-party origin is contacted, nothing is stored, and nothing is sent |
| SITE-4 | The build is deterministic: the same inputs give byte-identical output |
| SITE-5 | The banner is present on every page |
| SITE-6 | UI-1 to UI-3 hold: no export on the main thread, a visible timer, cancellation by termination |

### Failure modes

| Failure | Detection | Response |
|---|---|---|
| Browser lacks WebAssembly, module Workers, `BigInt` or `crypto.subtle` | Feature test on the main thread | The playground shows which feature is missing; other pages are unaffected |
| Module fetch or instantiation fails | `load` error | Message with a Retry button |
| Hash mismatch | `integrity` error | Module not instantiated; reload requested |
| ABI version mismatch | `abi` error at `init` | Same as hash mismatch |
| `crypto.getRandomValues` fails | Import returns 1; `marrow` error with status `-18` | Message; no output shown; the session stays usable |
| Malformed user input (hex, lengths) | Page validation, then `rejected` | Message next to the field; under Audit the record is shown |
| Trap, Worker error, Cancel | See [Cancellation and Worker loss](#cancellation-and-worker-loss) | Worker restarted; the page says what was lost |
| Benchmark or axiom file missing at build | Build step 2 | Exit 1; the `site` job fails; nothing is deployed |
| Benchmark file unreadable in the browser | `js/bench.mjs` | The table area shows "no data" and a link to the file |

## Alternatives Considered

| Alternative | Why considered | Why rejected |
|---|---|---|
| A static site generator (the Pages default, or a documentation generator) | Themes, navigation and search for free | Another toolchain to pin; themes that load third-party fonts and scripts; more than three page types are not needed |
| A client framework | Familiar component model | A build step, runtime dependencies, and a larger surface to audit for a page with five forms |
| Rendering Markdown in the browser | No build program | Ships a third-party parser at run time and makes the documentation depend on JavaScript |
| A Blood program with the package `md` | The same language as the library | A second builder next to the one that five projects share, and a package with file capabilities in the workspace |
| Calling exports on the main thread in slices | No Worker | An export is one synchronous call; an SLH-DSA `s` signature would freeze the tab |
| Shared memory and `Atomics` for progress and soft cancellation | Progress inside an operation | Needs cross-origin isolation headers, which GitHub Pages cannot send, and progress hooks inside pure functions |
| `WebAssembly.instantiateStreaming` | Faster start | The bytes that run could not be hashed first |
| A service worker for offline use | Works without a network | A cache can serve a module from an older commit, which defeats the integrity display |
| A host that allows response headers | A real policy header, a policy for the Worker | PRD section 3, FR10 names GitHub Pages |
| A chart library for the benchmark page | Richer charts | Third-party run-time code for a few bars |
| A soft time limit on operations | Detects a stuck Worker | No limit separates a slow signature from a stuck one without measurements on the reader's device |

## Drawbacks

- The policy is a `<meta>` element with the limits listed under
  [Security posture](#security-posture), and the Worker has no policy at all.
- Cancelling loses the session, including SHRINCS keys and counter state.
- No progress inside an operation: a long signature shows only a timer.
- The Markdown renderer is code of this project. It covers what the repository uses and no more, so a new
  construct in a document can need a change of the renderer.
- The playground is a wall of hexadecimal values. It is honest about what the library does and is
  not a friendly tutorial.
- The draw schedule exists once more, in `js/schedule.mjs`.
- A headless browser is a heavy development dependency for one smoke test.

## Migration / Rollout

1. Site skeleton: pages, style sheet, banner, policy, build program, the six documentation pages
   with their first text, and tests `site.*`. This step needs no Wasm module.
2. Worker, wrapper, `init` and the ML-KEM example, once the module has the ML-KEM exports.
3. One example per engine as its exports land; the KatReplay example with the session exports.
4. The benchmark page when the first benchmark documents exist
   ([RFC-0019](RFC-0019-benchmark-harness-and-schema.md)).
5. Deployment is enabled when every job of RFC-0021 exists. Before that an interim site without
   playground, benchmark page and proof report was published from the same builder.

A protocol change that an older page or Worker would misread becomes `sanguine.playground/v2`.
Page and Worker are deployed together, so no compatibility period exists.

## Testing Strategy

Tests live in `site/tests/` and run with `node --test`; browser tests use Playwright with headless
Chromium against a local static server over `site/dist/`. Development dependencies (Playwright,
an axe integration, an HTML validator) are pinned to exact versions in `site/package.json` with a
lock file and are never shipped.

| Test | Input | Expected |
|---|---|---|
| `site.build.markdown_fixture` | A Markdown file with a pipe table, a fenced code block, two headings, a relative link and a raw `<script>` element | Output has a `table`, a `pre` with `code`, heading ids, the link, and the script element escaped as text |
| `site.build.inputs` | Build with `site/in/build.json` removed; build with an unknown placeholder in a page | Exit 1 naming the file; exit 1 naming the placeholder |
| `site.build.deterministic` | Two builds from the same inputs | Byte-identical `site/dist/` (SITE-4) |
| `site.banner` | Every `*.html` in `site/dist/` | Contains the banner text exactly once (SITE-5) |
| `site.csp` | Every page | The exact policy element; no inline script, style or event-handler attribute |
| `site.links` | Every `href` and `src` | Relative targets and fragments resolve inside `site/dist/`; no absolute URL in `src`, `link` or an import; every `<a>` with an absolute `href` carries `rel="noopener noreferrer"` |
| `site.html.valid` | Every page | No validator error |
| `site.worker.static` | `site/dist/js/*.mjs`, which include the copied wrapper | Worker files: exactly two `fetch` calls, the module and `data/build.json`. All files: every `fetch` has a relative literal URL; no other network interface and no storage interface |
| `playground.protocol` | `protocol.mjs` in Node with the real module: `feed` plus `keygen`, `transfuse`, `absorb`, `seal`, `verify` on one vector per scheme from the pull-request vector subset; `keygen_vein`, `seal_vein`, `vein_fault`, `vein_peek` on a SHRINCS vector | Values equal the vectors; a tampered ciphertext gives a result, not an error |
| `playground.errors` | One request per error code: unknown `op`; a short key; a short script; an unknown profile; a module path that does not exist; a wrong hash in `build.json` | `bad_request`, `rejected` with `-1`, `marrow` with `-16`, `abi` with `-66`, `load`, `integrity` |
| `playground.schedule` | Every entry of `js/schedule.mjs` run in replay mode | The returned draw log equals the entry |
| `playground.seed_validation` | `"zz"`, `"abc"`, a seed one byte short, a valid seed with spaces | The three messages of the validation table; accepted |
| `playground.entropy_import` | The import with a `getRandomValues` that throws; with length 65,537 | Returns 1 both times and does not throw |
| `playground.smoke` | Headless browser opens `playground.html` | No console error and no policy violation; `init` shows a hash equal to the SHA-256 of the file on disk; one ML-KEM-768 round trip gives equal secrets; every request went to the same origin |
| `playground.cancel` | Start an SLH-DSA-SHA2-128s signature; read the timer twice; press Cancel; run the ML-KEM example | The timer advanced (UI-2); the restart message is shown (UI-3); the round trip succeeds |
| `playground.vein_loss` | In the browser: SHRINCS example, Sign, Lose state, Sign | First path `stateful` with counter 0; second path `stateless` with reason `missing` |
| `site.a11y` | Landing, one documentation page, playground | No axe violation for the WCAG A and AA rule sets; Run is reachable and operable by keyboard; the result region is updated |

## Open Questions

None.

## References

- PRD section 2 (site content, out-of-scope list); section 3, FR9 and FR10; section 4 (`site/`);
  section 5, M6; section 6 (browser responsiveness, non-production marking).
- [05 — Observability](../spec/05-observability.md#playground),
  [06 — Security](../spec/06-security.md#wasm-and-browser),
  [07 — Testing strategy](../spec/07-testing-strategy.md#named-tests),
  [08 — Performance budget](../spec/08-performance-budget.md#playground-responsiveness).
- [RFC-0005](RFC-0005-marrow-entropy-service.md),
  [RFC-0013](RFC-0013-veinstate-and-safe-fallback.md), [RFC-0018](RFC-0018-wasm-abi-and-build.md),
  [RFC-0019](RFC-0019-benchmark-harness-and-schema.md),
  [RFC-0021](RFC-0021-ci-gates-and-change-isolation.md).
- Content Security Policy Level 3 (W3C): delivery through a `meta` element and its restrictions.
- Web Content Accessibility Guidelines 2.2 (W3C).
- HTML Standard: structured clone, module Workers.
