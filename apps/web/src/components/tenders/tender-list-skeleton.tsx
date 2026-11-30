import { Frame, FrameHeader, FramePanel, Skeleton } from '@pintell/ui';

import { Container } from '@/components/layout/container';

/** One placeholder row in the ledger row's columns (mark, tender, details, deadline), so the list does not jump. */
export function TenderRowSkeleton() {
  return (
    <div className="@container">
      <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 gap-y-2.5 px-4 py-3.5 @4xl:grid-cols-[2.5rem_minmax(0,1fr)_13rem_11.5rem] @4xl:gap-x-5">
        <Skeleton className="size-10 rounded-md" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-56 max-w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-3 w-64 max-w-full" />
        </div>
        <div className="col-start-2 flex flex-col gap-2 @4xl:col-start-3 @4xl:row-start-1">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3.5 w-40 max-w-full" />
        </div>
        <div className="col-start-2 flex flex-col gap-2 @4xl:col-start-4 @4xl:row-start-1 @4xl:items-end">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-36" />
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
              <Skeleton key={index} className="h-20 rounded-none" />
            ))}
          </div>
        </Container>
      </div>
      <Container className="flex flex-col gap-4 py-6">
        <Skeleton className="h-12 w-full rounded-full" />
        <div className="grid items-start gap-5 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
          <Skeleton className="hidden h-96 rounded-none lg:block" />
          <Frame>
            <FrameHeader className="flex-row items-center justify-between">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-8 w-44" />
            </FrameHeader>
            <FramePanel className="divide-y p-0">
              <div className="border-heading h-9 border-b" />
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
