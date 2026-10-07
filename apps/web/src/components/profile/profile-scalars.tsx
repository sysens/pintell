'use client';

import type { AccountType, ProfileScalarSpec } from '@pintell/contracts';
import { GraduationCapIcon } from 'lucide-react';
import { useMessages, useTranslations } from 'next-intl';

import { DetailSection } from '@/components/market/detail-section';
import { profileAnchor } from '@/lib/profile/anchors';
import { evidenceScalarsFor } from '@/lib/profile/evidence';
import { editorSections, PROFILE_SECTION_IDS } from '@/lib/profile/sections';

import { ProfileField } from './profile-field';
import { ScalarEvidence } from './scalar-evidence';
import { useProfileLabels } from './use-profile-labels';

/**
 * Single declared values in a grid, each with its priority, its hint and,
 * unless the firm's own word settles it, the documents that verify it.
 * `anchorPrefix` keeps the ids unique beside a second capability editor.
 */
export function ScalarGrid({
  specs,
  accountType,
  disabled,
  anchorPrefix = '',
}: {
  specs: readonly ProfileScalarSpec[];
  accountType: AccountType;
  disabled: boolean;
  anchorPrefix?: string;
}) {
  const messages = useMessages();
  const hints: Readonly<Record<string, string>> = messages.webProfile.scalarHint;
  const { scalar, options } = useProfileLabels(accountType);
  const withEvidence = new Set(evidenceScalarsFor(accountType).map((spec) => spec.key));
  return (
    <div className="grid gap-x-5 gap-y-5 @2xl:grid-cols-2">
      {specs.map((spec) => {
        const anchor = `${anchorPrefix}${profileAnchor.scalar(spec.key)}`;
        return (
          <div key={spec.key} id={anchor} className="scroll-mt-24">
            <ProfileField
              base={`scalars.${spec.key}`}
              kind={spec.kind}
              id={`${anchor}-input`}
              label={scalar(spec.key)}
              hint={hints[spec.key]}
              options={options(spec)}
              vocabulary={spec.vocabulary}
              priority={spec.priority}
              disabled={disabled}
            >
              {withEvidence.has(spec.key) ? (
                <ScalarEvidence fieldKey={spec.key} id={`${anchor}-evidence`} disabled={disabled} />
              ) : null}
            </ProfileField>
          </div>
        );
      })}
    </div>
  );
}

/**
 * An expert's single values in one card: degree, experience, certification,
 * licence and the standing declarations of one person.
 */
export function ExpertScalars({ disabled }: { disabled: boolean }) {
  const t = useTranslations('webProfile.expert.scalars');
  const [values] = editorSections('expert');
  return (
    <DetailSection
      id={PROFILE_SECTION_IDS.scalars}
      title={t('title')}
      description={t('hint')}
      icon={<GraduationCapIcon aria-hidden="true" />}
    >
      <ScalarGrid specs={values?.scalars ?? []} accountType="expert" disabled={disabled} />
    </DetailSection>
  );
}
