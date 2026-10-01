'use client';

import { cn } from '@pintell/ui';
import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useMemo, useState } from 'react';

import { EditorLoading } from './editor-loading';
import { RichTextToolbar } from './rich-text-toolbar';
import {
  editorValue,
  RICH_TEXT_EDITOR_PROPS,
  RICH_TEXT_EXTENSIONS,
  sanitizeRichTextHtml,
} from './rich-text-schema';

export interface RichTextEditorProps {
  /** Stored HTML, or null for an empty description. Read once, when the editor starts. */
  value: string | null;
  onChange: (value: string | null) => void;
  labelledBy: string;
  describedBy?: string;
  invalid?: boolean;
}

const CONTENT_CLASSES =
  'min-h-28 px-3 py-2 text-sm leading-relaxed outline-none [&_a]:text-foreground [&_a]:underline [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-5';

/**
 * Tiptap editor for an experience description. The editor owns its document once it
 * starts (a value fed back on every keystroke would move the caret), and reports the
 * HTML — or null when empty — after each change.
 */
export function RichTextEditor({
  value,
  onChange,
  labelledBy,
  describedBy,
  invalid = false,
}: RichTextEditorProps) {
  const [initialContent] = useState(() => (value === null ? '' : sanitizeRichTextHtml(value)));
  const [linkOpen, setLinkOpen] = useState(false);
  const editorProps = useMemo(
    () => ({
      ...RICH_TEXT_EDITOR_PROPS,
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': labelledBy,
        'aria-invalid': invalid ? 'true' : 'false',
        ...(describedBy === undefined ? {} : { 'aria-describedby': describedBy }),
        class: CONTENT_CLASSES,
      },
    }),
    [labelledBy, describedBy, invalid],
  );
  const editor = useEditor({
    extensions: RICH_TEXT_EXTENSIONS,
    content: initialContent,
    editorProps,
    // The page is rendered on the server first; the editor only exists in the browser.
    immediatelyRender: false,
  });

  useEffect(() => {
    if (editor === null) {
      return undefined;
    }
    const report = () => {
      onChange(editorValue(editor));
    };
    editor.on('update', report);
    return () => {
      editor.off('update', report);
    };
  }, [editor, onChange]);

  if (editor === null) {
    return <EditorLoading />;
  }

  return (
    <div
      className={cn(
        'border-input bg-background rounded-md border',
        'focus-within:border-ring focus-within:ring-ring/40 focus-within:ring-2',
        invalid && 'border-destructive ring-destructive/25 ring-2',
      )}
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          setLinkOpen(true);
        }
      }}
    >
      <RichTextToolbar editor={editor} linkOpen={linkOpen} onLinkOpenChange={setLinkOpen} />
      <EditorContent editor={editor} />
    </div>
  );
}
