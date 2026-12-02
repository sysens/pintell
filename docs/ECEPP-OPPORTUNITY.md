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

## Mirrored notices: section files from the IFI Aggregator

In production EBRD notices come from the IFI Aggregator mirror (`MIRROR_MODE=write`,
`INGEST_ENABLED=false`), so the walk above never runs there. The public listing gives a notice
only its ECEPP "respond" link; the qualification criteria and the requirements sit in the
exercise behind the sign-in.

The aggregator signs in and captures them (`pipeline/ecepp/` and `docs/ECEPP.md` in the feed
repository): the files of the "Eligibility and Qualification" (`rfp_section`) and "Requirements"
(`tor`) sections, archives expanded, text and line spans extracted. They reach Pintell as
captured documents listed on the notice, through the signed, encrypted change feed like every
other document. Pintell does not sign in to ECEPP in production.

- **Matching.** A feed document Pintell has never seen is matched to a stored row by the SHA-256
  of its bytes (`documentRef`), so a file Pintell already holds under an `ebrd:` source key (its
  own sync until 2026-11-26, then `capture-ebrd-files`) takes the feed's id and stays linked. A
  file whose bytes changed since becomes a new row.
- **Links follow the feed.** `ebrd:` is not a Pintell-held key (`feedMayUnlink`): a section file
  the aggregator no longer lists (withdrawn, replaced by a new version) leaves the notice like
  any feed document.
- **Reading.** A re-matched file keeps its link time and is not read again; a new or changed
  file is read like any new document (`latestUsableDocumentArrivals`).
- **One session per account.** The aggregator holds the account's only ECEPP session. A sign-in
  with the production account anywhere else (a browser, `bun run ebrd:opportunity`) ends it and
  costs the next run a new e-mailed code.

History: from 2026-12-01 Pintell's worker captured these files itself (`capture-ebrd-files`,
sysens/pintell #73–#76). On 2026-12-02 the owner moved the capture to the aggregator, which
delivers the files encrypted over its API; the job was retired and its BullMQ scheduler is
removed at boot (`RETIRED_SCHEDULERS` in `packages/jobs/src/schedules.ts`). Its lessons went
with it: the stale-session check (`table#responses`), the MFA resend, HTTP 500 on questionnaire
pages, slow archives and the size ceiling.
