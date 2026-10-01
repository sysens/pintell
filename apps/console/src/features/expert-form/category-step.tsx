'use client';

import type { ExpertCategory } from '@pintell/contracts';
import { Alert, AlertDescription, Button, EmptyState } from '@pintell/ui';
import { FolderTreeIcon, TriangleAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, type KeyboardEvent } from 'react';

import { SectionCard } from '@/components/data/section-card';

const FORWARD = new Set(['ArrowDown', 'ArrowRight']);
const BACKWARD = new Set(['ArrowUp', 'ArrowLeft']);

/** Arrow keys, Home and End move between the category buttons (Tab works as usual). */
function moveFocus(event: KeyboardEvent<HTMLUListElement>) {
  const { key } = event;
  if (!FORWARD.has(key) && !BACKWARD.has(key) && key !== 'Home' && key !== 'End') {
    return;
  }
  const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
  const index = buttons.findIndex((button) => button === document.activeElement);
  if (index < 0) {
    return;
  }
  event.preventDefault();
  const last = buttons.length - 1;
  const next =
    key === 'Home'
      ? 0
      : key === 'End'
        ? last
        : (index + (FORWARD.has(key) ? 1 : -1) + buttons.length) % buttons.length;
  buttons[next]?.focus();
}

/**
 * Step one of adding an expert (legacy D71): the category the person is added for. Only
 * active categories are offered, in their configured order.
 */
export function CategoryStep({
  categories,
  unavailable,
  onPick,
}: {
  /** Active categories, already ordered. */
  categories: readonly ExpertCategory[];
  /** The link named a category that is not active (or does not exist). */
  unavailable: boolean;
  onPick: (categoryId: string) => void;
}) {
  const t = useTranslations('consoleExpertForm.categoryStep');
  const listLabelId = useId();
  const manage = (
    <Button asChild variant="outline" size="sm">
      <Link href="/experts/categories">
        <FolderTreeIcon aria-hidden="true" />
        {t('manage')}
      </Link>
    </Button>
  );

  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      actions={categories.length === 0 ? null : manage}
      contentClassName="flex flex-col gap-3"
    >
      {unavailable ? (
        <Alert variant="warning">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>{t('unavailable')}</AlertDescription>
        </Alert>
      ) : null}
      {categories.length === 0 ? (
        <EmptyState title={t('empty')} description={t('emptyHint')} action={manage} />
      ) : (
        <>
          <h3 id={listLabelId} className="text-muted-foreground text-xs font-semibold uppercase">
            {t('listLabel')}
          </h3>
          <ul
            aria-labelledby={listLabelId}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
            onKeyDown={moveFocus}
          >
            {categories.map((category) => (
              <li key={category.id}>
                <button
                  type="button"
                  className="hover:border-ring hover:bg-accent focus-visible:border-ring focus-visible:ring-ring/40 flex w-full flex-col items-start gap-0.5 rounded-md border px-3 py-2 text-left transition-colors outline-none focus-visible:ring-2"
                  onClick={() => {
                    onPick(category.id);
                  }}
                >
                  <span className="text-sm font-semibold">{category.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {t('experts', { count: category.expertCount })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </SectionCard>
  );
}
