import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { CategoryReviewView } from '@/features/review/categories/category-review-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleReview.meta');
  return { title: t('categories') };
}

export default async function CategoryReviewPage() {
  await requireModule('review');
  return <CategoryReviewView />;
}
