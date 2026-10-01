import { Badge, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@pintell/ui';
import { CheckIcon, UsersIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { formatQuantity } from '@/lib/format/numbers';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import { totalPersonMonths, type ExpertRow } from '@/lib/tenders/opportunity-rows';

import { CollapsibleText } from './collapsible-text';
import { OpportunityBlock } from './opportunity-block';
import { ProvenanceBadge } from './provenance-badge';

function useExpertText() {
  const locale = useLocale();
  const t = useTranslations('webTenders.experts');
  const enums = useTranslations('enums');
  return {
    input: (row: ExpertRow) =>
      row.personMonths === null
        ? row.inputs
        : t('personMonths', { count: formatQuantity(row.personMonths, locale) }),
    details: (row: ExpertRow) =>
      [
        row.expertOrigin === null ? null : enums(`expertOrigin.${row.expertOrigin}`),
        row.placeOfAssignment === null ? null : t('basedIn', { place: row.placeOfAssignment }),
      ]
        .filter((part) => part !== null)
        .join(' · '),
    assessment: (row: ExpertRow) =>
      row.assessment === null ? null : enums(`positionAssessment.${row.assessment}`),
  };
}

function PositionTitle({
  row,
  mixed,
  leaderBadge,
}: {
  row: ExpertRow;
  mixed: boolean;
  /** The table marks the team leader in its own column; cards need the badge. */
  leaderBadge: boolean;
}) {
  const t = useTranslations('webTenders.experts');
  const text = useExpertText();
  const details = text.details(row);
  return (
    <span className="flex flex-col gap-0.5">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-heading font-semibold">{row.title}</span>
        {leaderBadge && row.isTeamLeader ? (
          <Badge variant="invert-light" radius="full">
            {t('teamLeader')}
          </Badge>
        ) : null}
        {mixed ? <ProvenanceBadge origin={row.origin} /> : null}
      </span>
      {details === '' ? null : <span className="text-muted-foreground text-xs">{details}</span>}
    </span>
  );
}

function Qualifications({ text }: { text: string }) {
  const more = useTranslations('common.action');
  return (
    <CollapsibleText
      text={text}
      labels={{ expand: more('showMore'), collapse: more('showLess') }}
      className="[&>div]:text-xs"
    />
  );
}

/**
 * The key expert positions the bank asks for: how many, for how long, who
 * leads, the minimum each must meet and whether the CV is scored or only
 * checked. A table from tablets up, cards on phones.
 */
export function KeyExpertsBlock({ rows, viewer }: { rows: ExpertRow[]; viewer: DetailViewer }) {
  const locale = useLocale();
  const t = useTranslations('webTenders.experts');
  const sections = useTranslations('webTenders.sections');
  const text = useExpertText();
  const origins = [...new Set(rows.map((row) => row.origin))];
  const [origin] = origins;
  const mixed = origins.length > 1;
  const months = totalPersonMonths(rows);
  const positions = rows.reduce((sum, row) => sum + row.count, 0);
  const show = {
    input: rows.some((row) => text.input(row) !== null),
    qualifications: rows.some((row) => row.minimumQualifications !== null),
    assessment: rows.some((row) => row.assessment !== null),
  };
  return (
    <OpportunityBlock
      id="key-experts"
      viewer={viewer}
      title={sections('keyExperts')}
      icon={<UsersIcon aria-hidden="true" />}
      description={
        months === null
          ? t('summary', { positions })
          : t('summaryMonths', { positions, months: formatQuantity(months, locale) })
      }
      action={!mixed && origin !== undefined ? <ProvenanceBadge origin={origin} /> : undefined}
    >
      <Table className="hidden md:table">
        <TableHeader>
          <TableRow>
            <TableHead>{t('position')}</TableHead>
            <TableHead className="text-right">{t('count')}</TableHead>
            {show.input ? <TableHead className="text-right">{t('input')}</TableHead> : null}
            <TableHead className="text-center">{t('teamLeader')}</TableHead>
            {show.qualifications ? <TableHead>{t('qualifications')}</TableHead> : null}
            {show.assessment ? <TableHead>{t('assessment')}</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.key}>
              <TableCell className="min-w-48 align-top whitespace-normal">
                <PositionTitle row={row} mixed={mixed} leaderBadge={false} />
              </TableCell>
              <TableCell className="text-right align-top tabular-nums">{row.count}</TableCell>
              {show.input ? (
                <TableCell className="text-right align-top whitespace-nowrap">
                  {text.input(row)}
                </TableCell>
              ) : null}
              <TableCell className="text-center align-top">
                {row.isTeamLeader ? (
                  <>
                    <CheckIcon aria-hidden="true" className="mx-auto size-4" />
                    <span className="sr-only">{t('teamLeader')}</span>
                  </>
                ) : null}
              </TableCell>
              {show.qualifications ? (
                <TableCell className="max-w-md align-top whitespace-normal">
                  {row.minimumQualifications === null ? null : (
                    <Qualifications text={row.minimumQualifications} />
                  )}
                </TableCell>
              ) : null}
              {show.assessment ? (
                <TableCell className="align-top">{text.assessment(row)}</TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ul className="flex flex-col gap-2.5 md:hidden">
        {rows.map((row) => {
          const facts = [
            t('countValue', { count: row.count }),
            text.input(row),
            text.assessment(row),
          ].filter((part) => part !== null);
          return (
            <li key={row.key} className="flex flex-col gap-2 rounded-lg border p-3.5 text-sm">
              <PositionTitle row={row} mixed={mixed} leaderBadge />
              <p className="text-xs font-medium">{facts.join(' · ')}</p>
              {row.minimumQualifications === null ? null : (
                <Qualifications text={row.minimumQualifications} />
              )}
            </li>
          );
        })}
      </ul>
    </OpportunityBlock>
  );
}
