'use client';

import type { ConsoleOrganizationDetail } from '@pintell/contracts';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import type { Formatters } from '@/lib/format/use-format';

/** Model tokens and questions per month, newest first (at most twelve months). */
export function UsageTable({
  usage,
  format,
}: {
  usage: ConsoleOrganizationDetail['usage'];
  format: Formatters;
}) {
  const t = useTranslations('consoleOrganizations.usage');
  return (
    <SectionCard title={t('title')} description={t('description')} flush>
      {usage.length === 0 ? (
        <p className="text-muted-foreground p-4 text-sm">{t('empty')}</p>
      ) : (
        <Table>
          <TableCaption className="sr-only">{t('caption')}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{t('period')}</TableHead>
              <TableHead className="text-right">{t('input')}</TableHead>
              <TableHead className="text-right">{t('output')}</TableHead>
              <TableHead className="text-right">{t('total')}</TableHead>
              <TableHead className="text-right">{t('requests')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {usage.map((row) => (
              <TableRow key={row.period}>
                <TableCell className="font-semibold whitespace-nowrap">
                  {format.period(row.period)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {format.number(row.inputTokens)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {format.number(row.outputTokens)}
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  {format.number(row.totalTokens)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {format.number(row.requests)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SectionCard>
  );
}

/** Members of the organization as Clerk reports them. */
export function MembersTable({
  members,
  format,
}: {
  members: ConsoleOrganizationDetail['members'];
  format: Formatters;
}) {
  const t = useTranslations('consoleOrganizations.members');
  const tRole = useTranslations('enums.organizationRole');
  return (
    <SectionCard title={t('title')} flush>
      {members.length === 0 ? (
        <p className="text-muted-foreground p-4 text-sm">{t('empty')}</p>
      ) : (
        <Table>
          <TableCaption className="sr-only">{t('caption')}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{t('name')}</TableHead>
              <TableHead>{t('role')}</TableHead>
              <TableHead>{t('joined')}</TableHead>
              <TableHead>{t('lastSeen')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((member) => (
              <TableRow key={member.userId}>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-semibold">{member.fullName ?? t('unnamed')}</span>
                    {member.email === null ? null : (
                      <span className="text-muted-foreground text-xs break-all">
                        {member.email}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell>{tRole(member.role)}</TableCell>
                <TableCell className="whitespace-nowrap">
                  <time dateTime={member.joinedAt}>{format.date(member.joinedAt)}</time>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {member.lastSeenAt === null ? (
                    <span className="text-muted-foreground">{t('neverSeen')}</span>
                  ) : (
                    <time dateTime={member.lastSeenAt}>{format.dateTime(member.lastSeenAt)}</time>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SectionCard>
  );
}
