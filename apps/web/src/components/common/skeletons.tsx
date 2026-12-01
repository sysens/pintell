import { Skeleton } from '@pintell/ui';

import { Container } from '@/components/layout/container';

/** Placeholder with the geometry of a tender row, so the list does not jump when it arrives. */
export function RowSkeleton() {
  return (
    <div className="bg-card shadow-card flex gap-4 rounded-md border p-4">
      <Skeleton className="size-12 shrink-0" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-3 w-3/5" />
        <Skeleton className="h-3 w-2/5" />
      </div>
      <div className="hidden w-56 flex-col gap-2 border-l pl-4 sm:flex">
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-3 w-3/5" />
      </div>
      <div className="hidden w-40 flex-col items-end gap-2 sm:flex">
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-3 w-24" />
      </div>
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, index) => (
        <RowSkeleton key={index} />
      ))}
    </div>
  );
}

/** Page title and lead placeholder. */
export function HeaderSkeleton() {
  return (
    <div className="flex flex-col gap-2 pb-4">
      <Skeleton className="h-7 w-64" />
      <Skeleton className="h-4 w-full max-w-2xl" />
    </div>
  );
}

/** A list page: header, search bar, facet sidebar and rows. */
export function ListPageSkeleton({ withSidebar = true }: { withSidebar?: boolean }) {
  return (
    <div className="bg-canvas flex-1" aria-busy="true">
      <Container className="flex flex-col gap-5 py-6">
        <HeaderSkeleton />
        <Skeleton className="h-12 w-full" />
        <div
          className={
            withSidebar ? 'grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]' : 'flex flex-col'
          }
        >
          {withSidebar ? <Skeleton className="hidden h-96 lg:block" /> : null}
          <ListSkeleton />
        </div>
      </Container>
    </div>
  );
}

/** A detail page: header band, then a main column and a side column of cards. */
export function DetailPageSkeleton() {
  return (
    <div className="flex-1" aria-busy="true">
      <div className="bg-background border-b">
        <Container className="flex flex-col gap-3 py-6">
          <Skeleton className="h-3 w-48" />
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </Container>
      </div>
      <div className="bg-canvas">
        <Container className="grid grid-cols-1 gap-5 py-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex flex-col gap-5">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
          <div className="flex flex-col gap-5">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        </Container>
      </div>
    </div>
  );
}

/** A text page (about, pricing, legal). */
export function ContentPageSkeleton() {
  return (
    <div className="bg-canvas flex-1" aria-busy="true">
      <Container className="flex flex-col gap-4 py-8">
        <HeaderSkeleton />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </Container>
    </div>
  );
}
