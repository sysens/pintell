# Tender risk radar

The radar asks, for a World Bank notice, the questions a bid manager should ask before
spending on a bid: is this procurement run the way the Bank's rules say, what does the
buyer's record show, and is the project itself in trouble. Each answer is a deterministic
check over published data — no model, no guess — and every finding quotes the text it
rests on. A signal is a question to raise with the buyer, **never a finding of
wrongdoing**, and the page says so.

It replaces the TenderRadar prototype (s-urunov-dev/TenderRadar): every check it had is
here, with the defects found while checking both against ten tenders fixed (see
_Verification_).

## Model

A **result** is one check's outcome on one notice or project
(`packages/contracts/src/api/tenders/radar.ts`):

- `scope` — what it judges: `notice` (this notice), `award` (its award), `buyer` (the
  project's procurement record), `project` (the project's health).
- `basis` — what it measures against: a written Bank `rule`, `peer` awards of the same
  country, or two published `fact`s that should agree.
- `outcome` — `signal`; `clear` (ran on its data, found nothing; `checked` names that
  data); `not_checked` (data missing — **never shown as clean**, the `reason` says what is
  missing); `not_applicable` (the question does not arise, e.g. an individual consultant
  has no EOI minimum).
- `severity` — `high`, `medium`, `low`, `info` (context, not risk).
- `findings` — each with a `kind` (a message template), `facts` (the numbers and names that
  fill it), a `confidence` and `evidence`.

`confidence`: `verified` (printed in the quoted source), `inferred` (a pattern drawn from
such facts), `human_check` (a possible match a person must confirm: a similar name,
criteria that may be tailored, a price that reads as a recording error).

`evidence` quotes are verbatim; `highlights` are exact substrings of the quote. A check
over the stored results of the ten tenders found all 686 text quotes in their source.

## Checks

Thresholds are the Procurement Regulations for IPF Borrowers (7th edition, September 2025) where a rule exists, else a stated peer baseline.

| Code                      | Scope   | Signals when                                                                                                                                                                                                                                                                                                                                                                                                        | Severity                                                                                                                                                                                                 |
| ------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `submission_period`       | notice  | firm EOI under 10 business days (Annex XII 7.1 e); international RFB under 30 (5.36). Business days leave out the borrower's public holidays where a calendar covers every day of the period (see Holiday calendars), else weekends only, and the facts say so (`holidaysCounted: false`): that count is an upper bound. Amended in place without the first date restated: not applicable.                          | ≤5 high, 6–7 medium, 8–9 low                                                                                                                                                                             |
| `deadline_text`           | notice  | the deadline in the text (EN/FR/ES/PT/RU) differs from the field, or the field gives a time the text does not state; an issue or publication date is never the deadline, a title's "Supply, Delivery" is no submission context, and "11 th January , 2027" reads as a date (rules 9)                                                                                                                                | text earlier than the field high, later medium; time only, or no time in the text, low                                                                                                                   |
| `reference_text`          | notice  | the reference in the text differs from the field                                                                                                                                                                                                                                                                                                                                                                    | low                                                                                                                                                                                                      |
| `contact_email_text`      | notice  | the e-mail in the text differs from the field                                                                                                                                                                                                                                                                                                                                                                       | medium                                                                                                                                                                                                   |
| `webmail_contact`         | notice  | contact on gmail/mail.ru/… instead of the agency's domain, in this notice or in the buyer's other pre-award notices (TenderRadar's R20)                                                                                                                                                                                                                                                                             | low–medium; the buyer's other notices too (medium where one asks for submissions there)                                                                                                                  |
| `amendment`               | notice  | the text says amended / extended                                                                                                                                                                                                                                                                                                                                                                                    | info                                                                                                                                                                                                     |
| `retender`                | notice  | the same package number advertised again with no award in between, or with a re-bid mark (`-RB`, ` 2RB`, `(2nd)`); not a bare `/2`, which P162263 uses for sub-packages; also a number the buyer moved on by one (`…-3` then `-4`) under the same long title, or added (`…-002` then `…-002/1`) under a near-same one                                                                                               | info; method changed low; reduced (e.g. QCBS→CQS) medium                                                                                                                                                 |
| `restrictive_criteria`    | notice  | ≥10 years, many similar assignments, one-country experience, local licence, a floor on turnover, revenue or liquid assets; "advantage" and "or similar countries" left out, and so is a region (Central Asia, the CIS), no more one country than "similar countries" is. On a bid invitation or an award: the buyer's last five firm REOIs, each graded on its own                                                  | low, medium when two kinds in one REOI; human check                                                                                                                                                      |
| `regulations_edition`     | notice  | cites an older edition than the buyer cited before, or, in a notice published from September 2025, one before the 7th                                                                                                                                                                                                                                                                                               | info / low                                                                                                                                                                                               |
| `single_bid`              | award   | one distinct bid in a competitive method; CQS left out                                                                                                                                                                                                                                                                                                                                                              | ≥US$1m medium, ≥100k low, else info                                                                                                                                                                      |
| `lowest_bid_not_awarded`  | award   | a lower evaluated bid, not rejected; not where the notice prints rated scores                                                                                                                                                                                                                                                                                                                                       | ≥20% medium, else low                                                                                                                                                                                    |
| `price_above_evaluated`   | award   | signed over evaluated by >5%; a VAT-sized or repeated uplift is tax (low, inferred); an exact whole multiple is a recording error (info, human check); prices in different currencies, or a contract priced in several, are compared in US dollars at rates within a week of the award date (`no_fx_rate_on_date` otherwise); one currency printed with several amounts is upstream listing every bid, not compared | ≥25% high, ≥10% medium, else low                                                                                                                                                                         |
| `price_above_estimate`    | award   | the evaluated bid (signed price only without one) >20% over the award's own estimate (5.61); in another currency, compared in US dollars at rates within a week of the award date                                                                                                                                                                                                                                   | ≥50% medium, else low                                                                                                                                                                                    |
| `mass_rejection`          | award   | ≥4 bids, ≥60% rejected, price-based methods only                                                                                                                                                                                                                                                                                                                                                                    | ≥80% medium, else low                                                                                                                                                                                    |
| `sanctioned_participant`  | award   | a bidder or JV member on a debarment list (the IDB's or the Bank's own) on the award date; role read from the notice text. The same core name (Firm names) is a similar name, never a match; of equally close listings the Bank's own is reported                                                                                                                                                                   | awarded high, evaluated medium, rejected low; a level lower when the notice's country is neither the listed address nor the registration country; low when the listing is not shown to bind Bank tenders |
| `direct_selection`        | award   | DIR/CDS over US$100k; a UN agency is info                                                                                                                                                                                                                                                                                                                                                                           | ≥US$1m medium, else low                                                                                                                                                                                  |
| `supplier_concentration`  | buyer   | a firm with >40% of the awarded value over ≥3 contracts (OCP R058); repeat winners otherwise `incumbent`, info. A firm is counted once under its spellings (Firm names)                                                                                                                                                                                                                                             | medium                                                                                                                                                                                                   |
| `direct_selection_share`  | buyer   | >30% of awards non-competitive (individuals left out)                                                                                                                                                                                                                                                                                                                                                               | ≥50% high, else medium                                                                                                                                                                                   |
| `single_bid_share`        | buyer   | ≥8 competitive awards, share ≥40%, ≥ country + 15 points and ≥1.5× country                                                                                                                                                                                                                                                                                                                                          | medium                                                                                                                                                                                                   |
| `short_submission_share`  | buyer   | ≥5 EOIs checked, ≥30% short                                                                                                                                                                                                                                                                                                                                                                                         | ≥50% high, else medium                                                                                                                                                                                   |
| `mass_rejection_share`    | buyer   | ≥5 price-based awards, share ≥20%, ≥ country + 15 points and ≥1.5× country; without a country baseline ≥30%                                                                                                                                                                                                                                                                                                         | medium; low without a baseline                                                                                                                                                                           |
| `retender_frequency`      | buyer   | packages advertised again in three years                                                                                                                                                                                                                                                                                                                                                                            | info; ≥3 and ≥10% of notices low; any method reduced medium                                                                                                                                              |
| `sanctioned_participants` | buyer   | the award check over the project's past awards                                                                                                                                                                                                                                                                                                                                                                      | as above                                                                                                                                                                                                 |
| `award_anomalies`         | buyer   | the award checks over past awards, worst ten shown; tax-like uplifts, whole multiples, UN agencies and small single bids not counted                                                                                                                                                                                                                                                                                | worst finding                                                                                                                                                                                            |
| `isr_rating`              | project | PDO or IP rating fell, or is MU or worse                                                                                                                                                                                                                                                                                                                                                                            | fell into MU or worse high, else medium                                                                                                                                                                  |
| `disbursement_lag`        | project | per live line: under 60% of the pace time implies, <50% with ≤18 months left; a material live line whose key dates did not read leaves the result `not_checked` (`no_key_dates`) unless another line signals                                                                                                                                                                                                        | high / medium                                                                                                                                                                                            |
| `closing_extension`       | project | live lines' closing moved past the original; a live line without key dates is `not_checked` as above                                                                                                                                                                                                                                                                                                                | ≥24 months, or moved twice across the stored ISRs, high; else medium                                                                                                                                     |
| `cancellation`            | project | part of a live line cancelled                                                                                                                                                                                                                                                                                                                                                                                       | ≥20% high, ≥5% medium, else low                                                                                                                                                                          |
| `idle_financing`          | project | effective ≥12 months, <5% disbursed                                                                                                                                                                                                                                                                                                                                                                                 | ≥25% of financing high, else medium                                                                                                                                                                      |
| `team_lead_change`        | project | the TTL in the ISRs changed (never from the projects API, which is stale)                                                                                                                                                                                                                                                                                                                                           | info, human check                                                                                                                                                                                        |
| `inspection_panel`        | project | a Panel case names the project by the id in its title, or by its name in the same country (every distinctive word, at least three: "Power Development Project" ties to nothing; human check); or the project's Documents & Reports listing holds an "Inspection Panel …" document. The country's other cases are context (`inspection_panel_country`)                                                               | medium                                                                                                                                                                                                   |

Peer baselines are computed from Pintell's own World Bank awards per country (single
bids, mass rejection) and cached for a day.

An award the World Bank published twice is counted once wherever the buyer's awards are
counted or listed (`supplier_concentration`, `direct_selection_share`, `single_bid_share`,
`mass_rejection_share`, `award_anomalies`, `sanctioned_participants`, and the repeated
uplift of `price_above_evaluated`): the same winners (`looseFirmKey`, Firm names), contract price (rounded,
the evaluated one without it), currency and reference (lower case, letters and digits
only), the earliest notice kept. In December 2026, 240 groups of World Bank awards (253
extra rows) shared a project, a winner, a price and a currency; in about 130 the
reference matched too, as P120219's OP00097860 `CHSW5/NMZTOY-3(G)` and OP00110826
`CHSW5/NMZTOY-3G` do. A yearly repeat keeps its own reference and stays two (P116748,
`HV-CS-1/2020_ESR` and `HV-CS-1/2021_ESRAF`). Each award notice's own checks still run
on it. `supplier_concentration` drops such duplicates first and only then counts a firm
under its spellings, so one contract re-published as "Grup" and "Group" is one win.

Rule paragraphs are the 7th edition's. A notice that cites an older one carries the cited
edition in the checked facts of its rule-based results (`citedEdition`), so a reader can
be told its paragraph numbers may differ. The sanction checks' facts count the listed
firms from the notice's country (`listedFromCountry`, TenderRadar's R17; a firm both lists
name counts once): context, never a signal.

## Data

| Input                    | Source                                                                                                                                                                                                                                                                                                                                                                                                  | Refresh                                                                                                                                                                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Notices, award notices   | `notices` (mirrored from the feed)                                                                                                                                                                                                                                                                                                                                                                      | on every mirror pull                                                                                                                                                                                                                                             |
| Award bidders and prices | **the award notice's HTML, read with `parseAwardText`**; the stored rows are the fallback. The feed's parser misses "Evaluated Firm(s)" (OP00412999 and OP00378324 read as single bids; OP00203275's rivals filed under the winner's JV)                                                                                                                                                                | per run                                                                                                                                                                                                                                                          |
| Prices per currency      | the award text's own "Evaluated Bid Price USD …" / "Signed Contract price USD …; UZS …", every currency part; stored in `price_parts` (contract_awards, award_bidders) by Pintell's parser and, from feed award parser 9 (SDK `1ec87cd`), by the mirror; where feed parser 10 corrected a part's currency, the part keeps the printed code as `printedCurrency` (SDK `dc8ab39`)                         | per run                                                                                                                                                                                                                                                          |
| Cost estimates           | the Bank's procurement notices API, `bid_estimate_amount` (`notice_estimates`)                                                                                                                                                                                                                                                                                                                          | with the project's run, when due                                                                                                                                                                                                                                 |
| ISRs                     | the project's ISR documents among `project_documents`, fetched through the SSRF-safe fetcher and read as PDF text (`project_isr_reports`, the latest four), in the current template or the 2010–2015 one ("Implementation Status & Results", whose disbursement table prints each line's currency, so its amounts are shown in it, e.g. XDR); a completion report (ICR) listed among them is not an ISR | when a newer report is listed, or the parser (`ISR_PARSER_VERSION`) changed; a failed read retried after a week                                                                                                                                                  |
| Debarment list           | `sanctions_entries` by `source`: `idb`, the IDB consolidated list (the WBG, ADB, AfDB and EBRD cross-debarments with it), and `worldbank`, the Bank's own (see Debarment lists); one row per listing (`newestPerListing`: production holds Pintell's own 2026-11-15 copy of the IDB list and the feed's)                                                                                                | weekly by Pintell, or every six hours by the feed in the mirror's write mode: every list's age is the later of its newest row and the mirror's last full read, and the oldest list's counts (`listConfirmedAt`); older than 14 days means `stale_sanctions_list` |
| Inspection Panel         | the Panel's case register (`panel_cases`): titles, years and stages from its data page, each case's country from its case list (joined by title; the data page gives only a region). A project's Panel documents: `project_documents`, the feed's copy of Documents & Reports                                                                                                                           | weekly, Mondays                                                                                                                                                                                                                                                  |
| FX                       | `fx_rates`: the ECB's rates, the Central Bank of Uzbekistan's for the currencies the ECB does not quote (UZS, KZT, KGS, TJS, …); before August 2026, what `backfill-fx` adds, the National Bank of Tajikistan's where both lack one                                                                                                                                                                     | daily (by the feed in the mirror's write mode); the history once, by an operator (Runs)                                                                                                                                                                          |

### Debarment lists

The IDB carries a World Bank debarment only as a cross-debarment, which applies to debarments
longer than a year. On 4 December 2026 the Bank's own list (the debarred-firms page's Table 1,
the JSON the page itself loads) held 1,546 rows, 882 of them its own debarments; 440 of those
882 had no IDB row under the same name (380 not even at 85% similarity), 25 of them a year or
shorter and 9 in Uzbekistan. So both lists are read: `idb` and `worldbank`, each refreshed and
guarded on its own (the feed's `ref_collect.py` `sanctions` and `wb_sanctions`; Pintell's
`refresh-sanctions` when it does not mirror). The Bank's rows say "World Bank" for its own
debarments and "ADB cross debarment" and the like for the others'; 31 December 2999 is read as
no end date, and "f/k/a", "AKA" and "also known as" names in its notes as aliases. Temporary
suspensions are not published.

### Firm names

`supplier_concentration` and the similar-name step of the sanction checks compare firms by
`looseFirmKey` (TenderRadar's `norm_firm`): `nameKey`, then the Turkish dotless ı read as i,
a trailing "A.Ş." and the words "Group"/"Grup", "Holding", "International", "Consulting",
"Engineering", their Turkish forms, "Sanayi ve Ticaret", "Anonim Şirketi", "Şti." set aside,
so "Cosmos Yatırım Holding Anonim Şirketi" and the listed "COSMOS YATIRIM HOLDING A.S." are one
firm. When fewer than six characters would be left, the full key is kept ("Alpha Consulting"
and "Alpha Engineering" stay two firms). The key is never stored: `name_key` columns, company
pages and the merging of company spellings use `companyNameKey` and are untouched.

### Inspection Panel cases

79 of the register's 197 case titles print a project id (December 2026). A case is also tied to
a project by its name: same country, every distinctive word of the project's name in the title,
at least three. Measured against the World Bank's projects of each case's country, 53 of the
118 cases without an id tie to a project that way (14 to several: titles naming two projects,
or a project and its additional financing), and the name alone finds 54 of the 79 cases with an
id. The project's own Documents & Reports listing is read for "Inspection Panel …" documents, as
TenderRadar did; the feed already copies it, so no other source is asked.

## Holiday calendars

The Regulations count submission periods in Business Days: "Any day that is an official
working day of the Borrower. It excludes the Borrower's official public holidays." The
borrower is the country the World Bank prints on the notice. `packages/domain/src/radar/holidays/`
holds one JSON file per country, read by `businessDaysFor`:

- each year lists the official days off that fall Monday to Friday for a five-day week
  (holidays, a day off carried over from a weekend, days moved or added by decree) and the
  Saturdays and Sundays declared working days, each with the indexes of the acts that state it;
- `through` is the last day the lists cover: 31 December, or earlier for a year whose
  acts are not issued far enough to trust the rest of it;
- `pending` lists the days off certain to come but not dated yet (an Eid announced days
  before it, an annual decree not issued), each as a window of the days it may fall on:
  they are not left out, and a period that touches one says so (`holidaysPending`,
  `pendingHolidays`); the count can then be too high by them, never too low;
- `notes` gives the legal basis, the weekend rule and where sources disagree.

| Borrower        | Years     | Not dated yet in 2027 (`pending`)                                   |
| --------------- | --------- | ------------------------------------------------------------------- |
| Uzbekistan      | 2018–2027 | Ramazon and Qurbon hayiti; the 2027 decree on extra days off        |
| Kazakhstan      | 2018–2027 | Kurban ait (16 or 17 May)                                           |
| Kyrgyz Republic | 2018–2027 | Orozo and Kurman ait; a further New Year day off on 8 January       |
| Tajikistan      | 2018–2027 | Idi Ramazon and Idi Qurbon (the 2027 transfer decree No. 646 is in) |

Sources are the acts on lex.uz, adilet.zan.kz, cbd.minjust.gov.kg and adlia.tj where they
are published; where they are not (most Eid dates in the Kyrgyz Republic and Tajikistan, the
Kyrgyz transfer decrees of 2018–2021), a news report of the act, marked `news`.

A period is counted with a calendar only when the calendar covers every day of it;
otherwise weekends alone are left out, as before, and the result says so
(`holidaysCounted: false`). When a pending day is dated (the Eid announced, the decree
signed): add it to `daysOff` or `workingDays` with its act and drop the window. Adding a
year: append it to the country's file with its acts and its pending windows, run the domain
tests (holidays.test.ts checks weekdays, sources, windows and order) and bump
`RADAR_RULES_VERSION`.

## Runs

- `radar-project` (queue `enrich`): one project's notices and project results. The mirror
  follow-ups enqueue it for every project whose notices a pull wrote, and for every project
  the pull wrote itself that a live World Bank notice names: a project new to Pintell, or
  new documents such as an ISR, is checked within minutes rather than at the next sweep.
  `radar-notices` covers notices without a project. The project, its documents and team
  leads come from the feed, which since 2026-12-03 also brings the projects of open
  World Bank notices outside the focus countries; before that their project checks read
  `no_isr` and the rest of the project's data as missing.
- `radar-sweep` daily at 05:17 UTC: every World Bank project, so dates and baselines move,
  and `radar-notices` (500 a job) for World Bank notices without a project whose radar is
  missing or older than the rules: the mirror's follow-ups reach only notices a pull wrote.
  Each run is logged in `radar_sweeps` (start, projects queued, whether it refreshed the
  Panel register first) after its projects are queued: BullMQ trims a finished job within
  a day, so the log is how the console knows the sweep ran.
- After a release that raises `RADAR_RULES_VERSION`, the worker consuming `enrich` (radar
  and schedules on) queues one `radar-sweep` at boot when any stored radar is older than
  the rules (`apps/worker/src/runtime/radar-rules-sweep.ts`), so tenders read "pending" for
  the length of one sweep rather than until 05:17 UTC. A lease per rules version (12 hours)
  keeps replicas and restarts from queueing it twice. The sweep costs what the daily one
  does: one `radar-project` per World Bank project, ISRs and estimates fetched only when due.
- `refresh-panel-cases` weekly; the sweep refreshes an empty or 8-day-old register first.
- After each run, the members of every organization that checked an open tender
  (`compliance_scores`) get a `radar_signal` notification when its own or its award's
  checks raised a high signal: once per tender and organization.
- `RADAR_ENABLED` (worker, default on) turns the feature off.
- `backfill-fx` (queue `maintenance`), an operator's one-off: historical rates for every
  day a World Bank award's prices (the row's currency, `price_parts`) or its estimate are in
  a currency other than the dollar, the award date else the notice date. Per batch of
  `limit` days (100) it reads the ECB's whole history (`eurofxref-hist.zip`) and stores the
  day in force on each, then asks the Central Bank's archive (`json/all/<date>/`), a second
  apart and three tries each, about the days the ECB cannot price, unless a Central Bank
  rate is stored on that date; then the National Bank of Tajikistan's
  (`nbt.tj/en/kurs/export_xml.php?date=<date>`), the same way, for the currencies of a day
  that still have no rate within `NEAR_RATE_DAYS`, and only those: it quotes some forty,
  AFN, AMD, AZN, BYR/BYN, KGS, KZT and MDL among them, back to 2009, cross rates through the
  somoni. Only rows `fx_rates` lacks are added, so the ECB's and the feed's rows are never
  changed, and neither central bank stores a currency the ECB quoted in the two weeks
  before. `continueUntilDone` queues the next batch after the last day; a batch a bank
  stopped fails with the day to resume after (`afterDate`), a cancelled one says so.
  Measured 2 December 2026: 2,469 days, 2,331 of them for the Central Bank, about an hour. It is not
  an aggregate job: the feed has no rates before its first day. Queue it from the worker
  container (`node --input-type=module` in `/app/apps/worker`) with `@pintell/jobs`:
  `enqueue(bindQueue(new Queue('maintenance', { connection, ...queueOptions('maintenance') }), 'maintenance'), 'backfill-fx', { continueUntilDone: true })`.
  The next daily sweep reads the new rates.
- By hand: `bun run radar:run -- P162263 P158372` (add `--panel` to refresh the Panel
  register, `--refresh` to refetch ISRs) against the database in `DATABASE_URL`.

`RADAR_RULES_VERSION` (`packages/contracts/src/enums/radar.ts`, re-exported by the domain) goes up whenever a rule or
threshold changes what a check reports. The API answers `pending` for a row computed
under older rules rather than showing it, and the next run replaces it: the sweep the
worker queues at boot after such a release (see _Runs_).

## API and page

`GET /v1/tenders/:id/radar` (members): `unsupported` for other banks, `pending` before a
run, else the notice's results followed by its project's, with the sources' freshness. When
the project's row was computed under older rules (or not at all), its checks are left out and
`projectPending` is true; the tender page, the decision card and the chat record each say
the buyer's and project's checks are missing, never that they are clean.
`GET /v1/projects/:id/radar` (members): the project's own results, same shape, plus
`noticeLevels`: the project's notices by the top level of their current radar and the
newest five flagged high. Every result of a rule-based check carries `rule` (paragraph,
verbatim quote, highlights, the Regulations' title, edition and PDF link), which the API
adds from `RADAR_CATALOG` (`radarRule`) when it serves the row, so stored rows need no
recompute when a quote changes.
`GET /v1/companies/:slug/radar` (members): every spelling of the company
(`company_aliases`, ARCHITECTURE.md) against the list, each listing once as its closest
spelling matched it (exact or similar, active or ended, whether it bars Bank tenders), and
its awards under any spelling whose award checks raised something, worst first
(`awardsChecked` counts what the radar read).

`GET /v1/organization/partners/screening` (members of a confirmed organization) screens
the organization's saved JV partners (`jv_partners`, name and country), and
`POST /v1/organization/partners/screening` `{ names }` up to 20 typed names (a partner, a
subcontractor, a competitor: TenderRadar's `--partners`; 2–200 characters, letters of any
script, digits and the punctuation firm names print, checked at the boundary). Each name goes
through the radar's own matching (`matchParticipant` over `newestPerListing`, `looseFirmKey`
included) against both lists, `idb` and `worldbank`; each listing it matched is returned once
with its kind (`exact`, or `similar`: a person must confirm), the list (`source`) and that
list's page (`debarmentListUrl`), active or ended. A name too short to compare is
`screened: false`, never clear, and a missing or stale list answers `not_checked` with the
radar's reason (`sanctionsListState`, the same 14 days). Each call reads the whole lists, so
the routes have their own rate limit (`screening`, 20 a minute per user). The profile page
shows both under the JV partners in ledger rows: name, match, listed firm, list, since or
until, a link.

The tender page's risk block and the project page's radar offer **Download the report
(Excel)**: `/<locale>/tenders/:id/radar-report` and `/<locale>/projects/:id/radar-report`, web
route handlers that read the radar from the API with the member's token (so the API's member
guard and rate limit apply; anyone else is sent to sign in first) and answer
`private, no-store`. The workbook follows TenderRadar's: **Summary** (the notice or project,
signals by level, what was read and when, the stale marks, how to read the confidence),
**Signals** (one finding a row: scope, level, check, basis, the finding as the page writes
it, its confidence, what to do, up to five source texts verbatim with their marked words and
links, the Bank rule's paragraph, verbatim text and link, an empty reviewer-notes column),
**Coverage** (every check: signal, found nothing with what it read, could not run or does not
apply with why), **Awards** (the project's newest 200 awards from
`GET /v1/awards?projectId=`, one row per bidder: role, prices, the reason given for a
rejection, the notice link), **Manual checks** (the Limits below, with a notes column) and
**Sources** (each source link once, the Regulations included). It is built in the web app
because the radar's words live in its message catalogues (uz, en, ru), with the SheetJS
`xlsx` package the expert search export already uses; every cell is written as text, so a
quoted "=" is never a formula, and a cell is cut at Excel's 32,767 characters. The API keeps
serving JSON only.

Every tender list (`GET /v1/tenders`, recommendations, a project's and a team lead's
notices) carries `radarLevel`, the notice's top level under the current rules, and the
list filter `radar=high|medium` keeps tenders flagged at least that seriously (saved
searches and their digests included).

The tender page shows a **Risk signals** block after the award: signals by level, then
one section per scope with ledger rows (level, check, what was found, basis), each
finding as a sentence filled from its facts and its source texts one click away with the
decisive words marked. Each row also says what to do (the reader's own step where one is
known, then the question for the buyer the decision card asks), why the check has its
level (its thresholds, `web-tenders/radar-levels.*`), and, for a rule-based check, the
Bank rule folded under its paragraph; a check whose `checked` facts carry `citedEdition`
says its paragraph numbers may differ in that edition. A debarment-list quote links the
list its listing came from (`debarmentListUrl`): the Bank's debarred-firms page for
`source: 'worldbank'`, the IDB's page for `idb`. Checks that found nothing are folded with
what they read (`web-tenders/radar-clear.*`; a sanction check adds `listedFromCountry`
where the country is known), checks that could not run with the reason. The footer dates
the sources, the Inspection Panel register included; `sanctionsFetchedAt` is the older
list's date (`listConfirmedAt`), so it is labelled as both lists'. It marks the lists after
14 days (`RADAR_SANCTIONS_STALE_DAYS`, the day the sanction checks stop) and the register
after 8 (`RADAR_PANEL_STALE_DAYS`). Under
the checks, "What the radar does not check" lists the manual checks (Limits) with where
to do them. List rows mark a high, medium or low level ("Risk: High") linking to that
block; the project page shows the project's notices by level, its high ones linked, and
the project's radar, and the company page the company's. Messages are in
`packages/i18n/src/messages/enums/radar*.ts` and `web-tenders/radar*.ts`.

The decision card of the compliance check (`POST /v1/tenders/:id/assessment`,
`decision.radar`) reads the same view: high and medium signals are listed as questions to
put to the buyer, each with its worst finding and a link to this block, and they turn a
"submit" into "ask the client before you submit" — never anything stronger, and advice
that already asks something of the firm stands. `pending`, `unsupported` and a radar that
could not be read are said as such, never as "no risk". The tender chat gets the radar as
a citable record (`packages/ai/src/chat/radar-record.ts`: every signal with its facts,
its Bank rule's governing words and link, a quote and its link, the clear and unchecked
checks by name, or the pending/unsupported state), and a tender thread offers a starter
question about its risk signals; its citation leads to this block, and the prompt (v8) keeps the model to the
signals the record lists and to the radar's framing. The record names checks, reasons and
facts in plain words with their units (`radar-facts.ts`: "revised US$ 177 m", never
`revised=177` or `disbursement_lag`), because an identifier in a record came back as an
identifier in the answer.

## Operator console

`GET /v1/console/radar` (console module `compliance`) and the console screen **Risk
radar** (`/compliance/radar`, under Data pipeline) answer whether the radar is healthy
in production. Problems are stated first, worst first; a healthy radar shows none.

| Figure                        | Read from                                                                                                                                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sweep state                   | the latest `radar_sweeps` row against the `radar-sweep` schedule in `@pintell/jobs`: `ran` since it was last due, `waiting` within two hours of it (the `enrich` queue may be busy), `missed` after that, `never` without a row |
| Projects queued, to visit now | the sweep's row; the live World Bank projects the worker's `worldBankProjectIds` would queue today                                                                                                                              |
| Not recomputed since it began | those projects whose `project_radars` row is missing or older than the sweep's start: still queued, or failed                                                                                                                   |
| Failed project runs           | `radar-project` jobs in the `enrich` queue's failed set since the sweep began, with reasons (the newest 200 failures are read; more is shown as "at least"); unknown, not an error, when Redis does not answer                  |
| Stored results                | live World Bank notices and their projects against `notice_radars` / `project_radars`: current `RADAR_RULES_VERSION`, other rules (served as `pending`), never computed                                                         |
| ISR reports                   | `project_isr_reports` by status: read, `failed` (could not fetch; retried after a week), `not_isr` (fetched, not readable as a report); the latest twenty problems                                                              |
| Debarment list                | `listConfirmedAt` over `newestPerListing`, as the worker dates it; `listFreshness` (domain) gives the days left and the day sanction checks stop. A warning three days before, an error once they stopped                       |
| Inspection Panel register     | the newest `panel_cases.fetched_at` and the case count; stale after `RADAR_PANEL_STALE_DAYS` (8), the age at which the sweep refreshes it first                                                                                 |
| Radar alerts                  | `radar_signal` notifications in the last seven days: rows, tenders, organizations                                                                                                                                               |

The screen refreshes every five minutes while the tab is visible.

## Verification

Ten tenders TenderRadar shipped as samples (OP00438519, OP00453992, OP00460945,
OP00463901, OP00467875, OP00468190, OP00468339, OP00475091, OP00477739, OP00477947; nine
projects) were run through both and every signal checked by hand against the notice, the
award texts, the ISRs and the lists. `verification-cases.test.ts` pins the cases found:

- TenderRadar flagged a disbursement lag on a project ahead of pace (OP00468190), took a
  TTL change from the stale projects API, flagged conflict-of-interest boilerplate, and
  judged repeat winners as risk. Dropped or made context here.
- Found and fixed while checking: rivals misparsed into a winner's JV (Royal Dizayn read as
  an awarded firm); mixed-currency awards read as a 12,000-fold rise (OP00353889); an
  upstream price typo read as a lost lowest bid (OP00269829); a bare "/2" read as a
  re-tender and different packages sharing a serial joined (P158372, P162263); an award
  in between not separating two contracts (P178286); single bids counted from rows that
  dropped the evaluated firms (P178286, P181086); an IDB-only sanction rated as binding
  Bank tenders (Tractebel); one mass-rejection threshold for countries whose norm is 6%
  and 22%; prices printed at exactly twice the evaluated one counted as rises; prices never
  read from the text because the page prints a full stop after each label, which put a
  project's awarded value in the billions of dollars.

## Limits

- World Bank only: the other banks publish no award lists, ISRs or estimates in a form
  the checks can use.
- Public holidays are left out only for the borrowers and years the calendars cover
  (Holiday calendars); elsewhere business days leave out weekends only.
- Rates before August 2026 are only what `backfill-fx` adds: the ECB's since 1999 for the
  currencies it quotes, the Central Bank of Uzbekistan's for the rest, which it quotes
  from September 2017 (KGS, KZT, TJS, AFN, BYN, GEL) and May 2018 (AMD, AZN, MDL), and
  before that the National Bank of Tajikistan's, from 2009: cross rates of four-digit
  quotes through the somoni (0.9103 somoni for 10 afghani), within a tenth of a per cent
  of the currency's own central bank (23 August 2016: KGS 0.004%, KZT 0.02%, AMD 0.09%,
  BYN 0.001%); Da Afghanistan Bank's archive starts in 2019. A price in two currencies
  with no rate within a week of the award (`NEAR_RATE_DAYS`) is not compared
  (`no_fx_rate_on_date`): awards before 2009 among them. A currency the World Bank prints
  by name (the Small Assignment template: "Kyrgyzstan Som", "United States Dollars", 16
  names on 2,988 award rows in December 2026) is read as its ISO code from a fixed list of
  those names (`packages/domain/src/radar/currency-names.ts`), and "BYR" on an award after
  Belarus's July 2016 redenomination as BYN (notices print both for one amount,
  OP00061358); a name not on it is never converted (`no_fx_rate`), and neither is an award
  row with no currency (273 results). 54 winning contracts print a price in several
  currencies, 766 an evaluation and a contract in different ones (December 2026).
- Contract amendments after signature are not published as data.
- The IDB list does not say which of the IDB's own sanctions the Bank enforces; the Bank's own
  list does for those it cross-debarred ("IDB cross debarment"), and that row is the one
  reported. The Bank's temporary suspensions are not published.
- Address, phone and beneficial-owner links between bidders are not checked.
- Partner screening compares names only: a typed name carries no country, so a namesake
  abroad reads as a match until a person compares the address and registration number.
