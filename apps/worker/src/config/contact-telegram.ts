import type { TelegramConfig } from '@pintell/server-kit';

export interface ContactTelegramEnv {
  readonly CONTACT_TELEGRAM_BOT_TOKEN?: string | undefined;
  readonly CONTACT_TELEGRAM_CHAT_ID?: string | undefined;
  readonly TELEGRAM_BOT_TOKEN?: string | undefined;
  readonly TELEGRAM_CHANNEL_ID?: string | undefined;
  readonly TELEGRAM_API_URL: string;
}

/**
 * Where messages from the public contact form go: their own bot and chat when
 * both are set, otherwise the operators' channel, so a deployment that already
 * has Telegram loses nothing by not naming a second chat. Half of the contact
 * pair is a mistake and fails the boot, like half of the operators' pair.
 */
export function contactTelegramConfig(env: ContactTelegramEnv): TelegramConfig {
  const botToken = env.CONTACT_TELEGRAM_BOT_TOKEN;
  const channelId = env.CONTACT_TELEGRAM_CHAT_ID;
  if ((botToken === undefined) !== (channelId === undefined)) {
    throw new RangeError(
      'The contact form needs both CONTACT_TELEGRAM_BOT_TOKEN and CONTACT_TELEGRAM_CHAT_ID, or neither.',
    );
  }
  return botToken === undefined
    ? {
        botToken: env.TELEGRAM_BOT_TOKEN,
        channelId: env.TELEGRAM_CHANNEL_ID,
        apiUrl: env.TELEGRAM_API_URL,
      }
    : { botToken, channelId, apiUrl: env.TELEGRAM_API_URL };
}
