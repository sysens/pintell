'use client';

import type { Conversation } from '@pintell/contracts';
import {
  Button,
  cn,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from '@pintell/ui';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type SyntheticEvent } from 'react';

import { Link } from '@/i18n/navigation';
import { useApiErrorMessage } from '@/lib/api/browser';
import { useDeleteConversation, useRenameConversation } from '@/lib/chat/queries';
import { relativeTime } from '@/lib/format/dates';
import { useNow } from '@/lib/format/use-now';
import { routes } from '@/lib/routes';

export interface ThreadRowProps {
  conversation: Conversation;
  active: boolean;
  /** Called after a pick, so a drawer can close. */
  onPicked: () => void;
  onDeleted: (conversationId: string) => void;
}

/** One saved thread in the rail: open, rename in place, delete after confirmation. */
export function ThreadRow({ conversation, active, onPicked, onDeleted }: ThreadRowProps) {
  const t = useTranslations('webChat.rail');
  const common = useTranslations('common');
  const describe = useApiErrorMessage();
  const rename = useRenameConversation();
  const remove = useDeleteConversation();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(conversation.title);
  const [confirming, setConfirming] = useState(false);
  const now = useNow();
  const age = relativeTime(conversation.updatedAt, now);

  function submit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const next = title.trim();
    if (next === '' || next === conversation.title) {
      setEditing(false);
      return;
    }
    rename.mutate(
      { id: conversation.id, title: next.slice(0, 200) },
      {
        onSuccess: () => {
          setEditing(false);
        },
      },
    );
  }

  if (editing) {
    return (
      <li className="px-2 py-1.5">
        <form onSubmit={submit} className="flex flex-col gap-1">
          <Input
            aria-label={t('renameLabel')}
            value={title}
            maxLength={200}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setEditing(false);
              }
            }}
            className="h-8 text-xs"
          />
          <div className="flex gap-1">
            <Button type="submit" size="sm" disabled={rename.isPending}>
              {common('action.save')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditing(false);
              }}
            >
              {common('action.cancel')}
            </Button>
          </div>
          {rename.error === null ? null : (
            <p className="text-destructive-foreground text-xs">{describe(rename.error)}</p>
          )}
        </form>
      </li>
    );
  }

  return (
    <li
      className={cn(
        'group flex items-start gap-1 rounded-md px-2.5 py-2 transition-colors duration-150',
        active ? 'bg-muted' : 'hover:bg-muted/60',
      )}
    >
      <Link
        href={`${routes.chat}/${encodeURIComponent(conversation.id)}`}
        onClick={onPicked}
        aria-current={active ? 'page' : undefined}
        className="focus-visible:ring-ring flex min-w-0 flex-1 flex-col rounded-sm outline-none focus-visible:ring-2"
      >
        <span className="text-foreground truncate text-sm font-medium">
          {conversation.title === '' ? t('untitled') : conversation.title}
        </span>
        <span className="text-muted-foreground text-xs">
          {age.unit === 'justNow'
            ? common('relativeTime.justNow')
            : common(`relativeTime.${age.unit}`, { count: age.count })}
          {conversation.noticeId === null ? null : ` · ${t('scoped')}`}
        </span>
      </Link>
      <div className="flex shrink-0 opacity-100 transition-opacity focus-within:opacity-100 md:opacity-0 md:group-hover:opacity-100">
        <Button
          size="icon-sm"
          variant="ghost"
          className="size-7"
          aria-label={t('rename', { title: conversation.title })}
          onClick={() => {
            setEditing(true);
          }}
        >
          <PencilIcon aria-hidden="true" />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          className="size-7"
          aria-label={t('delete', { title: conversation.title })}
          onClick={() => {
            setConfirming(true);
          }}
        >
          <Trash2Icon aria-hidden="true" />
        </Button>
      </div>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent closeLabel={common('action.close')}>
          <DialogHeader>
            <DialogTitle>{t('deleteTitle')}</DialogTitle>
            <DialogDescription>{t('deleteBody', { title: conversation.title })}</DialogDescription>
          </DialogHeader>
          {remove.error === null ? null : (
            <p role="alert" className="text-destructive-foreground text-sm">
              {describe(remove.error)}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{common('action.cancel')}</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                remove.mutate(conversation.id, {
                  onSuccess: () => {
                    setConfirming(false);
                    onDeleted(conversation.id);
                  },
                });
              }}
            >
              {common('action.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
