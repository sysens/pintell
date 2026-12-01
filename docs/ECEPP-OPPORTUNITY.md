# ECEPP authenticated opportunity scrape

The EBRD opportunity scraper uses native Node.js HTTP requests. It never opens
a browser and does not execute portal JavaScript. A single `EbrdHttpClient`
keeps its first-party cookie session while it reads the list and opens notices
in order.

Run it from the repository root:

```bash
bun run ebrd:opportunity 34173410 46494946
```

The command checks the portal session before the first listing request. If the
portal redirects to CAS, it posts the current form's hidden state and the
server-side `EBRD_EMAIL` and `EBRD_PASSWORD` values. It retains cookies for
following notices. If **Access Opportunity** later redirects to login, it
authenticates once and resumes that notice. No credentials, cookies, CAS ticket,
or CSRF value is written to output.

For every notice, it reads the public detail page, follows **Access Opportunity**,
selects the exact exercise by ECEPP ID or full name, then stops at the exercise
page. A direct redirect to the exercise is allowed only when that page contains
the expected name or ID. It never downloads documents or sends a response.

## Worker configuration

Set both values in the worker environment to enable authenticated ECEPP sync:

```dotenv
EBRD_EMAIL=
EBRD_PASSWORD=
```

When absent, the existing public read-only EBRD client remains in use. When
present, the worker uses `EbrdHttpClient` for listings and notice pages. The
credentials are rejected if only one is configured.

## MFA token by email

The ECEPP account has multifactor authentication: after the credentials POST,
CAS answers with a token page and emails a six-digit code ("ECEPP - Login
Token Requested") to the account's address. That address is a duck.com mask
forwarding to a Gmail mailbox, so the worker reads the code over IMAP:

```dotenv
EBRD_OTP_GMAIL_USER=          # the Gmail address the mask forwards to
EBRD_OTP_GMAIL_APP_PASSWORD=  # a Google app password, not the account password
```

Both values are configured together and require `EBRD_EMAIL`/`EBRD_PASSWORD`.
The app password needs 2-Step Verification on the Google account (Google
account → Security → App passwords); regular passwords cannot sign in to IMAP.

CAS emails a code only on demand: a challenge raised inside the 30-minute
validity of an earlier code sends nothing, and codes are single-use — a spent
one is refused with a bare HTTP 401. So on every attempt the session first
asks CAS to email a fresh token (`_eventId=resend`, which always sends), then
reads the mailbox for the email that resend triggered (polling every 5 s, up
to five minutes — the duck.com→Gmail forward can lag by minutes under load).
A rejected code or a 401 starts one more resend-and-read cycle, never
resubmitting the same code; two cycles without acceptance fail the login.
This also covers CAS resuming directly on the MFA page, whose email predates
the session.
Without the mailbox configured, an MFA challenge fails the login as before.
Neither the code nor the mailbox address is written to logs or run notes.

## Proxy pool

ECEPP requests leave through a pool of proxies filled by Webshare, Decodo, or
both. The authenticated HTTP session uses one IP until a 403, 429, timeout, or
network failure. Such an IP is cooled down and the request continues through
the next proxy; each proxy maintains its own cookie session.

**Webshare.** Set `WEBSHARE_PROXY_FILE` to a local file containing one
`ip:port:username:password` record per line, or set `WEBSHARE_API_KEY` to load
valid proxies from Webshare.

**Decodo.** Set `DECODO_USERNAME`, `DECODO_PASSWORD` and `DECODO_IP_COUNT`
together. The datacenter gateway `dc.decodo.com` binds one static IP of the
plan to each port from 10001 up, so the pool is that many ports of one host and
no list is downloaded; a port past the plan's count wraps around to the first
IP, which is why the count must be the plan's. Port 10000, which changes IP on
every request, is never used: a cookie session has to stay on one IP.
`DECODO_HOST` and `DECODO_FIRST_PORT` override the defaults.

With both configured the two lists alternate in one pool, so a provider that
stops answering costs every other attempt rather than a run of them. A
configured provider that cannot list its proxies fails the run with its own
name in the error (`Webshare: proxy API answered HTTP 403`); it is never
dropped silently. `WEBSHARE_MAX_ATTEMPTS`, `WEBSHARE_COOLDOWN_MS` and
`WEBSHARE_RETRY_DELAY_MS` govern the rotation of the whole pool, whichever
provider filled it. The worker's startup log reports the providers as
`ebrd.transport`: `direct`, `webshare`, `decodo` or `webshare+decodo`.

All ECEPP requests stay on `https://ecepp.ebrd.com`. If the portal emits its
known first-party HTTP redirect after CAS login, the client upgrades that one
redirect to HTTPS before making a request, so session data is never sent in
clear text.

The client uses the worker's Node.js runtime because its HTTP proxy dispatcher
is not implemented by Bun's Undici compatibility layer.

Sources: [Webshare connection modes](https://apidocs.webshare.io/proxy-connection),
[Webshare list API](https://apidocs.webshare.io/proxy-list/list),
[Decodo datacenter session ports](https://help.decodo.com/docs/datacenter-pay-per-ip-proxy-quick-start).

## Mirrored notices: section files (`capture-ebrd-files`)

In production EBRD notices come from the IFI Aggregator mirror (`MIRROR_MODE=write`,
`INGEST_ENABLED=false`), so the walk above never runs there. The feed lists one document
per ECEPP notice, the exercise's `https://ecepp.ebrd.com/respond/…` link, which only a
signed-in session opens; it stays `pending` and L3 reads nothing. The qualification
criteria and the requirements sit in the exercise's section files.

Until 2026-11-26 Pintell's own sync captured those files (`ebrd:<notice>:<questionId:docIndex>`
source keys). The mirror then unlinked every one of them on its first update of each
notice, because the feed does not list them: on 2026-12-01 production held 618 such files
(1.67 GB, every one with stored bytes and text), none linked, covering 32 of the 33 open
EBRD notices.

### What the job does

`capture-ebrd-files` runs on the `ingest` queue (worker-core), hourly at :26:

1. Takes the open EBRD notices (`isOpenOpportunity`) with an ECEPP notice number
   (`EBRD-<displayNoticeId>`; `EBRD-COM-…` notices of EBRD's own website have no
   exercise). The ECEPP ID comes from the stored notice page (`raw_payload.detail.eceppId`),
   else from the public notice page.
2. Picks the due ones: never read, then read longest ago once 24 hours have passed; at most
   40 a run, none started after 20 minutes. When each was last read lives in the cache
   Redis (`pintell:source:ebrd:exercise-checks:v1`); losing it costs one more read of each
   exercise. A tick with nothing due touches ECEPP not at all.
3. Reads the account's Response Manager once, then per notice opens its exercise
   (`noticeExercise`: an exercise not on the Response Manager is opened through Access
   Opportunity, which registers the account's interest, the owner's standing choice of
   2026-09-29; the run's `notes` name each one) and reads its sections.
4. Downloads only the files of the sections compliance reads ("Eligibility and
   Qualification", "Requirements") whose version, the file name ECEPP shows, differs from
   the stored row's. Held is asked by source key, linked or not, so the files captured
   before the mirror are linked again without a download.
5. Links them to the notice, and unlinks an `ebrd:` file the exercise no longer offers
   (never when the read found no file at all: a page whose layout changed must not unlink
   everything). Files of the other sections are not registered: only the session opens them.
6. Hands the notices on to be read like any captured file (`index-document` when indexing is
   on, `extract-notice` for open notices of the reading scope). A file only linked again is new
   to its notice by its link time: the already-read decision takes the later of a document's
   fetch and its link (`latestUsableDocumentArrivals`), so an ordinary pass reads it, and the
   `extract-pending` sweep picks it up if that pass is lost. What was linked before a run broke
   is handed on as well.

It never writes a notice row. The mirror leaves `ebrd:` links in place
(`feedMayUnlink` in `apps/worker/src/processors/mirror/document-plan.ts`, beside `console:`
uploads). It is not in `AGGREGATE_JOBS`, so it runs with `INGEST_ENABLED=false`.

### ECEPP limits

- **One session at a time.** The job uses the worker's one `EbrdHttpClient` (the ingest
  queue runs one job at a time) under the EBRD sync's lease (`ingest:sync:ebrd`), so it never
  shares the session with a `sync-ebrd` walk. A sign-in elsewhere with the same account (a
  browser, `bun run ebrd:opportunity`) ends the worker's session, and its next run signs in
  again with a new emailed code. Do not run the CLI against the production account while the
  job is on.
- **MFA by email.** A run signs in only when a notice is due. A run that cannot read the
  Response Manager stops before any notice; two notices failing in a row stop the run, and
  the failed ones are tried again next hour. The job is not retried by BullMQ
  (`attempts: 1`): the hourly schedule is the retry, so a broken sign-in asks for at most
  one round of codes an hour.
- **A dropped session.** ECEPP answers a session it no longer honours with a public page, not a
  login form. The Response Manager (`table#responses`) and an exercise's pages are therefore
  accepted only as a signed-in session is served them; anything else signs in afresh and asks
  once more (`EbrdHttpSession.readSignedIn`), and an Access Opportunity answered signed out
  fails the notice for the next run. Before this, an hour-old session read the Response
  Manager as empty: on 2026-12-01 a run opened eight exercises the account already held and
  found no exercise for ten more. The run's result names such notices (`noExerciseIds`).
- **Slow downloads.** Unchanged files are never downloaded; a file is tried through at most
  two proxies (`FILE_PROXY_ATTEMPTS`), archives under the larger ceiling, and the run stops
  starting notices after 20 minutes.

### Storage

Files are stored content-addressed (`CapturedFileRun`): the same bytes are one object. The
open notices' files are already stored (252 files, about 1 GB on 2026-12-01), so the first run
downloads only what changed since 2026-11-26. A new notice brings its exercise's two
sections, often with archive members (the 618 earlier captures averaged 2.7 MB). Nothing
deletes the captures of closed notices, as before.

### Turning it on, and what it costs

`EBRD_FILES_ENABLED` (worker-core, default `false`) registers the schedule; it needs the
ECEPP account and `HARVEST_ENABLED`. Switched off, a run that names its notices still goes
ahead, which is how to try one notice first: queue `capture-ebrd-files` on the `ingest`
queue with `{ "trigger": "operator", "noticeIds": ["EBRD-46863246"] }`.

The job spends nothing itself. The readings it queues are paid and follow the extraction
rules: every open focus notice under `EXTRACTION_ENABLED=true`, a tender an organization
asked about in any case, within `EXTRACTION_DAILY_CAP_USD` and `EXTRACTION_MONTHLY_CAP_USD`
(on 2026-12-01 production set them to $100,000 and $1,000,000, so they bound nothing). The
first run linked files to about 32 notices. The trial reading of `EBRD-37043155` (two files,
22k characters) cost $0.22; L3 reads at most three documents a notice, so expect roughly
$0.10–0.40 a notice.

### Not covered

- An archive replaced by a new version keeps linked the members the new one lacks.
- The feed's `respond/` link row stays `pending`; it is harmless and the feed's to change.
- There is no console button: an operator run is queued by hand.
