import { TelegramNotifier } from '@pintell/server-kit';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { contactTelegramConfig } from '../../config/contact-telegram.js';
import { testContext } from '../../testing/fakes.js';
import { ContactRequestHandler } from './contact-request.handler.js';

const OPERATORS = {
  TELEGRAM_BOT_TOKEN: '123456:abcdefghijklmnopqrstuvwxyz0123456789',
  TELEGRAM_CHANNEL_ID: '@pintell_ops',
  TELEGRAM_API_URL: 'https://api.telegram.org',
};
const CONTACT = {
  CONTACT_TELEGRAM_BOT_TOKEN: '654321:zyxwvutsrqponmlkjihgfedcba9876543210',
  CONTACT_TELEGRAM_CHAT_ID: '100200300',
};

const request = {
  name: 'Jane <i>Doe</i>',
  email: 'jane@pearl.test',
  message: 'We bid on ADB roads & bridges.',
  locale: 'en',
  receivedAt: '2026-11-27T09:05:00.000Z',
} as const;

const sentSchema = z.object({
  chat_id: z.string(),
  text: z.string(),
  parse_mode: z.string().optional(),
});

describe('contactTelegramConfig', () => {
  it('uses the contact bot and chat when both are set', () => {
    expect(contactTelegramConfig({ ...OPERATORS, ...CONTACT })).toEqual({
      botToken: CONTACT.CONTACT_TELEGRAM_BOT_TOKEN,
      channelId: '100200300',
      apiUrl: 'https://api.telegram.org',
    });
  });

  it("falls back to the operators' channel, and stays silent when nothing is set", () => {
    expect(contactTelegramConfig(OPERATORS)).toMatchObject({ channelId: '@pintell_ops' });
    const none = contactTelegramConfig({ TELEGRAM_API_URL: OPERATORS.TELEGRAM_API_URL });
    expect(new TelegramNotifier(none).configured).toBe(false);
  });

  it('refuses half of the contact pair', () => {
    expect(() =>
      contactTelegramConfig({ ...OPERATORS, CONTACT_TELEGRAM_CHAT_ID: '100200300' }),
    ).toThrow(/CONTACT_TELEGRAM_BOT_TOKEN/);
  });
});

describe('contact request', () => {
  it('sends the form as plain text to the contact chat', async () => {
    const sent: string[] = [];
    const telegram = new TelegramNotifier({
      ...contactTelegramConfig({ ...OPERATORS, ...CONTACT }),
      fetch: (_url, init) => {
        sent.push(typeof init.body === 'string' ? init.body : '');
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      },
    });
    const handler = new ContactRequestHandler(telegram);
    await expect(handler.handle(request, testContext({ queue: 'notify' }))).resolves.toEqual({
      sent: true,
    });
    const body = sentSchema.parse(JSON.parse(sent[0] ?? 'null'));
    expect(body.chat_id).toBe('100200300');
    expect(body.parse_mode).toBeUndefined();
    expect(body.text).toContain('Name: Jane <i>Doe</i>');
    expect(body.text).toContain('E-mail: jane@pearl.test');
    expect(body.text).toContain('We bid on ADB roads & bridges.');
  });

  it('fails, so the job is retried, when no bot is configured or Telegram refuses', async () => {
    const silent = new ContactRequestHandler(new TelegramNotifier({}));
    await expect(silent.handle(request, testContext())).rejects.toThrow(
      /CONTACT_TELEGRAM_BOT_TOKEN/,
    );
    const refusing = new ContactRequestHandler(
      new TelegramNotifier({
        ...contactTelegramConfig({ ...OPERATORS, ...CONTACT }),
        fetch: () =>
          Promise.resolve(
            new Response('{"ok":false,"description":"Forbidden: bot was blocked by the user"}', {
              status: 403,
            }),
          ),
      }),
    );
    await expect(refusing.handle(request, testContext())).rejects.toThrow(/bot was blocked/);
  });
});
