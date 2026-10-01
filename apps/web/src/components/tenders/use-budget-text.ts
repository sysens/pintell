import type { TenderBudget } from '@pintell/contracts';
import { useLocale, useTranslations } from 'next-intl';

import { formatMoney } from '@/lib/format/numbers';

/** A tender's own budget as one phrase: the amount, and whether it is an estimate or a ceiling. */
export function useBudgetText(): (budget: TenderBudget) => string {
  const locale = useLocale();
  const t = useTranslations('webTenders.facts');
  return (budget) => {
    const amount = formatMoney(budget, locale);
    if (budget.type === null) {
      return amount;
    }
    return t(budget.type === 'maximum' ? 'budgetMaximum' : 'budgetEstimated', { amount });
  };
}
