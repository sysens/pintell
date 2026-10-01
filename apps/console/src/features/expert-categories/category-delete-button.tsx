'use client';

import type { ExpertCategory } from '@pintell/contracts';
import { Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';

import { useRemoveCategory } from './use-category-mutations';

/**
 * Delete, confirmed first. The dialog says in advance what the API will do with a
 * category experts still carry (deactivate it); the toast reports what it did.
 */
export function DeleteCategoryButton({ category }: { category: ExpertCategory }) {
  const t = useTranslations('consoleExperts.categories');
  const remove = useRemoveCategory();
  return (
    <ConfirmActionButton
      mutation={remove}
      variables={{ id: category.id, name: category.name }}
      variant="ghost"
      className="text-destructive px-2"
      icon={<Trash2Icon aria-hidden="true" />}
      label={t('delete')}
      title={t('deleteTitle', { name: category.name })}
      description={
        category.expertCount > 0
          ? t('deleteInUse', { count: category.expertCount })
          : t('deleteBody')
      }
      destructive
    />
  );
}
