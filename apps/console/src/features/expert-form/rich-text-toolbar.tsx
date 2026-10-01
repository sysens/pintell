'use client';

import { Button, cn, Popover, PopoverContent, PopoverTrigger } from '@pintell/ui';
import { useEditorState, type Editor } from '@tiptap/react';
import {
  BoldIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  Redo2Icon,
  Undo2Icon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';

import { LinkForm } from './link-form';

/** Shortcut key, shown as Ctrl+key and announced for both Ctrl and Cmd. */
function shortcutOf(keys: string | undefined) {
  return keys === undefined
    ? { shortcut: undefined, aria: {} }
    : {
        shortcut: `Ctrl+${keys}`,
        aria: { 'aria-keyshortcuts': `Control+${keys} Meta+${keys}` },
      };
}

function ToolButton({
  label,
  keys,
  pressed,
  disabled = false,
  onClick,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, 'onClick'> & {
  label: string;
  keys?: string;
  pressed?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  const { shortcut, aria } = shortcutOf(keys);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={shortcut === undefined ? label : `${label} (${shortcut})`}
      aria-pressed={pressed}
      disabled={disabled}
      className={cn('size-7', pressed === true && 'bg-accent text-accent-foreground')}
      // Keeps the editor's selection while the mouse is down on a button.
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={onClick}
      {...aria}
      {...props}
    >
      {children}
    </Button>
  );
}

function Divider() {
  return <span aria-hidden="true" className="bg-border mx-1 h-5 w-px" />;
}

/**
 * Bold, italic, lists, link and history for the description editor. Pressed states follow
 * the selection; the StarterKit shortcuts (Ctrl+B, Ctrl+I, Ctrl+Shift+8/7, Ctrl+Z,
 * Ctrl+Shift+Z) and Ctrl+K for the link work inside the text as well.
 */
export function RichTextToolbar({
  editor,
  linkOpen,
  onLinkOpenChange,
}: {
  editor: Editor;
  linkOpen: boolean;
  onLinkOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('consoleExpertForm.editor');
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      bulletList: current.isActive('bulletList'),
      orderedList: current.isActive('orderedList'),
      link: current.isActive('link'),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });

  return (
    <div
      role="toolbar"
      aria-label={t('toolbar')}
      className="bg-muted/40 flex flex-wrap items-center gap-0.5 border-b px-1 py-1"
    >
      <ToolButton
        label={t('bold')}
        keys="B"
        pressed={state.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <BoldIcon aria-hidden="true" />
      </ToolButton>
      <ToolButton
        label={t('italic')}
        keys="I"
        pressed={state.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <ItalicIcon aria-hidden="true" />
      </ToolButton>
      <Divider />
      <ToolButton
        label={t('bulletList')}
        keys="Shift+8"
        pressed={state.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <ListIcon aria-hidden="true" />
      </ToolButton>
      <ToolButton
        label={t('orderedList')}
        keys="Shift+7"
        pressed={state.orderedList}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrderedIcon aria-hidden="true" />
      </ToolButton>
      <Divider />
      <Popover open={linkOpen} onOpenChange={onLinkOpenChange}>
        <PopoverTrigger asChild>
          <ToolButton label={t('link')} keys="K" pressed={state.link}>
            <LinkIcon aria-hidden="true" />
          </ToolButton>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-80"
          onCloseAutoFocus={(event) => {
            // Back to the text, where the link was made, rather than to the button.
            event.preventDefault();
            editor.commands.focus();
          }}
        >
          <LinkForm
            editor={editor}
            onDone={() => {
              onLinkOpenChange(false);
            }}
          />
        </PopoverContent>
      </Popover>
      <Divider />
      <ToolButton
        label={t('undo')}
        keys="Z"
        disabled={!state.canUndo}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2Icon aria-hidden="true" />
      </ToolButton>
      <ToolButton
        label={t('redo')}
        keys="Shift+Z"
        disabled={!state.canRedo}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2Icon aria-hidden="true" />
      </ToolButton>
    </div>
  );
}
