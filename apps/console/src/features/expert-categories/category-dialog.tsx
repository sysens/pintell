'use client';

import type { UpdateExpertCategoryInput } from '@pintell/api-client';
import {
  createExpertCategoryBodySchema,
  updateExpertCategoryBodySchema,
  type CreateExpertCategoryBody,
  type ExpertCategory,
} from '@pintell/contracts';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from '@pintell/ui';
import { LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { useCreateCategory, useUpdateCategory } from './use-category-mutations';

function parsePosition(text: string): number {
  const trimmed = text.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/** Only the fields that differ from the saved category. */
function changedFields(
  category: ExpertCategory,
  next: CreateExpertCategoryBody,
): UpdateExpertCategoryInput {
  return {
    ...(next.name === category.name ? {} : { name: next.name }),
    ...(next.position === category.position ? {} : { position: next.position }),
    ...(next.isActive === category.isActive ? {} : { isActive: next.isActive }),
  };
}

/**
 * Create or edit a category. Input is checked with the contract schemas: the create body
 * for the whole form, the update body for the fields that changed. Unmount it to reset.
 */
export function CategoryDialog({
  category,
  defaultPosition,
  onClose,
}: {
  /** Null creates a new category. */
  category: ExpertCategory | null;
  defaultPosition: number;
  onClose: () => void;
}) {
  const t = useTranslations('consoleExperts.categoryDialog');
  const tCommon = useTranslations();
  const id = useId();
  const ids = {
    name: `${id}-name`,
    nameError: `${id}-name-error`,
    position: `${id}-position`,
    hint: `${id}-hint`,
    active: `${id}-active`,
  };
  const [name, setName] = useState(category?.name ?? '');
  const [positionText, setPositionText] = useState(String(category?.position ?? defaultPosition));
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [submitted, setSubmitted] = useState(false);
  const create = useCreateCategory();
  const update = useUpdateCategory((saved) => t('saved', { name: saved.name }));
  const pending = create.isPending || update.isPending;

  const parsed = createExpertCategoryBodySchema.safeParse({
    name,
    position: parsePosition(positionText),
    isActive,
  });
  const invalid = (field: string) =>
    submitted && !parsed.success && parsed.error.issues.some((issue) => issue.path[0] === field);
  const patch =
    category === null || !parsed.success
      ? null
      : updateExpertCategoryBodySchema.safeParse(changedFields(category, parsed.data));
  const unchanged = patch !== null && !patch.success;

  function submit() {
    setSubmitted(true);
    if (!parsed.success) {
      return;
    }
    if (category === null) {
      create.mutate(parsed.data, { onSuccess: onClose });
    } else if (patch?.success === true) {
      update.mutate({ id: category.id, body: patch.data }, { onSuccess: onClose });
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) {
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {category === null ? t('createTitle') : t('editTitle', { name: category.name })}
            </DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={ids.name}>{t('name')}</Label>
            <Input
              id={ids.name}
              value={name}
              maxLength={160}
              autoComplete="off"
              aria-invalid={invalid('name')}
              aria-describedby={invalid('name') ? ids.nameError : undefined}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
            {invalid('name') ? (
              <p id={ids.nameError} className="text-destructive text-xs font-semibold">
                {t('nameInvalid')}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={ids.position}>{t('position')}</Label>
            <Input
              id={ids.position}
              value={positionText}
              inputMode="numeric"
              autoComplete="off"
              className="w-32 tabular-nums"
              aria-invalid={invalid('position')}
              aria-describedby={ids.hint}
              onChange={(event) => {
                setPositionText(event.target.value);
              }}
            />
            <p
              id={ids.hint}
              className={
                invalid('position')
                  ? 'text-destructive text-xs font-semibold'
                  : 'text-muted-foreground text-xs'
              }
            >
              {invalid('position') ? t('positionInvalid') : t('positionHint')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id={ids.active}
              checked={isActive}
              onCheckedChange={(state) => {
                setIsActive(state === true);
              }}
            />
            <Label htmlFor={ids.active}>{t('active')}</Label>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={onClose}>
              {tCommon('common.action.cancel')}
            </Button>
            <Button type="submit" disabled={pending || unchanged}>
              {pending ? (
                <>
                  <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
                  {tCommon('consoleLayout.confirm.working')}
                </>
              ) : category === null ? (
                t('create')
              ) : (
                t('save')
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
