import { Badge, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@pintell/ui';
import { CheckIcon, UsersIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { formatQuantity } from '@/lib/format/numbers';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import {
  totalPersonMonths,
  totalPositionPoints,
  type ExpertRow,
} from '@/lib/tenders/opportunity-rows';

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
        row.staffGroup,
        row.isKeyExpert === false ? t('nonKey') : null,
        row.expertOrigin === null ? null : enums(`expertOrigin.${row.expertOrigin}`),
        row.placeOfAssignment === null ? null : t('basedIn', { place: row.placeOfAssignment }),
      ]
        .filter((part) => part !== null)
        .join(' · '),
    assessment: (row: ExpertRow) =>
      row.assessment === null ? null : enums(`positionAssessment.${row.assessment}`),
    points: (row: ExpertRow) =>
      row.maxPoints === null ? null : formatQuantity(row.maxPoints, locale),
    /** The years and similar assignments the position asks, one phrase each. */
    experience: (row: ExpertRow) =>
      [
        row.generalExperienceYears === null
          ? null
          : t('generalYears', { count: row.generalExperienceYears }),
        row.specificExperienceYears === null
          ? null
          : t('specificYears', { count: row.specificExperienceYears }),
        row.similarAssignments === null
          ? null
          : [
              t('similarAssignments', { count: row.similarAssignments }),
              row.similarAssignmentYears === null
                ? null
                : t('similarEach', { years: row.similarAssignmentYears }),
            ]
              .filter((part) => part !== null)
              .join(', '),
      ].filter((part) => part !== null),
    /** The requirement in parts, for a position whose document gives no single statement. */
    parts: (row: ExpertRow) =>
      [
        { label: t('education'), text: row.education },
        { label: t('specificExperience'), text: row.specificExperience },
        { label: t('languages'), text: row.languageRequirements },
      ].flatMap((part) => (part.text === null ? [] : [{ label: part.label, text: part.text }])),
  };
}

/** The code beside the title, unless the title as the document writes it already starts with it. */
function codeOf(row: ExpertRow): string | null {
  return row.code === null || row.title.toLowerCase().startsWith(row.code.toLowerCase())
    ? null
    : row.code;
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
  const code = codeOf(row);
  return (
    <span className="flex flex-col gap-0.5">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {code === null ? null : (
          <span className="text-muted-foreground font-medium tabular-nums">{code}</span>
        )}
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

/**
 * What the position asks: the statement the document gives where it gives one,
 * otherwise the parts read from it (education, specific experience, languages).
 */
function Qualifications({ row }: { row: ExpertRow }) {
  const more = useTranslations('common.action');
  const text = useExpertText();
  if (row.minimumQualifications !== null) {
    return (
      <CollapsibleText
        text={row.minimumQualifications}
        labels={{ expand: more('showMore'), collapse: more('showLess') }}
        className="[&>div]:text-xs"
      />
    );
  }
  const parts = text.parts(row);
  return parts.length === 0 ? null : (
    <dl className="flex flex-col gap-1 text-xs">
      {parts.map((part) => (
        <div key={part.label}>
          <dt className="text-muted-foreground inline">{part.label}: </dt>
          <dd className="inline">{part.text}</dd>
        </div>
      ))}
    </dl>
  );
}

function Experience({ lines }: { lines: string[] }) {
  return lines.length === 0 ? null : (
    <ul className="flex flex-col gap-0.5 text-xs">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

/**
 * The key expert positions the bank asks for: how many, for how long, who
 * leads, the points each CV can earn, the experience and the minimum each
 * must meet, and whether the CV is scored or only checked. A column appears
 * only when some position states it. A table from tablets up, cards on phones.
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
  const points = totalPositionPoints(rows);
  const positions = rows.reduce((sum, row) => sum + row.count, 0);
  const show = {
    input: rows.some((row) => text.input(row) !== null),
    points: points !== null,
    experience: rows.some((row) => text.experience(row).length > 0),
    qualifications: rows.some(
      (row) => row.minimumQualifications !== null || text.parts(row).length > 0,
    ),
    assessment: rows.some((row) => row.assessment !== null),
  };
  const summary =
    months === null
      ? t('summary', { positions })
      : t('summaryMonths', { positions, months: formatQuantity(months, locale) });
  return (
    <OpportunityBlock
      id="key-experts"
      viewer={viewer}
      title={sections('keyExperts')}
      icon={<UsersIcon aria-hidden="true" />}
      description={
        points === null
          ? summary
          : `${summary} · ${t('pointsValue', { count: formatQuantity(points, locale) })}`
      }
      action={!mixed && origin !== undefined ? <ProvenanceBadge origin={origin} /> : undefined}
    >
      <Table className="hidden md:table">
        <TableHeader>
          <TableRow>
            <TableHead>{t('position')}</TableHead>
            <TableHead className="text-right">{t('count')}</TableHead>
            {show.input ? <TableHead className="text-right">{t('input')}</TableHead> : null}
            {show.points ? <TableHead className="text-right">{t('points')}</TableHead> : null}
            <TableHead className="text-center">{t('teamLeader')}</TableHead>
            {show.experience ? <TableHead>{t('experience')}</TableHead> : null}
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
              {show.points ? (
                <TableCell className="text-right align-top tabular-nums">
                  {text.points(row)}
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
              {show.experience ? (
                <TableCell className="min-w-40 align-top whitespace-normal">
                  <Experience lines={text.experience(row)} />
                </TableCell>
              ) : null}
              {show.qualifications ? (
                <TableCell className="max-w-md align-top whitespace-normal">
                  <Qualifications row={row} />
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
          const rowPoints = text.points(row);
          const facts = [
            t('countValue', { count: row.count }),
            text.input(row),
            rowPoints === null ? null : t('pointsValue', { count: rowPoints }),
            text.assessment(row),
          ].filter((part) => part !== null);
          return (
            <li key={row.key} className="flex flex-col gap-2 rounded-lg border p-3.5 text-sm">
              <PositionTitle row={row} mixed={mixed} leaderBadge />
              <p className="text-xs font-medium">{facts.join(' · ')}</p>
              <Experience lines={text.experience(row)} />
              <Qualifications row={row} />
            </li>
          );
        })}
      </ul>
    </OpportunityBlock>
  );
}
