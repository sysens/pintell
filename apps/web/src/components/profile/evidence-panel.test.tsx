import type { EvidenceDocument, EvidenceUploadTicket } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { EvidencePanel } from './evidence-panel';

const api = vi.hoisted(() => ({
  create: vi.fn<() => Promise<EvidenceUploadTicket>>(),
  complete: vi.fn<(id: string) => Promise<EvidenceDocument>>(),
  file: vi.fn<(id: string) => Promise<{ url: string; expiresAt: string }>>(),
  remove: vi.fn<(id: string) => Promise<void>>(),
  put: vi.fn<() => Promise<void>>(),
}));

vi.mock('@/lib/api/browser', () => ({
  useApiClient: () => ({
    organization: {
      evidence: {
        create: api.create,
        complete: api.complete,
        file: api.file,
        remove: api.remove,
      },
    },
  }),
  useApiErrorMessage: () => (error: Error) => error.message,
}));

vi.mock(import('@/lib/uploads/put-with-progress'), async (importOriginal) => ({
  ...(await importOriginal()),
  putWithProgress: api.put,
}));

const messages = getMessages('en').webProfile.evidence;

const STORED: EvidenceDocument = {
  id: 'ev_1',
  evidenceType: 'contract',
  label: 'Bukhara water supply contract',
  filename: 'contract.pdf',
  contentType: 'application/pdf',
  sizeBytes: 2048,
  status: 'stored',
  issuedOn: '2021-04-12',
  createdAt: '2026-10-06T10:00:00Z',
};

const UPLOADED: EvidenceDocument = {
  ...STORED,
  id: 'ev_2',
  evidenceType: 'completion_certificate',
  label: null,
  filename: 'act.pdf',
  issuedOn: null,
};

function renderPanel(canEdit = true) {
  const onUploaded = vi.fn<(document: EvidenceDocument) => void>();
  const onRemoved = vi.fn<(id: string) => void>();
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  renderWithIntl(
    <QueryClientProvider client={client}>
      <EvidencePanel
        documents={[STORED]}
        canEdit={canEdit}
        onUploaded={onUploaded}
        onRemoved={onRemoved}
      />
    </QueryClientProvider>,
  );
  return { onUploaded, onRemoved };
}

describe('EvidencePanel', { timeout: 30_000 }, () => {
  beforeEach(() => {
    for (const call of Object.values(api)) {
      call.mockReset();
    }
  });

  it('lists the documents and explains that only a document verifies a fact', () => {
    renderPanel();
    expect(screen.getByText(messages.lead)).toBeTruthy();
    expect(screen.getByText('Bukhara water supply contract')).toBeTruthy();
    expect(screen.getByText('Contract · Issued 12 April 2021 · contract.pdf')).toBeTruthy();
    expect(screen.getByText('Stored')).toBeTruthy();
  });

  it('uploads a document: ticket, bytes to storage, then complete', async () => {
    api.create.mockResolvedValue({
      documentId: 'ev_2',
      uploadUrl: 'https://storage.pintell.test/evidence/org_1/ev_2?signature=abc',
      method: 'PUT',
      headers: { 'content-type': 'application/pdf' },
      expiresAt: '2026-10-06T10:15:00Z',
    });
    api.put.mockResolvedValue();
    api.complete.mockResolvedValue(UPLOADED);
    const { onUploaded } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: messages.add }));
    const form = screen.getByRole('form', { name: messages.add });
    fireEvent.click(within(form).getByRole('button', { name: messages.form.submit }));
    expect(within(form).getByText(messages.problem.type)).toBeTruthy();
    fireEvent.change(within(form).getByLabelText(messages.form.type), {
      target: { value: 'completion_certificate' },
    });
    fireEvent.change(within(form).getByLabelText(messages.form.file), {
      target: { files: [new File(['%PDF'], 'act.pdf', { type: 'application/pdf' })] },
    });
    fireEvent.click(within(form).getByRole('button', { name: messages.form.submit }));
    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalledWith(UPLOADED);
    });
    expect(api.create).toHaveBeenCalledWith(
      {
        evidenceType: 'completion_certificate',
        filename: 'act.pdf',
        contentType: 'application/pdf',
        sizeBytes: 4,
      },
      expect.anything(),
    );
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.complete).toHaveBeenCalledWith('ev_2', expect.anything());
  });

  it('says why a file is refused before sending it', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: messages.add }));
    const form = screen.getByRole('form', { name: messages.add });
    fireEvent.change(within(form).getByLabelText(messages.form.type), {
      target: { value: 'contract' },
    });
    fireEvent.change(within(form).getByLabelText(messages.form.file), {
      target: { files: [new File(['PK'], 'scan.zip', { type: 'application/zip' })] },
    });
    fireEvent.click(within(form).getByRole('button', { name: messages.form.submit }));
    expect(await within(form).findByText(messages.problem.unsupported_type)).toBeTruthy();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('deletes a document after confirming, unlinking it from the profile', async () => {
    api.remove.mockResolvedValue();
    const { onRemoved } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Bukhara water supply contract' }));
    expect(await screen.findByText(messages.removeBody)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: messages.removeConfirm }));
    await waitFor(() => {
      expect(onRemoved).toHaveBeenCalledWith('ev_1');
    });
    expect(api.remove).toHaveBeenCalledWith('ev_1');
  });

  it('lets a member read and download, not upload or delete', async () => {
    api.file.mockResolvedValue({
      url: 'https://storage.pintell.test/ev_1',
      expiresAt: '2026-10-06T10:05:00Z',
    });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderPanel(false);
    expect(screen.getByText(messages.readOnly)).toBeTruthy();
    expect(screen.queryByRole('button', { name: messages.add })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Download Bukhara water supply contract' }));
    await waitFor(() => {
      expect(open).toHaveBeenCalledWith(
        'https://storage.pintell.test/ev_1',
        '_blank',
        'noopener,noreferrer',
      );
    });
    open.mockRestore();
  });
});
