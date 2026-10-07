'use client';

import type { ProfileSection } from '@pintell/contracts';
import {
  AwardIcon,
  BriefcaseIcon,
  ClipboardCheckIcon,
  LandmarkIcon,
  LanguagesIcon,
  type LucideIcon,
  PackageIcon,
  ScaleIcon,
  UsersIcon,
  WalletIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { DetailSection } from '@/components/market/detail-section';
import { editorSections, SECTION_LETTERS } from '@/lib/profile/sections';

import { CollectionEditor } from './collection-editor';
import { ScalarGrid } from './profile-scalars';

const ICONS: Readonly<Record<ProfileSection, LucideIcon>> = {
  legal: LandmarkIcon,
  registrations: ClipboardCheckIcon,
  financials: WalletIcon,
  projects: BriefcaseIcon,
  staff: UsersIcon,
  certificates: AwardIcon,
  integrity: ScaleIcon,
  languages: LanguagesIcon,
  other: PackageIcon,
};

/** A section's heading with its M3 letter ("D. Projects"), as the M3 Notes name it. */
export function useSectionTitle(): (section: ProfileSection) => string {
  const t = useTranslations('enums.profileSection');
  return (section) => {
    const letter = SECTION_LETTERS[section];
    return letter === null ? t(section) : `${letter}. ${t(section)}`;
  };
}

/**
 * The company profile in its M3 sections (A legal … I languages): each holds
 * its single values and its record collections, with every field's priority
 * (required at onboarding, recommended, later) in words. `extras` puts
 * something read-only at the top of a section (the sanctions screening above
 * the integrity declarations it informs).
 */
export function ProfileSections({
  disabled,
  extras = {},
}: {
  disabled: boolean;
  extras?: Partial<Readonly<Record<ProfileSection, ReactNode>>>;
}) {
  const t = useTranslations('webProfile.sections');
  const title = useSectionTitle();
  return (
    <>
      <p className="text-muted-foreground text-xs">{t('legend')}</p>
      {editorSections('company').map((entry) => {
        if (entry.section === null) {
          return null;
        }
        const Icon = ICONS[entry.section];
        return (
          <DetailSection
            key={entry.id}
            id={entry.id}
            title={title(entry.section)}
            description={t(`hint.${entry.section}`)}
            icon={<Icon aria-hidden="true" />}
          >
            <div className="flex flex-col gap-5">
              {extras[entry.section]}
              {entry.scalars.length === 0 ? null : (
                <ScalarGrid specs={entry.scalars} accountType="company" disabled={disabled} />
              )}
              {entry.collections.map((spec) => (
                <CollectionEditor
                  key={spec.entity}
                  spec={spec}
                  accountType="company"
                  disabled={disabled}
                  embedded
                />
              ))}
            </div>
          </DetailSection>
        );
      })}
    </>
  );
}
