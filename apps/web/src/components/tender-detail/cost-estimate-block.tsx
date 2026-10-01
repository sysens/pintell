import type { BudgetType } from '@pintell/contracts';
import {
  Badge,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { CalculatorIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment } from 'react';

import { formatMoney, formatNumber } from '@/lib/format/numbers';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import type { CostView } from '@/lib/tenders/opportunity-rows';

import { OpportunityBlock } from './opportunity-block';

/**
 * The bank's own cost estimate: what bidders compete on, what the bank fixes
 * (provisional sums, contingency), each with its subtotal, and the total in
 * the currency the bank states. Rows keep their description under the label,
 * so the table reads the same on a phone.
 */
export function CostEstimateBlock({
  view,
  budgetType,
  viewer,
}: {
  view: CostView;
  budgetType: BudgetType | null;
  viewer: DetailViewer;
}) {
  const locale = useLocale();
  const t = useTranslations('webTenders.cost');
  const sections = useTranslations('webTenders.sections');
  const enums = useTranslations('enums');
  const amount = (value: number) => formatNumber(value, locale);
  const split = view.sections.length > 1;
  return (
    <OpportunityBlock
      id="cost-estimate"
      viewer={viewer}
      title={sections('costEstimate')}
      icon={<CalculatorIcon aria-hidden="true" />}
      action={
        budgetType === null ? undefined : (
          <Badge variant="outline" radius="full">
            {enums(`budgetType.${budgetType}`)}
          </Badge>
        )
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('item')}</TableHead>
            <TableHead className="text-right">{t('amount', { currency: view.currency })}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {view.sections.map((section) => (
            <Fragment key={section.kind}>
              {section.kind === 'all' ? null : (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={2}
                    className="text-muted-foreground pt-4 text-[0.6875rem] font-semibold tracking-[0.04em] whitespace-normal uppercase"
                  >
                    {t(section.kind)}
                  </TableCell>
                </TableRow>
              )}
              {section.items.map((item) => (
                <TableRow key={`${section.kind}-${item.label}`}>
                  <TableCell className="align-top whitespace-normal">
                    <span className="text-heading block font-medium">{item.label}</span>
                    {item.description === null ? null : (
                      <span className="text-muted-foreground block text-xs leading-relaxed">
                        {item.description}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right align-top tabular-nums">
                    {amount(item.amount)}
                  </TableCell>
                </TableRow>
              ))}
              {split && section.subtotal !== null ? (
                <TableRow className="bg-subtle/60">
                  <TableCell className="font-semibold">{t('subtotal')}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {amount(section.subtotal)}
                  </TableCell>
                </TableRow>
              ) : null}
            </Fragment>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow data-row="total">
            <TableCell>{t('total')}</TableCell>
            <TableCell className="text-right tabular-nums">
              {formatMoney({ amount: view.total, currency: view.currency }, locale)}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </OpportunityBlock>
  );
}
