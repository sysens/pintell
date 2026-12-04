/** A spreadsheet cell: text, a number, or empty. */
export type Cell = string | number | null;

/** One sheet of a download: its tab name and its rows, the header first. */
export interface Sheet {
  readonly name: string;
  readonly rows: readonly (readonly Cell[])[];
}
