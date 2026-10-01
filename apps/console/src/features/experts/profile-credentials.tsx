'use client';

import type { ConsoleExpert } from '@pintell/contracts';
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
import type { ReactNode } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { useFormat } from '@/lib/format/use-format';

import { usePeriod } from './profile-career';

/** A flush section holding a table, or the "none recorded" line when it has no rows. */
function TableSection({
  title,
  empty,
  headers,
  children,
}: {
  title: string;
  empty: boolean;
  headers: readonly string[];
  children: ReactNode;
}) {
  const t = useTranslations('consoleExperts.profile');
  return (
    <SectionCard title={title} flush>
      {empty ? (
        <p className="text-muted-foreground p-4 text-sm">{t('none')}</p>
      ) : (
        <Table>
          <TableCaption className="sr-only">{title}</TableCaption>
          <TableHeader>
            <TableRow>
              {headers.map((header) => (
                <TableHead key={header}>{header}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>{children}</TableBody>
        </Table>
      )}
    </SectionCard>
  );
}

export function LanguagesSection({ languages }: { languages: ConsoleExpert['languages'] }) {
  const t = useTranslations('consoleExperts.profile');
  const tEnums = useTranslations('enums');
  const tValue = useTranslations('consoleLayout.value');
  return (
    <TableSection
      title={t('languages')}
      empty={languages.length === 0}
      headers={[t('language'), t('level'), t('proficiency')]}
    >
      {languages.map((row) => (
        <TableRow key={row.language.id}>
          <TableCell className="font-semibold">{row.language.name}</TableCell>
          <TableCell>
            {row.level === null ? tValue('empty') : tEnums(`cefrLevel.${row.level}`)}
          </TableCell>
          <TableCell>
            {row.proficiency === null
              ? tValue('empty')
              : tEnums(`languageProficiency.${row.proficiency}`)}
          </TableCell>
        </TableRow>
      ))}
    </TableSection>
  );
}

export function MembershipsSection({
  memberships,
}: {
  memberships: ConsoleExpert['organizations'];
}) {
  const t = useTranslations('consoleExperts.profile');
  const tValue = useTranslations('consoleLayout.value');
  const period = usePeriod();
  return (
    <TableSection
      title={t('memberships')}
      empty={memberships.length === 0}
      headers={[t('organization'), t('dates')]}
    >
      {memberships.map((row, index) => (
        // The same organization may appear twice with different periods.
        <TableRow key={`${row.organization.id}-${String(index)}`}>
          <TableCell className="font-semibold">{row.organization.name}</TableCell>
          <TableCell className="whitespace-nowrap">
            {period(row.startDate, row.endDate) ?? tValue('empty')}
          </TableCell>
        </TableRow>
      ))}
    </TableSection>
  );
}

export function CertificatesSection({
  certificates,
}: {
  certificates: ConsoleExpert['certificates'];
}) {
  const t = useTranslations('consoleExperts.profile');
  const tValue = useTranslations('consoleLayout.value');
  const format = useFormat();
  return (
    <TableSection
      title={t('certificates')}
      empty={certificates.length === 0}
      headers={[t('certificate'), t('issuer'), t('issuedOn'), t('credentialId'), t('purpose')]}
    >
      {certificates.map((row, index) => (
        <TableRow key={`${row.certificate.id}-${String(index)}`}>
          <TableCell className="font-semibold">{row.certificate.name}</TableCell>
          <TableCell>{row.issuer?.name ?? tValue('empty')}</TableCell>
          <TableCell className="whitespace-nowrap">
            {row.issuedOn === null ? tValue('empty') : format.calendarDate(row.issuedOn)}
          </TableCell>
          <TableCell className="font-mono text-xs break-all">
            {row.credentialId ?? tValue('empty')}
          </TableCell>
          <TableCell className="min-w-40 whitespace-normal">
            {row.purpose ?? tValue('empty')}
          </TableCell>
        </TableRow>
      ))}
    </TableSection>
  );
}
