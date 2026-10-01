import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UpstreamParseError } from '../errors.js';
import { CookieJar } from '../http/cookie-jar.js';
import { HttpClient } from '../http/http-client.js';
import { ADB_RETRY_POLICY } from '../http/retry-policy.js';
import { parseHtml } from '../html/dom.js';
import { CmsSession } from './session.js';

const ORIGIN = 'https://selfservice.adb.org';
const PAGE = `<form id="DefaultFormName" action="/OA_HTML/OA.jsp?page=/adb/CsrnProfilePG">
  <input type="hidden" name="_FORM" value="DefaultFormName"></form>`;
const STATE = { url: `${ORIGIN}/OA_HTML/OA.jsp?page=x`, document: parseHtml(PAGE) };
const DOWNLOAD = { event: 'oaViewAttachment', _FORMEVENT: 'Mode=VIEW&&DocumentId={!!doc}' };

let agent: MockAgent;

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
});

afterEach(async () => {
  await agent.close();
});

function session(maxFileBytes = 1024): CmsSession {
  const http = new HttpClient({
    upstream: 'adb',
    userAgent: 'PintellTest/1.0',
    timeoutMs: 5_000,
    retry: ADB_RETRY_POLICY,
    maxResponseBytes: 256,
    dispatcher: agent,
    cookieJar: new CookieJar(),
    sleep: () => Promise.resolve(),
  });
  return new CmsSession(http, { maxFileBytes, fileTimeoutMs: 5_000 });
}

function serveDownloadPost(): void {
  agent
    .get(ORIGIN)
    .intercept({
      path: '/OA_HTML/OA.jsp?page=/adb/CsrnProfilePG',
      method: 'POST',
      body: (body) => new URLSearchParams(body).get('event') === 'oaViewAttachment',
    })
    .reply(302, '<html>moved</html>', {
      headers: { location: '/OA_HTML/OADownload.jsp?transactionid=1&retainAM=Y' },
    });
}

describe('CmsSession.download', () => {
  it('follows the post to OADownload.jsp and keeps the file’s bytes and name', async () => {
    serveDownloadPost();
    const pdf = Buffer.from('%PDF-1.7 terms of reference');
    agent
      .get(ORIGIN)
      .intercept({ path: '/OA_HTML/OADownload.jsp?transactionid=1&retainAM=Y' })
      .reply(200, pdf, {
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': 'Attachment; Filename=RFP Section 1 - Letter of Invitation.pdf',
        },
      });

    const file = await session().download(STATE, DOWNLOAD, undefined);

    expect(file.contentType).toBe('application/pdf');
    expect(file.filename).toBe('RFP Section 1 - Letter of Invitation.pdf');
    expect(Buffer.from(file.bytes).toString()).toBe('%PDF-1.7 terms of reference');
  });

  it('takes a file larger than a page may be, up to the file cap', async () => {
    serveDownloadPost();
    agent
      .get(ORIGIN)
      .intercept({ path: '/OA_HTML/OADownload.jsp?transactionid=1&retainAM=Y' })
      .reply(200, Buffer.alloc(900, 1), {
        headers: { 'content-type': 'application/octet-stream' },
      });

    const file = await session(1024).download(STATE, DOWNLOAD, undefined);

    expect(file.bytes.byteLength).toBe(900);
  });

  it('refuses an error page served in place of the file', async () => {
    serveDownloadPost();
    agent
      .get(ORIGIN)
      .intercept({ path: '/OA_HTML/OADownload.jsp?transactionid=1&retainAM=Y' })
      .reply(200, '<html>Error Page</html>', { headers: { 'content-type': 'text/html' } });

    await expect(session().download(STATE, DOWNLOAD, undefined)).rejects.toBeInstanceOf(
      UpstreamParseError,
    );
  });
});
