import type { TeamLeadRow } from '@pintell/contracts';
import {
  Badge,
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

import { RecordAvatar } from './record-avatar';

/**
 * The World Bank team-lead roster: who they are and how much open work their
 * projects carry. On a phone the title moves under the name and the duty
 * station drops out, so the two counts keep their columns.
 */
export function TeamLeadsTable({ leads }: { leads: readonly TeamLeadRow[] }) {
  const t = useTranslations('webCompanies.leads');
  const locale = useLocale();
  return (
    <div className="bg-card overflow-hidden rounded-lg border">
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
                <TableCell className="py-3 pl-4 whitespace-normal">
                  <span className="flex min-w-0 items-center gap-3">
                    <RecordAvatar
                      name={lead.name}
                      shape="person"
                      size="md"
                      className="max-sm:hidden"
                    />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <Link
                        href={routes.teamLead(lead.slug)}
                        className="text-foreground focus-visible:ring-ring rounded-sm font-semibold underline-offset-2 outline-none hover:underline focus-visible:ring-2"
                      >
                        {lead.name}
                      </Link>
                      {role === '' ? null : (
                        <span className="text-muted-foreground line-clamp-2 text-xs md:hidden">
                          {role}
                        </span>
                      )}
                      {lead.checkedAt === null ? (
                        <Badge variant="outline" size="sm" className="text-muted-foreground mt-0.5">
                          {t('notChecked')}
                        </Badge>
                      ) : null}
                    </span>
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground hidden max-w-80 whitespace-normal md:table-cell">
                  {role === '' ? '—' : role}
                </TableCell>
                <TableCell className="text-muted-foreground hidden lg:table-cell">
                  {lead.countryOffice ?? '—'}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(lead.projects, locale)}
                </TableCell>
                <TableCell className="pr-4 text-right">
                  {lead.openNotices > 0 ? (
                    <Badge variant="success-light" className="tabular-nums">
                      {formatNumber(lead.openNotices, locale)}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground tabular-nums">
                      {formatNumber(0, locale)}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
