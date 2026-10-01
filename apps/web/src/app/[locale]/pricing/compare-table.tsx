import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@pintell/ui';
import { CheckIcon, MinusIcon } from 'lucide-react';

export interface CompareRow {
  label: string;
  standard: boolean;
  enterprise: boolean;
}

function Mark({ included, labels }: { included: boolean; labels: CompareLabels }) {
  return included ? (
    <span className="text-foreground inline-flex items-center justify-center">
      <CheckIcon aria-hidden="true" className="size-4.5" strokeWidth={2.5} />
      <span className="sr-only">{labels.included}</span>
    </span>
  ) : (
    <span className="text-muted-foreground inline-flex items-center justify-center">
      <MinusIcon aria-hidden="true" className="size-4.5" />
      <span className="sr-only">{labels.notIncluded}</span>
    </span>
  );
}

export interface CompareLabels {
  caption: string;
  feature: string;
  standard: string;
  enterprise: string;
  included: string;
  notIncluded: string;
}

/** Feature-by-feature comparison of the two plans; marks carry text for screen readers. */
export function CompareTable({
  rows,
  labels,
}: {
  rows: readonly CompareRow[];
  labels: CompareLabels;
}) {
  return (
    <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
      <Table>
        <caption className="sr-only">{labels.caption}</caption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-1/2 px-4 sm:px-6">
              {labels.feature}
            </TableHead>
            <TableHead scope="col" className="text-center">
              {labels.standard}
            </TableHead>
            <TableHead scope="col" className="text-center">
              {labels.enterprise}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.label}>
              <th
                scope="row"
                className="text-foreground px-4 py-3.5 text-left align-middle font-medium sm:px-6"
              >
                {row.label}
              </th>
              <TableCell className="text-center">
                <Mark included={row.standard} labels={labels} />
              </TableCell>
              <TableCell className="text-center">
                <Mark included={row.enterprise} labels={labels} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
