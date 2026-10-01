'use client';

import { Checkbox, Input, Label } from '@pintell/ui';
import { ChevronRightIcon } from 'lucide-react';

import type { TenderQuery } from '@/lib/tenders/filters';

import { DateField } from './date-field';
import { ProjectFilterFields, type ProjectFilterLabels } from './project-filter-fields';

export interface AdvancedMoreLabels {
  more: string;
  deadlineFrom: string;
  deadlineTo: string;
  projectId: string;
  projectIdHint: string;
  hasDocuments: string;
  hasDeadline: string;
  project: ProjectFilterLabels;
}

/** The filters this section holds; any of them set opens it. */
const MORE_KEYS = [
  'deadlineFrom',
  'deadlineTo',
  'projectId',
  'hasDocuments',
  'hasDeadline',
  'hasProject',
  'projectTeamLead',
  'projectAgency',
  'projectStatus',
  'projectAmountMin',
  'projectAmountMax',
] as const satisfies readonly (keyof TenderQuery)[];

/**
 * The narrower filters below the main grid, behind a disclosure: deadline
 * range, project ID, documents and deadline held, and the parent project's
 * lead, agency, status and financing. Closed, its inputs still submit.
 */
export function AdvancedMoreFields({
  id,
  query,
  labels,
  describedBy,
}: {
  id: string;
  query: TenderQuery;
  labels: AdvancedMoreLabels;
  describedBy: string | undefined;
}) {
  const flag = (name: 'hasDocuments' | 'hasDeadline', label: string) => (
    <div className="flex items-center gap-2">
      <Checkbox id={`${id}-${name}`} name={name} defaultChecked={query[name] === true} />
      <Label htmlFor={`${id}-${name}`} className="font-normal">
        {label}
      </Label>
    </div>
  );
  return (
    <details
      open={MORE_KEYS.some((key) => query[key] !== undefined)}
      className="group border-t pt-4"
    >
      <summary className="text-heading focus-visible:ring-ring hover:bg-accent/60 -mx-2 flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-md px-2 py-1 text-sm font-semibold outline-none focus-visible:ring-2 max-sm:min-h-11 [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon
          aria-hidden="true"
          className="text-muted-foreground size-4 transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none"
        />
        {labels.more}
      </summary>
      <div className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <DateField
          id={`${id}-deadlineFrom`}
          name="deadlineFrom"
          label={labels.deadlineFrom}
          defaultValue={query.deadlineFrom}
          describedBy={describedBy}
        />
        <DateField
          id={`${id}-deadlineTo`}
          name="deadlineTo"
          label={labels.deadlineTo}
          defaultValue={query.deadlineTo}
          describedBy={describedBy}
        />
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-projectId`}>{labels.projectId}</Label>
          <Input
            id={`${id}-projectId`}
            name="projectId"
            defaultValue={query.projectId}
            placeholder={labels.projectIdHint}
            autoComplete="off"
            aria-describedby={describedBy}
            className="h-10 max-sm:h-11"
          />
        </div>
        <div className="flex flex-col justify-end gap-2 lg:pb-1">
          {flag('hasDocuments', labels.hasDocuments)}
          {flag('hasDeadline', labels.hasDeadline)}
        </div>
        <ProjectFilterFields
          id={id}
          query={query}
          labels={labels.project}
          describedBy={describedBy}
        />
      </div>
    </details>
  );
}
