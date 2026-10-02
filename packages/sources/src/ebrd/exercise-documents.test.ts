import { describe, expect, it } from 'vitest';

import { UpstreamHttpError } from '../errors.js';
import type { HttpDownload } from '../http/http-types.js';
import { createRunStats } from '../sync/run-stats.js';
import type { CapturedFile } from '../types.js';
import {
  exerciseAttachments,
  noticeExercise,
  sectionAttachments,
  sectionKind,
} from './exercise-documents.js';
import type { EceppSection } from './exercise-pages.js';

const LINK = 'https://ecepp.ebrd.com/delta/select/downloadDocument.html?questionId=';

function section(
  pageId: number,
  label: string,
  fileName: string,
  questionId: string,
): EceppSection {
  return {
    pageId,
    label,
    files: [
      {
        fileName,
        url: `${LINK}${questionId}`,
        question: `${label} question`,
        fileId: `${questionId}:0`,
      },
    ],
  };
}

const SECTIONS: readonly EceppSection[] = [
  section(1, '2. Data Sheet', 'II - Data Sheet.docx', '101'),
  section(3, '4. Eligibility and Qualification Criteria', 'IV - Eligibility.docx', '104'),
  section(6, '7. Requirements', 'VI - Requirements.doc', '107'),
];
const EXERCISE = { eceppId: '36306119', exerciseId: '47027229', name: 'BMSLP04' };

function download(url: string): HttpDownload {
  return {
    url,
    status: 200,
    contentType: 'application/msword',
    filename: null,
    bytes: new Uint8Array([1, 2]),
  };
}

describe('EBRD exercise documents', () => {
  it('reads the qualification criteria and the requirements, and links every other file', () => {
    expect(sectionKind('4. Eligibility and Qualification Criteria')).toBe('rfp_section');
    expect(sectionKind('7. Requirements')).toBe('tor');
    expect(sectionKind('2. Data Sheet')).toBeNull();
    const { attachments, downloads } = sectionAttachments('EBRD-36306265', SECTIONS);
    expect(downloads.map((planned) => planned.attachment.sourceKey)).toEqual([
      'ebrd:EBRD-36306265:104:0',
      'ebrd:EBRD-36306265:107:0',
    ]);
    expect(attachments[0]).toEqual({
      title: '2. Data Sheet — II - Data Sheet.docx',
      description: '2. Data Sheet question',
      url: `${LINK}101`,
      kind: 'reference_link',
      sourceKey: null,
      version: null,
    });
  });

  it('reads an archive under the archive ceiling and a document under the document one', async () => {
    const asked: [string, boolean | undefined][] = [];
    await exerciseAttachments(
      {
        reader: {
          accessedExercises: () => Promise.resolve([EXERCISE]),
          accessExercise: () => Promise.resolve(null),
          exerciseSections: () =>
            Promise.resolve([
              section(6, '6. Requirements', 'Lot4_drawings_part2.zip', '107'),
              section(
                3,
                '4. Eligibility and Qualification Criteria',
                'IV - Eligibility.docx',
                '104',
              ),
            ]),
          downloadFile: (url, _signal, archive) => {
            asked.push([url.slice(-3), archive]);
            return Promise.resolve(download(url));
          },
        },
        files: {
          save: () => Promise.resolve(),
          versions: () => Promise.resolve(new Map<string, string | null>()),
        },
        stats: createRunStats('ebrd'),
      },
      EXERCISE,
      'EBRD-46340878',
    );
    expect(asked).toEqual([
      ['107', true],
      ['104', false],
    ]);
  });

  it('downloads only files not already held, and records a failed one', async () => {
    const saved: CapturedFile[] = [];
    const stats = createRunStats('ebrd');
    const attachments = await exerciseAttachments(
      {
        reader: {
          accessedExercises: () => Promise.resolve([EXERCISE]),
          accessExercise: () => Promise.resolve(null),
          exerciseSections: () => Promise.resolve([...SECTIONS]),
          downloadFile: (url) =>
            url.endsWith('107')
              ? Promise.reject(new UpstreamHttpError('ebrd', url, 500))
              : Promise.resolve(download(url)),
        },
        files: {
          save: (file) => {
            saved.push(file);
            return Promise.resolve();
          },
          versions: () => Promise.resolve(new Map<string, string | null>()),
        },
        stats,
      },
      EXERCISE,
      'EBRD-36306265',
    );
    expect(attachments).toHaveLength(3);
    expect(saved.map((file) => [file.filename, file.attachment.kind])).toEqual([
      ['IV - Eligibility.docx', 'rfp_section'],
    ]);
    expect(stats).toMatchObject({ filesCaptured: 1, filesFailed: 1, filesUnchanged: 0 });
  });

  it('does not download a file whose held version is its current name', async () => {
    const stats = createRunStats('ebrd');
    const held = new Map<string, string | null>([
      ['ebrd:EBRD-36306265:104:0', 'IV - Eligibility.docx'],
      ['ebrd:EBRD-36306265:107:0', 'VI - Requirements.doc'],
    ]);
    await exerciseAttachments(
      {
        reader: {
          accessedExercises: () => Promise.resolve([]),
          accessExercise: () => Promise.resolve(null),
          exerciseSections: () => Promise.resolve([...SECTIONS]),
          downloadFile: () => Promise.reject(new Error('should not download')),
        },
        files: { save: () => Promise.resolve(), versions: () => Promise.resolve(held) },
        stats,
      },
      EXERCISE,
      'EBRD-36306265',
    );
    expect(stats).toMatchObject({ filesUnchanged: 2, filesCaptured: 0 });
  });

  it('downloads an archive in a section to read, and only links one elsewhere', () => {
    const archived = [
      section(6, '6. Requirements', 'Technical Requirements.rar', '107'),
      section(5, '5. Forms', 'Works SS Technical Documentation.zip', '105'),
    ];
    const { attachments, downloads } = sectionAttachments('EBRD-45789053', archived);
    expect(downloads.map((download) => download.attachment.title)).toEqual([
      'Technical Requirements.rar',
    ]);
    expect(attachments.map((attachment) => [attachment.kind, attachment.title])).toEqual([
      ['tor', 'Technical Requirements.rar'],
      ['reference_link', '5. Forms — Works SS Technical Documentation.zip'],
    ]);
  });

  it('opens Access Opportunity for an exercise not yet accessed, once, and notes it', async () => {
    const stats = createRunStats('ebrd');
    const opened: string[] = [];
    const capture = {
      reader: {
        accessedExercises: () => Promise.resolve([]),
        accessExercise: (displayId: string) => {
          opened.push(displayId);
          return Promise.resolve(EXERCISE);
        },
        exerciseSections: () => Promise.resolve([]),
        downloadFile: () => Promise.reject(new Error('not asked')),
      },
      files: null,
      stats,
    };
    const accessed = new Map<string, typeof EXERCISE>();
    expect(await noticeExercise(capture, accessed, '36306265', '36306119')).toEqual(EXERCISE);
    expect(await noticeExercise(capture, accessed, '36306265', '36306119')).toEqual(EXERCISE);
    expect(opened).toEqual(['36306265']);
    expect(stats.notes).toEqual([
      'ECEPP: accessed exercise 47027229 of notice 36306265; interest registered',
    ]);
  });
});
