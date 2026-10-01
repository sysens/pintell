import type { FactOrigin } from '@pintell/contracts';
import { Badge } from '@pintell/ui';
import { FileSpreadsheetIcon, SparklesIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Who stated a fact: the bank's own structured form, or AI reading the
 * documents. Shown where both can appear, so an extracted line is never
 * taken for the bank's word; the title says what each means.
 */
export function ProvenanceBadge({ origin }: { origin: FactOrigin }) {
  const t = useTranslations('webTenders.provenance');
  const Icon = origin === 'source_form' ? FileSpreadsheetIcon : SparklesIcon;
  return (
    <Badge
      variant="outline"
      radius="full"
      className="text-muted-foreground font-normal"
      title={t(`${origin}Hint`)}
    >
      <Icon aria-hidden="true" />
      {t(origin)}
    </Badge>
  );
}
