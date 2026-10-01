import 'server-only';

import type { TenderDetail } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

import { loadTender } from './load-tender';
import type { TenderTool } from './tender-slug';

type ToolParams = Promise<{ locale: string; id: string }>;

const TOOL_KEYS = {
  compliance: 'compliance',
  'similar-awards': 'similarAwards',
  experts: 'experts',
  'tor-letter': 'torLetter',
  partners: 'partners',
} as const satisfies Record<TenderTool, string>;

/** Gate and data of a tender's member page: members only, then the tender itself (404 for unknown ids). */
export async function loadToolPage(
  params: ToolParams,
  tool: TenderTool,
): Promise<{ locale: Locale; tender: TenderDetail }> {
  const locale = await resolveLocale(params);
  const { id } = await params;
  await requireMember(routes.tenderTool(id, tool), locale);
  const { tender } = await loadTender(id);
  return { locale, tender };
}

/** "<tool> — <tender title>", never indexed: member pages are not documents for search engines. */
export async function toolMetadata(params: ToolParams, tool: TenderTool): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const t = await getTranslations({ locale, namespace: 'webTenders.tools' });
  const name = t(TOOL_KEYS[tool]);
  return pageMetadata({
    locale,
    path: routes.tenderTool(id, tool),
    title: name,
    description: t(`${TOOL_KEYS[tool]}Hint`),
    noIndex: true,
  });
}
