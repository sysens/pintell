'use client';

import dynamic from 'next/dynamic';

import { EditorLoading } from './editor-loading';

/**
 * The rich-text editor, loaded on demand: Tiptap and ProseMirror are the heaviest code
 * on the form and only experience rows use them. Browser-only (no server render).
 */
export const RichTextField = dynamic(
  () => import('./rich-text-editor').then((module) => module.RichTextEditor),
  { ssr: false, loading: () => <EditorLoading /> },
);
