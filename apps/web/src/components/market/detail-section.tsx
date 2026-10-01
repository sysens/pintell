import { useId, type ReactNode } from 'react';

import { PanelFrame } from '@/components/tender-detail/panel-frame';

export interface DetailSectionProps {
  title: ReactNode;
  /** A line under the title saying what the section holds. */
  description?: ReactNode;
  headingLevel?: 2 | 3;
  /** A lucide icon before the title. */
  icon?: ReactNode;
  /** Controls at the right end of the title bar (a filter, "view all"). */
  action?: ReactNode;
  /** No body padding, for lists and tables that draw their own rows. */
  flush?: boolean;
  /** Anchor id, for links into the section. */
  id?: string;
  className?: string;
  children: ReactNode;
}

/**
 * One section of a company, team-lead or expert page: the tender page's
 * `PanelFrame` (a ReUI Frame, title on the muted band, content on the white
 * panel), always named by its heading, so every record page reads alike.
 */
export function DetailSection({ id, ...props }: DetailSectionProps) {
  const generated = useId();
  return <PanelFrame id={id ?? `section-${generated.replace(/[^a-zA-Z0-9-]/g, '')}`} {...props} />;
}
