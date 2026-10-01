'use client';

import { type AccountType, accountTypeOf, type OrganizationKind } from '@pintell/contracts';
import { Badge } from '@pintell/ui';
import { Building2Icon, UserRoundIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Company or expert, as derived from the organization's kind: a neutral
 * outline badge whose word states the type; the icon only repeats it.
 */
export function AccountTypeBadge({ kind }: { kind: OrganizationKind | null }) {
  const t = useTranslations('enums.accountType');
  const type: AccountType = accountTypeOf(kind);
  const Icon = type === 'expert' ? UserRoundIcon : Building2Icon;
  return (
    <Badge variant="outline" className="text-foreground gap-1.5" data-account-type={type}>
      <Icon aria-hidden="true" className="size-3" />
      {t(type)}
    </Badge>
  );
}
