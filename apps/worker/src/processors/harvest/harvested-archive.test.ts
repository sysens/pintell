import { UNOPENED_ARCHIVE_PREFIX } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { acceptingObjects, MemoryDocumentContent } from '../../testing/fakes-listing.js';
import { storedZip } from '../../testing/stored-zip.js';
import type { ArchiveMemberRow } from './archive-members.js';
import { ArchiveReader } from './harvested-archive.js';

const ARCHIVE = '6f1c1c52-8b9e-4a53-a0b8-1d7c9e2f4a11';
const FORM = 'Registration form for the bidding documents of lot W8, Leuseni. '.repeat(4);
const now = new Date('2026-10-02T08:00:00.000Z');

function reader() {
  const saved: { archiveId: string; member: ArchiveMemberRow }[] = [];
  const content = new MemoryDocumentContent();
  const members = {
    save: (archiveId: string, member: ArchiveMemberRow) => {
      saved.push({ archiveId, member });
      return Promise.resolve(`member-${saved.length}`);
    },
  };
  return { saved, content, reader: new ArchiveReader(members, content, acceptingObjects) };
}

function archive(bytes: Uint8Array) {
  return { id: ARCHIVE, bytes, sha256: 'c'.repeat(64), filename: 'Registration_Form_W8.zip' };
}

// Each archive opens on its own thread, which compiles 7-Zip's WebAssembly first.
describe('ArchiveReader', { timeout: 90_000 }, () => {
  it('reads each document inside as a row of its own, filed under the archive', async () => {
    const { saved, content, reader: archives } = reader();
    const reading = await archives.read(
      archive(storedZip({ 'Forms/Registration Form.txt': FORM, 'Forms/plan.dwg': 'a drawing' })),
      now,
    );
    expect(saved).toEqual([
      {
        archiveId: ARCHIVE,
        member: {
          sourceKey: `harvest:${ARCHIVE}!/Forms/Registration Form.txt`,
          version: 'c'.repeat(64),
          title: 'Registration_Form_W8.zip',
          filename: 'Registration Form.txt',
        },
      },
    ]);
    expect(content.saved[0]?.content).toMatchObject({ status: 'fetched' });
    expect(reading).toMatchObject({
      content: { status: 'fetched', problem: null },
      members: [{ documentId: 'member-1', readable: true }],
      skipped: 1,
    });
  });

  it('marks an archive with no document inside as unopened, never as a scan', async () => {
    const { saved, reader: archives } = reader();
    const reading = await archives.read(archive(storedZip({ 'plan.dwg': 'a drawing' })), now);
    expect(saved).toEqual([]);
    expect(reading.content).toMatchObject({
      status: 'no_text',
      problem: `${UNOPENED_ARCHIVE_PREFIX}no document inside (1 other entries)`,
    });
  });

  it('marks a damaged archive as unopened with the reason', async () => {
    const { reader: archives } = reader();
    const damaged = storedZip({ 'form.txt': FORM }).slice(0, 40);
    const reading = await archives.read(archive(damaged), now);
    expect(reading.members).toEqual([]);
    expect(reading.content.status).toBe('no_text');
    expect(reading.content.problem?.startsWith(UNOPENED_ARCHIVE_PREFIX)).toBe(true);
  });
});
