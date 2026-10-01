'use client';

import { DOCUMENT_KINDS, type ManualNoticeDocument } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { RowList } from '@/features/expert-form/row-list';
import { NO_PROBLEMS as NO_ROW_PROBLEMS } from '@/features/expert-form/validate';

import { EnumSelect } from './choice-controls';
import { ListProblem, NoticeField, TextField, type FormBinding } from './controls';
import type { PendingFile } from './draft';
import { newDocumentLink } from './empty-draft';
import { ExistingDocuments } from './existing-documents';
import { PendingFiles, type FilesUpdate } from './pending-files';
import { SubSection } from './sub-section';
import { rowFieldKey } from './validate';

function LinkRows({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  const tKind = useTranslations('enums.documentKind');
  const { problems } = form;
  return (
    <>
      <RowList
        rows={form.draft.documentLinks}
        onChange={(update) => {
          form.update((current) => ({ documentLinks: update(current.documentLinks) }));
        }}
        problems={NO_ROW_PROBLEMS}
        listProblem={undefined}
        create={newDocumentLink}
        labels={{
          add: t('row.add.link'),
          empty: t('row.empty.link'),
          row: (index) => t('row.label.link', { index }),
        }}
        renderRow={(row, set) => {
          const at = (field: string) => problems.get(rowFieldKey(row.key, field));
          return (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <TextField
                label={t('field.linkUrl')}
                kind="url"
                required
                hint={t('hint.url')}
                maxLength={2048}
                className="sm:col-span-2"
                value={row.url}
                problem={at('url')}
                onChange={(url) => {
                  set({ url });
                }}
              />
              <NoticeField label={t('field.linkKind')} problem={at('kind')}>
                {(control) => (
                  <EnumSelect
                    control={control}
                    value={row.kind}
                    options={DOCUMENT_KINDS.map((kind) => ({ value: kind, label: tKind(kind) }))}
                    onChange={(kind) => {
                      set({ kind });
                    }}
                  />
                )}
              </NoticeField>
              <TextField
                label={t('field.linkTitle')}
                maxLength={300}
                className="sm:col-span-2 lg:col-span-3"
                value={row.title}
                problem={at('title')}
                onChange={(title) => {
                  set({ title });
                }}
              />
            </div>
          );
        }}
      />
      <ListProblem problem={problems.get('documentLinks')} />
    </>
  );
}

/**
 * "Hujjatlar": links the harvest fetches and reads like a bank's own documents, files to
 * upload once the notice is saved, and — when editing — the documents it already has.
 */
export function DocumentsSection({
  form,
  files,
  onFilesChange,
  saved,
}: {
  form: FormBinding;
  files: readonly PendingFile[];
  onFilesChange: FilesUpdate;
  /** The saved notice and its documents; null while adding. */
  saved: { noticeId: string; documents: readonly ManualNoticeDocument[] } | null;
}) {
  const t = useTranslations('consoleNoticeForm');
  return (
    <SectionCard title={t('section.documents')} description={t('section.documentsDescription')}>
      <div className="flex flex-col gap-4">
        {saved === null ? null : (
          <SubSection title={t('section.existingDocuments')}>
            <ExistingDocuments noticeId={saved.noticeId} documents={saved.documents} />
          </SubSection>
        )}
        <SubSection title={t('section.links')} description={t('hint.links')}>
          <LinkRows form={form} />
        </SubSection>
        <SubSection title={t('section.files')}>
          <PendingFiles files={files} onChange={onFilesChange} />
        </SubSection>
      </div>
    </SectionCard>
  );
}
