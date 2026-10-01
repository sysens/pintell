import { ACCOUNT_TYPES, type AccountType } from '@pintell/contracts';
import { ArrowRightIcon, Building2Icon, UserRoundIcon, type LucideIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

const ICONS: Readonly<Record<AccountType, LucideIcon>> = {
  company: Building2Icon,
  expert: UserRoundIcon,
};

/** `/onboarding?type=company`: the step that registers an account of that type. */
export function onboardingHref(type: AccountType): string {
  return `${routes.onboarding}?type=${type}`;
}

/**
 * "Who are you registering as?": a company (an organization colleagues share)
 * or an expert (one specialist). Each choice is a link, so it works before any
 * script loads; the whole card is the target, named by its title.
 */
export async function AccountTypeChoice() {
  const t = await getTranslations('webAuth.accountType');
  return (
    <section aria-labelledby="account-type-legend" className="flex w-full max-w-xl flex-col gap-4">
      <h2 id="account-type-legend" className="text-lg">
        {t('legend')}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {ACCOUNT_TYPES.map((type) => {
          const Icon = ICONS[type];
          return (
            <li key={type} className="flex">
              <Link
                href={onboardingHref(type)}
                aria-labelledby={`account-type-${type}-action`}
                aria-describedby={`account-type-${type}-body`}
                className="group bg-card hover:border-foreground focus-visible:ring-ring flex w-full flex-col gap-3 rounded-lg border p-5 transition-colors duration-150 outline-none focus-visible:ring-2"
              >
                <span
                  aria-hidden="true"
                  className="bg-muted flex size-10 items-center justify-center rounded-md border"
                >
                  <Icon className="size-5" />
                </span>
                <span className="text-heading text-base font-semibold">{t(`${type}Title`)}</span>
                <span
                  id={`account-type-${type}-body`}
                  className="text-muted-foreground flex-1 text-sm leading-relaxed"
                >
                  {t(`${type}Body`)}
                </span>
                <span
                  id={`account-type-${type}-action`}
                  className="text-foreground flex items-center gap-1.5 text-sm font-medium underline-offset-4 group-hover:underline"
                >
                  {t(`${type}Action`)}
                  <ArrowRightIcon aria-hidden="true" className="size-4" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
