'use client';

import { isCanonicalKey, type MissingInput, type UnknownReason } from '@pintell/contracts';
import { CircleHelpIcon, UserRoundPenIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { profileAnchor } from '@/lib/profile/anchors';
import { routes } from '@/lib/routes';

const ENTITIES = [
  'contracts',
  'turnover',
  'registrations',
  'staff',
  'experts',
  'certificates',
  'equipment',
  'conflict_sources',
] as const;
type KnownEntity = (typeof ENTITIES)[number];

function isKnownEntity(entity: string): entity is KnownEntity {
  return (ENTITIES as readonly string[]).includes(entity);
}

/**
 * Why a verdict is `unknown` and exactly what would settle it, each item a
 * link to the profile field that supplies it. The profile's own vocabulary is
 * used where there is one, so the vendor finds the same words on both pages.
 */
export function MissingInputs({
  reason,
  missing,
}: {
  reason: UnknownReason | null;
  missing: readonly MissingInput[];
}) {
  const t = useTranslations('webCompliance.missing');
  const reasons = useTranslations('enums.unknownReason');
  const keys = useTranslations('enums.requirementKey');

  function entityName(entity: string, fallback: string): string {
    return isKnownEntity(entity) ? t(`entity.${entity}`) : fallback;
  }

  function describe(input: MissingInput): string {
    switch (input.kind) {
      case 'scalar': {
        const name = isCanonicalKey(input.key) ? keys(input.key) : input.label;
        return input.unit === null
          ? t('scalar', { name })
          : t('scalarUnit', { name, unit: input.unit });
      }
      case 'collection':
        return t('collection', { name: entityName(input.entity, input.label) });
      case 'record_field':
        return t('recordField', {
          field: input.label,
          name: entityName(input.entity, input.entity),
        });
      case 'evidence':
        return input.scope === 'scalar'
          ? t('evidenceScalar', {
              name: isCanonicalKey(input.subject) ? keys(input.subject) : input.label,
            })
          : t('evidenceRecords', {
              count: input.records,
              name: entityName(input.subject, input.subject),
            });
    }
  }

  function anchorOf(input: MissingInput): string {
    switch (input.kind) {
      case 'scalar':
        return profileAnchor.scalar(input.key);
      case 'evidence':
        return input.scope === 'scalar'
          ? profileAnchor.scalar(input.subject)
          : profileAnchor.collection(input.subject);
      case 'collection':
      case 'record_field':
        return profileAnchor.collection(input.entity);
    }
  }

  return (
    <div className="border-warning/30 bg-warning/5 flex flex-col gap-1.5 rounded-md border px-3 py-2.5 text-xs">
      {reason === null ? null : (
        <p className="text-warning-foreground flex items-start gap-1.5 font-semibold">
          <CircleHelpIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          {reasons(reason)}
        </p>
      )}
      {missing.length > 0 ? (
        <>
          <p>{t('lead')}</p>
          <ul className="flex flex-col gap-1">
            {missing.map((input, index) => (
              <li key={index}>
                <Link
                  href={`${routes.profile}#${anchorOf(input)}`}
                  className="text-link focus-visible:ring-ring inline-flex items-center gap-1 rounded-sm font-semibold outline-none hover:underline focus-visible:ring-2 max-sm:min-h-11"
                >
                  <UserRoundPenIcon aria-hidden="true" className="size-3" />
                  {describe(input)}
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
