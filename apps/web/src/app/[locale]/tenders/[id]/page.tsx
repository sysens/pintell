import { permanentRedirect } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { routes } from '@/lib/routes';
import { loadTender } from '@/lib/tenders/load-tender';

/** `/tenders/<id>` without a slug: send readers and crawlers to the canonical address. */
export default async function TenderByIdPage({ params }: PageProps<'/[locale]/tenders/[id]'>) {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const { tender } = await loadTender(id);
  return permanentRedirect({ href: routes.tender(tender.id, tender.title), locale });
}
