'use client';

import type { ConsoleOrganization } from '@pintell/contracts';
import { Button, type ButtonSize } from '@pintell/ui';
import { CircleCheckIcon, CircleXIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';

import { RejectNoteDialog } from './note-dialog';
import { useUpdateOrganization } from './use-organization-mutations';

type Reviewable = Pick<ConsoleOrganization, 'id' | 'name' | 'status'>;

/** Rejection asks for the note the vendor will read; the API refuses a rejection without one. */
function RejectButton({ organization, size }: { organization: Reviewable; size: ButtonSize }) {
  const t = useTranslations('consoleOrganizations.decision');
  const [open, setOpen] = useState(false);
  const reject = useUpdateOrganization(organization.id, (updated) =>
    t('rejected', { name: updated.name }),
  );
  return (
    <>
      <Button
        variant="outline"
        size={size}
        className="text-destructive"
        onClick={() => {
          setOpen(true);
        }}
      >
        <CircleXIcon aria-hidden="true" />
        {t('reject')}
      </Button>
      <RejectNoteDialog
        open={open}
        onOpenChange={setOpen}
        title={t('rejectTitle', { name: organization.name })}
        description={t('rejectBody')}
        pending={reject.isPending}
        onReject={(note, done) => {
          reject.mutate({ status: 'rejected', note }, { onSuccess: done });
        }}
      />
    </>
  );
}

/**
 * Confirm and reject for one organization, each behind its own confirmation. A confirmed
 * organization can still be rejected and a rejected one confirmed (legacy console).
 */
export function DecisionButtons({
  organization,
  size = 'sm',
}: {
  organization: Reviewable;
  size?: ButtonSize;
}) {
  const t = useTranslations('consoleOrganizations.decision');
  const confirm = useUpdateOrganization(organization.id, (updated) =>
    t('confirmed', { name: updated.name }),
  );
  return (
    <div className="flex flex-wrap gap-2">
      {organization.status === 'confirmed' ? null : (
        <ConfirmActionButton
          mutation={confirm}
          variables={{ status: 'confirmed' }}
          variant="success"
          size={size}
          icon={<CircleCheckIcon aria-hidden="true" />}
          label={t('confirm')}
          title={t('confirmTitle', { name: organization.name })}
          description={t('confirmBody')}
        />
      )}
      {organization.status === 'rejected' ? null : (
        <RejectButton organization={organization} size={size} />
      )}
    </div>
  );
}

/** Confirm or reject a vendor organization (L-42 operator review). */
export function DecisionCard({ organization }: { organization: Reviewable }) {
  const t = useTranslations('consoleOrganizations.decision');
  return (
    <SectionCard title={t('title')} description={t('description')}>
      <DecisionButtons organization={organization} />
    </SectionCard>
  );
}
