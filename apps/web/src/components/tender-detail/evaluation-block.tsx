import {
  cn,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { ScaleIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { formatQuantity } from '@/lib/format/numbers';
import {
  evaluationGroups,
  type EvaluationRow,
  type EvaluationView,
} from '@/lib/tenders/evaluation-view';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';

import { OpportunityBlock } from './opportunity-block';
import { PersonnelWeights } from './personnel-weights';
import { ProvenanceBadge } from './provenance-badge';

/** The optional columns, shown only when at least one line states them. */
interface Columns {
  points: boolean;
  weight: boolean;
  minimum: boolean;
  evidence: boolean;
}

function columnsOf(view: EvaluationView): Columns {
  const any = (pick: (row: EvaluationRow) => number | string | null) =>
    view.rows.some((row) => pick(row) !== null);
  return {
    points: any((row) => row.maxPoints) || view.total.points !== null,
    weight: any((row) => row.weightPercent),
    minimum: any((row) => row.passThreshold),
    evidence: any((row) => row.evidenceRequired),
  };
}

/** Indentation of a nested line; nesting deeper than three levels shares the last step. */
const INDENTS = ['', 'ps-4', 'ps-8', 'ps-12'] as const;
function indent(depth: number): string {
  return INDENTS[Math.min(depth, INDENTS.length - 1)] ?? '';
}

function useMeasures() {
  const locale = useLocale();
  const t = useTranslations('webTenders.evaluation');
  return {
    points: (value: number | null) =>
      value === null ? null : t('pointsValue', { points: formatQuantity(value, locale) }),
    weight: (value: number | null) =>
      value === null ? null : t('weightValue', { weight: formatQuantity(value, locale) }),
  };
}

function CriterionLabel({ row, mixed }: { row: EvaluationRow; mixed: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className={cn(row.depth === 0 && 'text-heading font-semibold')}>{row.label}</span>
      {mixed ? <ProvenanceBadge origin={row.origin} /> : null}
    </span>
  );
}

function EvaluationTable({ view, columns }: { view: EvaluationView; columns: Columns }) {
  const t = useTranslations('webTenders.evaluation');
  const parts = useTranslations('enums.evaluationPart');
  const measure = useMeasures();
  const mixed = view.origins.length > 1;
  const number = 'text-right tabular-nums whitespace-nowrap';
  return (
    <Table className="hidden md:table">
      <TableHeader>
        <TableRow>
          <TableHead>{t('part')}</TableHead>
          <TableHead>{t('criterion')}</TableHead>
          {columns.points ? <TableHead className={number}>{t('points')}</TableHead> : null}
          {columns.weight ? <TableHead className={number}>{t('weight')}</TableHead> : null}
          {columns.minimum ? <TableHead className={number}>{t('minimum')}</TableHead> : null}
          {columns.evidence ? <TableHead>{t('evidence')}</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {view.rows.map((row) => (
          <TableRow key={row.key} className={cn(row.depth > 0 && 'text-muted-foreground')}>
            <TableCell className="align-top text-xs">
              {row.depth === 0 && row.part !== null ? parts(row.part) : null}
            </TableCell>
            <TableCell className="align-top whitespace-normal">
              <span className={cn('block', indent(row.depth))}>
                <CriterionLabel row={row} mixed={mixed} />
              </span>
            </TableCell>
            {columns.points ? (
              <TableCell className={cn(number, 'align-top')}>
                {measure.points(row.maxPoints)}
              </TableCell>
            ) : null}
            {columns.weight ? (
              <TableCell className={cn(number, 'align-top')}>
                {measure.weight(row.weightPercent)}
              </TableCell>
            ) : null}
            {columns.minimum ? (
              <TableCell className={cn(number, 'align-top')}>
                {measure.points(row.passThreshold)}
              </TableCell>
            ) : null}
            {columns.evidence ? (
              <TableCell className="align-top text-xs whitespace-normal">
                {row.evidenceRequired}
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow data-row="total">
          <TableCell colSpan={2}>{t('total')}</TableCell>
          {columns.points ? (
            <TableCell className={number}>{measure.points(view.total.points)}</TableCell>
          ) : null}
          {columns.weight ? (
            <TableCell className={number}>{measure.weight(view.total.weightPercent)}</TableCell>
          ) : null}
          {columns.minimum ? <TableCell /> : null}
          {columns.evidence ? <TableCell /> : null}
        </TableRow>
      </TableFooter>
    </Table>
  );
}

/** Phones: one card per top-level line, the lines beneath it listed inside. */
function EvaluationCards({ view }: { view: EvaluationView }) {
  const t = useTranslations('webTenders.evaluation');
  const parts = useTranslations('enums.evaluationPart');
  const measure = useMeasures();
  const mixed = view.origins.length > 1;
  const figures = (row: EvaluationRow) =>
    [measure.points(row.maxPoints), measure.weight(row.weightPercent)]
      .filter((value) => value !== null)
      .join(' · ');
  return (
    <div className="flex flex-col gap-2.5 md:hidden">
      <ol className="flex flex-col gap-2.5">
        {evaluationGroups(view.rows).map(({ row, children }) => (
          <li key={row.key} className="flex flex-col gap-2 rounded-lg border p-3.5 text-sm">
            {row.part === null ? null : (
              <p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-[0.04em] uppercase">
                {parts(row.part)}
              </p>
            )}
            <div className="flex items-start justify-between gap-3">
              <CriterionLabel row={row} mixed={mixed} />
              <span className="text-heading shrink-0 font-semibold tabular-nums">
                {figures(row)}
              </span>
            </div>
            {row.passThreshold === null ? null : (
              <p className="text-xs">
                {t('minimum')}: {measure.points(row.passThreshold)}
              </p>
            )}
            {row.evidenceRequired === null ? null : (
              <p className="text-muted-foreground text-xs">
                {t('evidence')}: {row.evidenceRequired}
              </p>
            )}
            {children.length === 0 ? null : (
              <ul className="flex flex-col gap-1.5 border-t border-dashed pt-2">
                {children.map((child) => (
                  <li
                    key={child.key}
                    className={cn(
                      'text-muted-foreground flex items-start justify-between gap-3',
                      indent(child.depth - 1),
                    )}
                  >
                    <CriterionLabel row={child} mixed={mixed} />
                    <span className="shrink-0 tabular-nums">{figures(child)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <p
        data-row="total"
        className="bg-subtle text-heading flex justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-semibold"
      >
        <span>{t('total')}</span>
        <span className="tabular-nums">
          {[measure.points(view.total.points), measure.weight(view.total.weightPercent)]
            .filter((value) => value !== null)
            .join(' · ')}
        </span>
      </p>
    </div>
  );
}

/**
 * How proposals are scored: every line with its part, points, weight, own
 * minimum and the evidence it asks for, the total, the pass mark, and how
 * each expert's CV is weighted. A table from tablets up, cards on phones.
 */
export function EvaluationBlock({ view, viewer }: { view: EvaluationView; viewer: DetailViewer }) {
  const locale = useLocale();
  const t = useTranslations('webTenders.evaluation');
  const sections = useTranslations('webTenders.sections');
  const [origin] = view.origins;
  const threshold = view.passThreshold;
  const total = view.total.points;
  return (
    <OpportunityBlock
      id="evaluation"
      viewer={viewer}
      title={sections('evaluation')}
      icon={<ScaleIcon aria-hidden="true" />}
      action={
        view.origins.length === 1 && origin !== undefined ? (
          <ProvenanceBadge origin={origin} />
        ) : undefined
      }
      panelClassName="flex flex-col gap-5"
    >
      {view.rows.length === 0 ? null : (
        <>
          <EvaluationTable view={view} columns={columnsOf(view)} />
          <EvaluationCards view={view} />
        </>
      )}
      {threshold === null ? null : (
        <p className="border-border-strong bg-subtle rounded-md border px-3 py-2 text-sm font-medium">
          {total === null
            ? t('passThreshold', { points: formatQuantity(threshold, locale) })
            : t('passThresholdOf', {
                points: formatQuantity(threshold, locale),
                total: formatQuantity(total, locale),
              })}
        </p>
      )}
      {view.personnelWeights === null ? null : <PersonnelWeights table={view.personnelWeights} />}
    </OpportunityBlock>
  );
}
