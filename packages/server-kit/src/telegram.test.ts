import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  escapeTelegramHtml,
  type FetchLike,
  formatContactRequestMessage,
  formatNewOrganizationMessage,
  MAX_MESSAGE_CHARS,
  TelegramDeliveryError,
  TelegramNotifier,
} from './telegram.js';

const TOKEN = '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef012';
const payloadSchema = z.object({
  chat_id: z.string(),
  text: z.string(),
  parse_mode: z.literal('HTML'),
  link_preview_options: z.object({ is_disabled: z.literal(true) }),
});

interface Sent {
  url: string;
  init: RequestInit;
}

function stubFetch(status: number, body: string): { fetch: FetchLike; sent: Sent[] } {
  const sent: Sent[] = [];
  return {
    sent,
    fetch: (url, init) => {
      sent.push({ url, init });
      return Promise.resolve(new Response(body, { status }));
    },
  };
}

function notifier(fetchImpl: FetchLike): TelegramNotifier {
  return new TelegramNotifier({ botToken: TOKEN, channelId: '-1001234567890', fetch: fetchImpl });
}

describe('TelegramNotifier', () => {
  it('posts an HTML message without link previews to the configured channel', async () => {
    const { fetch, sent } = stubFetch(200, '{"ok":true,"result":{}}');
    await expect(notifier(fetch).sendMessage('<b>hello</b>')).resolves.toEqual({ sent: true });

    const [request] = sent;
    expect(request?.url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(request?.init.method).toBe('POST');
    expect(request?.init.signal).toBeInstanceOf(AbortSignal);
    const body = request?.init.body;
    expect(typeof body).toBe('string');
    const payload = payloadSchema.parse(JSON.parse(typeof body === 'string' ? body : 'null'));
    expect(payload).toMatchObject({ chat_id: '-1001234567890', text: '<b>hello</b>' });
  });

  it('does nothing when not configured, and refuses half a configuration', async () => {
    const { fetch, sent } = stubFetch(200, '{"ok":true}');
    const silent = new TelegramNotifier({ botToken: '', channelId: undefined, fetch });
    expect(silent.configured).toBe(false);
    await expect(silent.sendMessage('hi')).resolves.toEqual({
      sent: false,
      reason: 'not_configured',
    });
    expect(sent).toHaveLength(0);
    expect(() => new TelegramNotifier({ botToken: TOKEN })).toThrow(RangeError);
  });

  it("surfaces Telegram's reason and status, never the token", async () => {
    const { fetch } = stubFetch(
      400,
      '{"ok":false,"error_code":400,"description":"Bad Request: chat not found"}',
    );
    const outcome = notifier(fetch).sendMessage('hi');
    await expect(outcome).rejects.toBeInstanceOf(TelegramDeliveryError);
    await expect(outcome).rejects.toMatchObject({ status: 400, retryAfterSeconds: null });
    await expect(outcome).rejects.toThrow(/chat not found/);
  });

  it('passes on the retry-after of a rate limit', async () => {
    const { fetch } = stubFetch(
      429,
      '{"ok":false,"description":"Too Many Requests","parameters":{"retry_after":17}}',
    );
    await expect(notifier(fetch).sendMessage('hi')).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 17,
    });
  });

  it('handles an unreadable reply', async () => {
    const { fetch } = stubFetch(502, '<html>bad gateway</html>');
    await expect(notifier(fetch).sendMessage('hi')).rejects.toThrow(/502 unreadable reply/);
  });

  it('redacts the token from transport errors', async () => {
    const failing: FetchLike = (url) =>
      Promise.reject(new TypeError(`Failed to parse URL from ${url}`));
    const outcome = notifier(failing).sendMessage('hi');
    await expect(outcome).rejects.toBeInstanceOf(TelegramDeliveryError);
    const error = await outcome.then(
      () => undefined,
      (caught: Error) => caught,
    );
    expect(error?.message).not.toContain(TOKEN);
    expect(error?.message).toContain('[redacted]');
    expect(error?.cause).toBeUndefined();
  });

  it('rejects empty and oversized messages before sending', async () => {
    const { fetch, sent } = stubFetch(200, '{"ok":true}');
    await expect(notifier(fetch).sendMessage('  ')).rejects.toThrow(RangeError);
    await expect(notifier(fetch).sendMessage('x'.repeat(MAX_MESSAGE_CHARS + 1))).rejects.toThrow(
      RangeError,
    );
    expect(sent).toHaveLength(0);
  });
});

describe('contact requests', () => {
  const notice = {
    name: ' Aziz <b>Karimov</b> ',
    email: 'aziz@example.uz',
    message: 'We bid on ADB roads.\n_Call_ me: https://example.uz/?a=1&b=2',
    locale: 'ru',
    receivedAt: new Date('2026-11-27T09:05:00Z'),
  };

  it('writes the form as plain lines, exactly as typed', () => {
    expect(formatContactRequestMessage(notice).split('\n')).toEqual([
      'New contact request',
      'Name: Aziz <b>Karimov</b>',
      'E-mail: aziz@example.uz',
      'Language: ru',
      'Received: 2026-11-27 09:05 UTC',
      '',
      'Message:',
      'We bid on ADB roads.',
      '_Call_ me: https://example.uz/?a=1&b=2',
    ]);
  });

  it('leaves the message block out when only an address was left', () => {
    const text = formatContactRequestMessage({ ...notice, message: '  ' });
    expect(text).not.toContain('Message:');
    expect(text.endsWith('UTC')).toBe(true);
  });

  it('sends text without a parse mode, so nothing typed is read as markup', async () => {
    const { fetch, sent } = stubFetch(200, '{"ok":true,"result":{}}');
    const text = formatContactRequestMessage(notice);
    await expect(notifier(fetch).sendText(text)).resolves.toEqual({ sent: true });

    const body = sent[0]?.init.body;
    const payload = z
      .object({ chat_id: z.string(), text: z.string(), parse_mode: z.string().optional() })
      .parse(JSON.parse(typeof body === 'string' ? body : 'null'));
    expect(payload).toEqual({ chat_id: '-1001234567890', text });
  });
});

describe('formatNewOrganizationMessage', () => {
  it('lists who registered, how to reach them, when and where to review', () => {
    const text = formatNewOrganizationMessage({
      organizationName: 'Tashkent Engineering <LLC> & Co',
      organizationKind: 'Consulting firm',
      createdBy: { name: 'Aziz_Karimov', email: 'aziz@example.uz', phone: '+998901234567' },
      createdAt: new Date('2026-09-24T05:07:00Z'),
      consoleUrl: 'https://console.pintell.uz/organizations/org_1?tab="review"',
    });
    expect(text.split('\n')).toEqual([
      '<b>New organization awaiting review</b>',
      'Organization: <b>Tashkent Engineering &lt;LLC&gt; &amp; Co</b>',
      'Kind: Consulting firm',
      'Registered by: Aziz_Karimov',
      'E-mail: <code>aziz@example.uz</code>',
      'Phone: <code>+998901234567</code>',
      'Registered: 2026-09-24 05:07 UTC',
      'Status: awaiting confirmation',
      '<a href="https://console.pintell.uz/organizations/org_1?tab=&quot;review&quot;">Open in the console</a>',
    ]);
  });

  it('omits optional lines and clips runaway fields', () => {
    const text = formatNewOrganizationMessage({
      organizationName: 'A'.repeat(500),
      createdBy: { name: 'Solo' },
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    expect(text).not.toMatch(/Kind:|E-mail:|Phone:|<a /);
    const organizationLine = text.split('\n')[1] ?? '';
    expect(organizationLine.length).toBeLessThan(260);
    expect(organizationLine).toContain('…');
  });

  it('escapes the characters Telegram HTML reserves', () => {
    expect(escapeTelegramHtml('a < b && "c" > d')).toBe('a &lt; b &amp;&amp; &quot;c&quot; &gt; d');
  });
});
