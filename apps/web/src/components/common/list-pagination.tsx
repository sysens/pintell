import { Pagination } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { formatNumber } from '@/lib/format/numbers';

/**
 * Numbered page links (crawlable, no JavaScript needed). `href` returns the
 * locale-free address of a page; the locale prefix is added by `Link`.
 */
export function ListPagination({
  page,
  totalPages,
  href,
}: {
  page: number;
  totalPages: number;
  href: (page: number) => string;
}) {
  const t = useTranslations('common.pagination');
  const locale = useLocale();
  return (
    <Pagination
      page={page}
      totalPages={totalPages}
      labels={{
        navigation: t('label'),
        previous: t('previous'),
        next: t('next'),
        page: (target) => t('page', { page: target }),
      }}
      formatNumber={(value) => formatNumber(value, locale)}
      getHref={href}
      renderLink={({ href: target, className, rel, children, ...rest }) => (
        <Link href={target} className={className} rel={rel} aria-label={rest['aria-label']}>
          {children}
        </Link>
      )}
      className="pt-2"
    />
  );
}
