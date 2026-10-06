# Evaluation corpus

The gold set: real tender notices, kept verbatim, against which extraction
accuracy is measured.

`goldset/` holds the notice bodies as published — one file per notice, named
`<notice id>_<country>.txt`. They are stored rather than fetched at evaluation
time for the reason the harvester exists at all: a borrower's tender text stops
being reachable once the tender closes, and a benchmark whose inputs disappear
measures nothing a year later.

## What is here, and what is not

The texts are here. The **annotations are not finished** — the requirements a
human reader finds in each notice, which is what a precision and recall figure
is computed against. Until they are, this directory supports one honest claim
and not the other:

- **Grounding rate** — the share of extracted quotes that can be located
  verbatim in the source — is measurable today, needs no annotation, and is
  reported.
- **Precision and recall** against what a tender actually requires needs this
  corpus annotated first, and is therefore not claimed.

Reporting the first and withholding the second is deliberate. A number produced
from a corpus this small, or from annotations written by the same process being
measured, would be worse than no number: it would look like evidence.

## Composition rules

Selected to be representative rather than easy:

- More than one country (Uzbekistan, Tajikistan, Moldova), because notice
  formatting is a borrower habit rather than a World Bank standard.
- Both notice families — requests for expressions of interest and invitations
  for bids — because their qualification language differs completely.
- Notices that state no criteria at all are kept. Roughly three notices in four
  state nothing extractable, and a corpus that quietly drops them measures a
  problem the product does not have.

## How the rewrite consumes it (LEGACY-PARITY L-67)

The 15 files were carried over byte for byte from the legacy repository. Git stores them
with LF endings; a Windows checkout with `core.autocrlf` shows CRLF, so readers normalise
`\r\n` to `\n` before anything else and never rewrite the files.

**File format.** Line 1 is `# <notice id> — <country> — <notice type>`. Then
`## E'LON MATNI` ("notice text": the published body, HTML entities as published), then zero
or more document sections, each introduced by a line of `=` characters and
`## YUKLANGAN HUJJAT (<kind>, <n> belgi)` ("harvested document", its kind and character
count) followed by `manba: <url>` (its source) and the extracted text. Document text can
itself contain lines starting with `#`, so sections are split on the `=` rule and the
`## YUKLANGAN HUJJAT` header together, never on `#` alone.

**The grounding-rate script** belongs to the worker, because it must run the production
extraction (the `extract-notice` pipeline, L1 → L2 → L3, with the current prompt version
and model settings from `@pintell/ai`) and locate quotes with the same canonicaliser the
product uses for highlights (`@pintell/domain`). Its contract:

- **Input**: every `goldset/*.txt`; the notice id is the file name up to the first `_`.
  The source text given to extraction is the notice body plus every document section.
- **Metric**: grounding rate = extracted quotes found verbatim in that source text (after
  canonicalisation) ÷ extracted quotes; per notice and overall. Notices with zero
  extracted requirements are counted and reported, not dropped.
- **Output**: JSON on stdout —
  `{ promptVersion, model, notices: [{ id, requirements, quotes, grounded }], total: { quotes, grounded, rate, emptyNotices } }`
  — and a non-zero exit when the overall rate is below a threshold given as an argument,
  so a prompt change can be gated on it.
- **Where it runs**: by hand or in a labelled workflow with a dedicated, spend-limited
  model key. It makes paid network calls, so it is not part of `bun run test`, and CI
  deliberately holds no model keys today.
- **Not measured**: precision and recall, for the reason above.

## M3 gold set (`m3/`)

The decision engine — not extraction — measured against a subject-matter
reader (M3 Notes §6). Each `m3/<tender>.json` holds one tender:

- `criteria`: the criteria as the reader writes them — `id`, `key`, `tier`
  (`gate`, `minimum`, `graded`, `strategic`), `semantic` (true for "similar
  work" a code cannot fully decide), optional `appliesTo` and
  `ambiguityFlags`, and the `expression` in the engine's grammar;
- `profiles`: a few firm profiles (strong, medium, weak) in the profile's own
  vocabulary, evidence ids included where the reader treats a fact as proven;
- `expected`: for every profile, the reader's verdict per criterion
  (`satisfied`, `failed`, `unknown`).

`bun run eval:m3` prints agreement, the false-pass rate on gate and minimum
criteria, similar-work false fails and the unknown share beside the pilot's
targets (≥85%, ≤2%, 0, ≤20%). `bukhara-wss.json` is the PDF's worked example.
The plan is 30–50 historical REOIs (AIIB, WB STEP, ADB, IsDB; Uzbekistan and
Central Asia) with three profiles each, labelled by the subject-matter
reader — not by the process being measured.
