'use client';

import { Button, Input, Label } from '@pintell/ui';
import type { Editor } from '@tiptap/react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { linkHrefFromInput } from './rich-text-schema';

function currentHref(editor: Editor): string {
  const attributes = editor.getAttributes('link');
  return typeof attributes.href === 'string' ? attributes.href : '';
}

/**
 * The link popover's content: the address (prefilled from a link under the caret), apply,
 * and remove. Mounted on every opening, so it always starts from the current selection.
 * Only http, https and mailto addresses are accepted, like the editor's schema.
 */
export function LinkForm({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const t = useTranslations('consoleExpertForm.editor');
  const tAction = useTranslations('common.action');
  const inputId = useId();
  const hintId = useId();
  const [text, setText] = useState(() => currentHref(editor));
  const [invalid, setInvalid] = useState(false);
  const [linked] = useState(() => editor.isActive('link'));

  function apply() {
    const href = linkHrefFromInput(text);
    if (href === null) {
      setInvalid(true);
      return;
    }
    const chain = editor.chain().focus().extendMarkRange('link');
    if (editor.state.selection.empty && !linked) {
      // Nothing selected: the address itself becomes the linked text.
      chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] });
    } else {
      chain.setMark('link', { href });
    }
    chain.run();
    onDone();
  }

  function unlink() {
    editor.chain().focus().extendMarkRange('link').unsetMark('link').run();
    onDone();
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={inputId}>{t('linkAddress')}</Label>
      <Input
        id={inputId}
        type="url"
        inputMode="url"
        autoComplete="off"
        value={text}
        aria-invalid={invalid}
        aria-describedby={hintId}
        className="h-8"
        onChange={(event) => {
          setText(event.target.value);
          setInvalid(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            // The popover is portalled out of the expert form; Enter applies the link only.
            event.preventDefault();
            event.stopPropagation();
            apply();
          }
        }}
      />
      <p
        id={hintId}
        className={invalid ? 'text-destructive text-xs' : 'text-muted-foreground text-xs'}
      >
        {invalid ? t('linkInvalid') : t('linkHint')}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        {linked ? (
          <Button type="button" variant="ghost" size="sm" onClick={unlink}>
            {t('removeLink')}
          </Button>
        ) : null}
        <Button type="button" variant="outline" size="sm" onClick={onDone}>
          {tAction('cancel')}
        </Button>
        <Button type="button" size="sm" onClick={apply}>
          {t('applyLink')}
        </Button>
      </div>
    </div>
  );
}
