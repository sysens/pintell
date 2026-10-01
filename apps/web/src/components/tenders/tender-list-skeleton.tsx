import { Frame, FrameHeader, FramePanel, Skeleton } from '@pintell/ui';

import { Container } from '@/components/layout/container';

/** One placeholder row with the tender row's three columns, so the list does not jump. */
export function TenderRowSkeleton() {
  return (
    <div className="@container/list-card">
      <div className="grid gap-x-6 gap-y-3 p-4 @2xl/list-card:grid-cols-[minmax(0,1fr)_11rem] @4xl/list-card:grid-cols-[minmax(0,1fr)_15rem_11rem]">
        <div className="flex gap-3">
          <Skeleton className="size-10 shrink-0 rounded-md" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3 w-48" />
          </div>
        </div>
        <div className="hidden flex-col gap-2 @4xl/list-card:flex">
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3.5 w-2/3" />
          <Skeleton className="h-3.5 w-4/5" />
        </div>
        <div className="flex items-center justify-between gap-2 @2xl/list-card:flex-col @2xl/list-card:items-end">
          <Skeleton className="h-5.5 w-16 rounded-full" />
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-5 w-28 rounded-sm" />
        </div>
      </div>
    </div>
  );
}

/** The tender list while its server render is on the way: header, figures, search, sidebar, rows. */
export function TenderListSkeleton() {
  return (
    <div className="bg-canvas flex-1" aria-busy="true">
      <div className="bg-background border-b">
        <Container className="flex flex-col gap-5 py-6 lg:py-8">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-72 max-w-full" />
            <Skeleton className="h-4 w-full max-w-2xl" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-20 rounded-lg" />
            ))}
          </div>
        </Container>
      </div>
      <Container className="flex flex-col gap-4 py-6">
        <Skeleton className="h-12 w-full rounded-lg" />
        <div className="grid items-start gap-5 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
          <Skeleton className="hidden h-96 rounded-xl lg:block" />
          <Frame>
            <FrameHeader className="flex-row items-center justify-between">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-8 w-44" />
            </FrameHeader>
            <FramePanel className="divide-y p-0">
              {Array.from({ length: 6 }, (_, index) => (
                <TenderRowSkeleton key={index} />
              ))}
            </FramePanel>
          </Frame>
        </div>
      </Container>
    </div>
  );
}
