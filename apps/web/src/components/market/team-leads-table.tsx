import type { TeamLeadRow } from '@pintell/contracts';
import {
  cn,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { formatNumber } from '@/lib/format/numbers';
import { routes } from '@/lib/routes';

/**
 * The World Bank team-lead roster as a compact ledger: who they are and how
 * much open work their projects carry, the two counts in the wide face on the
 * right. On a phone the title moves under the name and the duty station drops
 * out, so the two counts keep their columns.
 */
export function TeamLeadsTable({ leads }: { leads: readonly TeamLeadRow[] }) {
  const t = useTranslations('webCompanies.leads');
  const locale = useLocale();
  return (
    <div className="border-heading overflow-hidden border-t">
      <Table>
        <TableCaption className="sr-only">{t('caption')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">{t('name')}</TableHead>
            <TableHead className="hidden md:table-cell">{t('role')}</TableHead>
            <TableHead className="hidden lg:table-cell">{t('dutyStation')}</TableHead>
            <TableHead className="text-right">{t('projects')}</TableHead>
            <TableHead className="pr-4 text-right">{t('openNotices')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => {
            const role = [lead.title, lead.unit].filter((part) => part !== null).join(' · ');
            return (
              <TableRow key={lead.slug}>
                <TableCell className="py-2.5 pl-4 whitespace-normal">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <Link
                      href={routes.teamLead(lead.slug)}
                      className="text-heading focus-visible:ring-ring line-clamp-1 rounded-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-2"
                    >
                      {lead.name}
                    </Link>
                    {role === '' ? null : (
                      <span className="text-muted-foreground line-clamp-2 text-xs md:hidden">
                        {role}
                      </span>
                    )}
                    {lead.checkedAt === null ? (
                      <span className="label-mono text-muted-foreground inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="border-muted-foreground size-2 shrink-0 border border-dashed"
                        />
                        {t('notChecked')}
                      </span>
                    ) : null}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground hidden max-w-80 py-2.5 whitespace-normal md:table-cell">
                  <span className="line-clamp-2">{role === '' ? '—' : role}</span>
                </TableCell>
                <TableCell className="label-mono text-muted-foreground hidden py-2.5 lg:table-cell">
                  {lead.countryOffice ?? '—'}
                </TableCell>
                <TableCell className="py-2.5 text-right">
                  <span className="text-display text-heading text-base tabular-nums">
                    {formatNumber(lead.projects, locale)}
                  </span>
                </TableCell>
                <TableCell className="py-2.5 pr-4 text-right">
                  <span className="inline-flex items-center justify-end gap-2">
                    {lead.openNotices > 0 ? (
                      <span aria-hidden="true" className="bg-success size-2 shrink-0" />
                    ) : null}
                    <span
                      className={cn(
                        'text-display text-base tabular-nums',
                        lead.openNotices > 0 ? 'text-heading' : 'text-muted-foreground',
                      )}
                    >
                      {formatNumber(lead.openNotices, locale)}
                    </span>
                  </span>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
