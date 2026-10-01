import { UsersRoundIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

/** From the market lists to the World Bank staff behind the projects. */
export async function TeamLeadsLink() {
  const t = await getTranslations('webCompanies.leads');
  return (
    <Link
      href={routes.teamLeads}
      className="text-foreground focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-sm text-sm font-semibold underline-offset-2 outline-none hover:underline focus-visible:ring-2"
    >
      <UsersRoundIcon aria-hidden="true" className="size-4" />
      {t('link')}
    </Link>
  );
}
