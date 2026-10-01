'use client';

import { type AccountType, profileScalarFieldsFor } from '@pintell/contracts';
import { GraduationCapIcon, LandmarkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { DetailSection } from '@/components/market/detail-section';
import { profileAnchor } from '@/lib/profile/anchors';

import { ProfileField } from './profile-field';
import { PROFILE_SECTION_IDS } from './profile-nav';
import { useProfileLabels } from './use-profile-labels';

/**
 * The single declared values of the account's own editor: a company's
 * financial and legal standing, or an expert's qualifications and standing
 * (degree, experience, certification, licence, conflict of interest).
 */
export function ProfileScalars({
  accountType,
  disabled,
}: {
  accountType: AccountType;
  disabled: boolean;
}) {
  const t = useTranslations('webProfile');
  const { scalar, options } = useProfileLabels(accountType);
  const expert = accountType === 'expert';
  const Icon = expert ? GraduationCapIcon : LandmarkIcon;
  return (
    <DetailSection
      id={PROFILE_SECTION_IDS.scalars}
      title={expert ? t('expert.scalars.title') : t('scalars.title')}
      description={expert ? t('expert.scalars.hint') : t('scalars.hint')}
      icon={<Icon aria-hidden="true" />}
    >
      <div className="grid gap-x-5 gap-y-4 @2xl:grid-cols-2">
        {profileScalarFieldsFor(accountType).map((spec) => (
          <div key={spec.key} id={profileAnchor.scalar(spec.key)} className="scroll-mt-24">
            <ProfileField
              base={`scalars.${spec.key}`}
              kind={spec.kind}
              id={`${profileAnchor.scalar(spec.key)}-input`}
              label={scalar(spec.key)}
              hint={spec.key === 'bid_security' ? t('scalars.bidSecurityHint') : undefined}
              options={options(spec)}
              disabled={disabled}
            />
          </div>
        ))}
      </div>
    </DetailSection>
  );
}
