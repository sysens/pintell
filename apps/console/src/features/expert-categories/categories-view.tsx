'use client';

import type { ExpertCategory } from '@pintell/contracts';
import { Button, DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { PlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';

import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';

import { moveButtonId, useCategoryColumns } from './category-columns';
import { CategoryDialog } from './category-dialog';
import { nextPosition, planMove, sortCategories, type MoveDirection } from './category-order';
import { useMoveCategory } from './use-category-mutations';

type Editing = { kind: 'new' } | { kind: 'edit'; category: ExpertCategory } | null;

/** Keeps keyboard focus on the moved row's button (the other one when this end is reached). */
function refocus(sorted: readonly ExpertCategory[], id: string, direction: MoveDirection) {
  requestAnimationFrame(() => {
    const index = sorted.findIndex((item) => item.id === id);
    const atEnd = direction === 'up' ? index === 0 : index === sorted.length - 1;
    const other: MoveDirection = direction === 'up' ? 'down' : 'up';
    document.getElementById(moveButtonId(id, atEnd ? other : direction))?.focus();
  });
}

/** Expert categories (L-54): order, activation, edit and delete, in one dense table. */
export function ExpertCategoriesView() {
  const t = useTranslations('consoleExperts.categories');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const [editing, setEditing] = useState<Editing>(null);
  const query = useQuery({
    queryKey: queryKeys.expertCategories,
    queryFn: ({ signal }) => api.console.expertCategories.list({ signal }),
  });
  const sorted = useMemo(() => sortCategories(query.data?.items ?? []), [query.data]);
  const move = useMoveCategory();
  const { mutate: moveMutate } = move;
  const onMove = useCallback(
    (category: ExpertCategory, direction: MoveDirection) => {
      const changes = planMove(sorted, category.id, direction);
      if (changes.length === 0) {
        return;
      }
      moveMutate(changes, {
        onSuccess: (saved) => {
          const byId = new Map(saved.map((item) => [item.id, item] as const));
          const next = sortCategories(sorted.map((item) => byId.get(item.id) ?? item));
          refocus(next, category.id, direction);
        },
      });
    },
    [sorted, moveMutate],
  );
  const onEdit = useCallback((category: ExpertCategory) => {
    setEditing({ kind: 'edit', category });
  }, []);
  const columns = useCategoryColumns({
    sorted,
    moving: move.isPending,
    onMove,
    onEdit,
    format,
  });

  return (
    <div className="flex max-w-6xl flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditing({ kind: 'new' });
            }}
          >
            <PlusIcon aria-hidden="true" />
            {t('add')}
          </Button>
        }
      />
      {query.isError && query.data === undefined ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          caption={t('caption')}
          columns={columns}
          data={sorted}
          getRowId={(row) => row.id}
          loading={query.isPending}
          loadingLabel={tList('loading')}
          emptyState={<EmptyState title={t('empty')} />}
        />
      )}
      {editing === null ? null : (
        <CategoryDialog
          key={editing.kind === 'new' ? 'new' : editing.category.id}
          category={editing.kind === 'new' ? null : editing.category}
          defaultPosition={nextPosition(sorted)}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
