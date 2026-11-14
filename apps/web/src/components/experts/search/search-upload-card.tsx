import { cn } from '@pintell/ui';
import { UserSearchIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { SearchUploadForm } from './search-upload-form';

/**
 * Where a member starts an expert search: what it does in a sentence, and the
 * upload. Shown on the profile and on the searches page; `footer` is where
 * each of them links onwards.
 */
export function SearchUploadCard({
  title,
  lead,
  footer,
  className,
}: {
  title: string;
  /** Left out where the page around the card already says it. */
  lead?: string;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        'bg-card text-card-foreground flex flex-col gap-4 rounded-lg border p-4 sm:p-5',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-md">
          <UserSearchIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-heading text-base leading-snug font-bold">{title}</h2>
          {lead === undefined ? null : (
            <p className="text-muted-foreground max-w-prose text-sm">{lead}</p>
          )}
        </div>
      </div>
      <SearchUploadForm />
      {footer === undefined ? null : <div className="text-sm">{footer}</div>}
    </section>
  );
}
