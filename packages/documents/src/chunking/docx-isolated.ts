import { type IsolationOptions, runIsolatedThread } from '../extract/thread-runner.js';
import type { Block } from './blocks.js';

/** What the thread is sent. */
export interface DocxBlocksThreadInput {
  readonly bytes: Uint8Array;
}

/** What the thread answers: the blocks, or why the file could not be read. */
export type DocxBlocksReply =
  { readonly ok: true; readonly blocks: Block[] } | { readonly ok: false; readonly detail: string };

/**
 * `blocksFromDocx` on a worker thread (`runIsolatedThread`): mammoth inflates
 * every part of the zip in full, and the zip's own directory — which the size
 * pre-check reads — is written by whoever made the file. A vendor's upload is
 * therefore parsed where an overrun heap, a hang or a crash costs one thread,
 * never the indexing process and the jobs it is running.
 *
 * Throws, like `blocksFromDocx`, when the file cannot be read: the caller
 * falls back to the sentence chunker over the text stored at upload.
 */
export async function blocksFromDocxIsolated(
  bytes: Uint8Array,
  options: IsolationOptions = {},
): Promise<Block[]> {
  const input: DocxBlocksThreadInput = { bytes };
  const reply = await runIsolatedThread(
    {
      script: new URL('./docx-blocks-thread.js', import.meta.url),
      input,
      parser: 'the DOCX reader',
      bytes,
    },
    (detail): DocxBlocksReply => ({ ok: false, detail }),
    options,
  );
  if (!reply.ok) {
    throw new Error(`cannot read DOCX structure: ${reply.detail}`);
  }
  return reply.blocks;
}
