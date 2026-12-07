export function ServiceCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex h-full flex-col justify-between gap-gutter-md rounded-lg bg-surface-container-lowest p-gutter-lg">
      <div className="flex flex-col gap-gutter-sm motion-safe:animate-pulse">
        <div className="flex flex-col gap-1">
          <div className="flex h-5 items-center justify-between gap-gutter-sm">
            <div className="h-3 w-1/2 rounded bg-surface-container" />
            <div className="h-4 w-16 shrink-0 rounded bg-surface-container" />
          </div>
          <div className="h-7 w-4/5 rounded bg-surface-container" />
          <div className="flex h-5 items-center gap-1">
            <div className="size-4 shrink-0 rounded bg-surface-container" />
            <div className="h-3 w-3/5 rounded bg-surface-container" />
          </div>
        </div>
        <div className="grid gap-2 py-1">
          <div className="h-3 w-full rounded bg-surface-container" />
          <div className="h-3 w-3/4 rounded bg-surface-container" />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-t border-surface-container pt-gutter-sm">
        <div className="h-3 w-20 rounded bg-surface-container motion-safe:animate-pulse" />
        <div className="h-9 w-20 rounded-md bg-surface-container motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
