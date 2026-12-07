import { CatalogEmptyState } from './CatalogEmptyState';
import { EmptyStateIcon } from './EmptyStateIcon';

export function QuickBookingEmptyState({ onRetry }: { onRetry: () => void }) {
  return (
    <article className="flex flex-col gap-gutter-md rounded-xl bg-surface-container-lowest p-gutter-lg shadow-sm">
      <header className="flex items-start justify-between gap-gutter-sm">
        <div>
          <h2 className="font-headline text-headline-sm text-on-surface">Đặt lịch khám nhanh</h2>
          <p className="font-body text-body-sm text-on-surface-variant">Đang chờ đồng bộ dữ liệu bệnh viện &amp; khung giờ</p>
        </div>
        <span role="status" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 font-label text-label-md text-on-primary-soft">
          <span className="size-1.5 rounded-full bg-primary motion-safe:animate-pulse" aria-hidden="true" />
          Đang cập nhật
        </span>
      </header>
      <CatalogEmptyState
        compact
        title="Chưa có dữ liệu từ API"
        description="Danh sách bệnh viện đối tác, chuyên khoa và khung tiếp nhận khả dụng đang được đồng bộ. Vui lòng thử tải lại sau ít phút."
        onRetry={onRetry}
      />
      <button type="button" disabled className="inline-flex w-full cursor-not-allowed items-center justify-center gap-gutter-sm rounded-md border border-outline-variant/40 bg-surface-container-high px-gutter-lg py-3.5 font-label text-label-lg text-on-surface-variant">
        <EmptyStateIcon name="calendarAdd" size={20} />
        Đặt lịch ngay
      </button>
    </article>
  );
}
