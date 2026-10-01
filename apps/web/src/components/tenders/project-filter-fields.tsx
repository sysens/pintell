'use client';

import { Checkbox, Input, Label } from '@pintell/ui';

import { PROJECT_STATUSES } from '@/lib/tenders/advanced-form';
import type { TenderQuery } from '@/lib/tenders/filters';

export interface ProjectFilterLabels {
  title: string;
  teamLead: string;
  teamLeadHint: string;
  agency: string;
  status: string;
  statusAny: string;
  /** Upstream status name → its translation. */
  statuses: Readonly<Record<(typeof PROJECT_STATUSES)[number], string>>;
  amountMin: string;
  amountMax: string;
  hasProject: string;
}

const selectClass =
  'border-input bg-background focus-visible:ring-ring h-9 rounded-md border px-3 text-sm outline-none focus-visible:ring-2';

/**
 * The parent-project half of the advanced panel (legacy `project_*`): team
 * lead, agency, status and financing, which only match mirrored projects.
 */
export function ProjectFilterFields({
  id,
  query,
  labels,
  describedBy,
}: {
  id: string;
  query: TenderQuery;
  labels: ProjectFilterLabels;
  describedBy: string | undefined;
}) {
  const field = (name: keyof TenderQuery, label: string, value: string | undefined, hint = '') => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-${name}`}>{label}</Label>
      <Input
        id={`${id}-${name}`}
        name={name}
        defaultValue={value}
        placeholder={hint}
        autoComplete="off"
        inputMode={name.startsWith('projectAmount') ? 'numeric' : undefined}
        aria-describedby={describedBy}
      />
    </div>
  );
  return (
    <fieldset className="border-t pt-4 sm:col-span-2 lg:col-span-4">
      <legend className="text-heading pb-3 text-sm font-bold">{labels.title}</legend>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {field('projectTeamLead', labels.teamLead, query.projectTeamLead, labels.teamLeadHint)}
        {field('projectAgency', labels.agency, query.projectAgency)}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-projectStatus`}>{labels.status}</Label>
          <select
            id={`${id}-projectStatus`}
            name="projectStatus"
            defaultValue={query.projectStatus ?? ''}
            className={selectClass}
          >
            <option value="">{labels.statusAny}</option>
            {PROJECT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {labels.statuses[status]}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {field('projectAmountMin', labels.amountMin, query.projectAmountMin?.toString())}
          {field('projectAmountMax', labels.amountMax, query.projectAmountMax?.toString())}
        </div>
        <div className="flex items-center gap-2 sm:col-span-2">
          <Checkbox
            id={`${id}-hasProject`}
            name="hasProject"
            defaultChecked={query.hasProject === true}
          />
          <Label htmlFor={`${id}-hasProject`} className="font-normal">
            {labels.hasProject}
          </Label>
        </div>
      </div>
    </fieldset>
  );
}
