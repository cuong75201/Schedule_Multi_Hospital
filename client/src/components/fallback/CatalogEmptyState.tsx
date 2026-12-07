import { EmptyStateIcon } from './EmptyStateIcon';

interface CatalogEmptyStateProps {
  title: string;
  description: string;
  onRetry: () => void;
  compact?: boolean;
}

export function CatalogEmptyState({ title, description, onRetry, compact = false }: CatalogEmptyStateProps) {
  return (
    <article className={`flex flex-col items-center border border-outline-variant text-center ${compact ? 'gap-gutter-sm rounded-lg bg-surface-container-low p-gutter-lg' : 'mx-auto w-full max-w-lg gap-gutter-md rounded-xl bg-surface-container-lowest p-gutter-xl shadow-sm'}`}>
      <div className={`relative flex items-center justify-center ${compact ? 'size-12' : 'size-14'}`} aria-hidden="true">
        <span className="absolute inset-0 rounded-full border-2 border-primary-soft border-t-primary motion-safe:animate-spin" />
        <span className={`flex items-center justify-center rounded-full bg-primary-soft text-primary ${compact ? 'size-9' : 'size-10'}`}>
          <EmptyStateIcon name="cloudSync" size={compact ? 20 : 22} />
        </span>
      </div>
      <div role="status" aria-live="polite" className={compact ? 'contents' : 'flex flex-col items-center gap-gutter-md'}>
        {!compact && <span className="rounded-full bg-primary-soft px-3 py-0.5 font-label text-label-md text-on-primary-soft">CHƯA CÓ DỮ LIỆU TỪ API</span>}
        <div className={compact ? 'contents' : 'flex flex-col gap-1.5'}>
          <h3 className={`font-headline text-on-surface ${compact ? 'text-title-md' : 'text-title-lg'}`}>{title}</h3>
          <p className={`font-body text-on-surface-variant ${compact ? 'text-body-sm' : 'text-body-md'}`}>{description}</p>
        </div>
      </div>
      <button type="button" onClick={onRetry} className="inline-flex items-center justify-center gap-1.5 rounded-md bg-primary px-gutter-md py-2 font-label text-label-md text-on-primary transition-colors duration-state-change hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        <EmptyStateIcon name="refresh" size={18} />
        <span>Thử tải lại</span>
      </button>
    </article>
  );
}
