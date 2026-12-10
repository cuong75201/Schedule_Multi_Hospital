import { Building2, ChevronRight, SearchX } from 'lucide-react';
import { ServiceCardSkeleton } from '@/components/fallback/ServiceCardSkeleton';
import type { Department } from '@/response/HospitalDetailResponse';
import type { Service } from '@/response/ServiceResponse';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export function ServiceStatusBadge({ status }: { status: Service['status'] }) {
  if (status === 'ACTIVE') return null;
  const labels = {
    ACTIVE: 'Đang hoạt động',
    INACTIVE: 'Ngừng hoạt động',
    SUSPENDED: 'Tạm ngưng',
  };
  return (
    <span className="rounded-full bg-surface-container px-2 py-0.5 font-label text-label-sm text-on-surface-variant">
      {labels[status]}
    </span>
  );
}

interface ServiceDirectoryListProps {
  services: Service[];
  selectedId?: string;
  departmentById: Record<string, Department>;
  loading: boolean;
  failed: boolean;
  filtered: boolean;
  onSelect: (id: string) => void;
  onRetry: () => void;
  onReset: () => void;
}

export function ServiceDirectoryList({
  services,
  selectedId,
  departmentById,
  loading,
  failed,
  filtered,
  onSelect,
  onRetry,
  onReset,
}: ServiceDirectoryListProps) {
  if (loading) {
    return (
      <div aria-busy="true" className="grid gap-gutter-sm">
        <span className="sr-only" role="status">
          Đang tải danh sách dịch vụ
        </span>
        {[0, 1, 2, 3].map((index) => (
          <ServiceCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (filtered && !failed && services.length === 0) {
    return (
      <div className="mx-auto flex min-h-64 w-full max-w-4xl flex-col items-center justify-center gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest px-gutter-lg py-gutter-xl text-center">
        <span
          className="grid size-16 place-items-center rounded-full bg-primary-soft text-primary"
          aria-hidden="true"
        >
          <SearchX size={36} strokeWidth={1.75} />
        </span>
        <div className="flex flex-col gap-1">
          <p role="status" className="font-headline text-headline-sm sm:text-headline-md">
            Không tìm thấy dịch vụ phù hợp
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            Thử thay đổi từ khóa, bệnh viện hoặc chọn lại chuyên khoa.
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="min-h-11 rounded-md border border-outline-variant px-gutter-md font-label text-label-lg text-primary hover:bg-surface-container-low"
        >
          Đặt lại bộ lọc
        </button>
      </div>
    );
  }

  if (failed || services.length === 0) {
    return (
      <div className="mx-auto flex min-h-64 w-full max-w-4xl flex-col items-center justify-center gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest px-gutter-lg py-gutter-xl text-center">
        <span
          className="grid size-16 place-items-center rounded-full bg-surface-container-low text-on-surface-variant"
          aria-hidden="true"
        >
          <SearchX size={36} strokeWidth={1.75} />
        </span>
        <p role="status" className="font-headline text-title-md">
          {failed ? 'Không tải được danh sách dịch vụ' : 'Chưa có dịch vụ để hiển thị'}
        </p>
        {failed && (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-11 rounded-md px-3 font-label text-label-md text-primary hover:underline"
          >
            Thử tải lại
          </button>
        )}
      </div>
    );
  }

  return (
    <ul aria-label="Danh sách dịch vụ khám" className="flex flex-col gap-gutter-sm">
      {services.map((service) => {
        const selected = service.id === selectedId;
        const department = service.departmentId ? departmentById[service.departmentId] : undefined;
        const badgeCode = department?.code ?? service.code;
        const durationText = service.durationMin ? `${service.durationMin}p` : 'Theo lượt';

        return (
          <li key={service.id}>
            <button
              type="button"
              aria-pressed={selected}
              aria-controls="service-detail-panel"
              onClick={() => onSelect(service.id)}
              className={`flex w-full items-start justify-between gap-gutter-sm rounded-xl border bg-surface-container-lowest p-gutter-md text-left transition-all duration-state-change ${
                selected
                  ? 'border-primary ring-2 ring-primary-soft'
                  : 'border-outline-variant hover:bg-surface-container-low'
              }`}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-mono-sm ${
                      selected
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container-low text-on-surface'
                    }`}
                  >
                    {badgeCode} · {durationText}
                  </span>
                  <span className="font-mono text-mono-md text-primary tabular-nums">
                    {service.price !== null ? currency.format(service.price) : 'Liên hệ'}
                  </span>
                </span>

                <span className="font-headline text-title-md text-on-surface wrap-break-word">
                  {service.name}
                </span>

                <span className="inline-flex items-center gap-1.5 font-body text-body-sm text-secondary">
                  <Building2 size={15} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {service.hospital.name} ({service.hospital.code})
                  </span>
                </span>

                <span className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span
                    className={`rounded-full px-2 py-0.5 font-label text-label-sm ${
                      service.requiresDoctorSelection
                        ? 'bg-primary-soft text-on-primary-soft'
                        : 'bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    {service.requiresDoctorSelection ? 'Cho phép chọn bác sĩ' : 'Phân bổ theo khoa'}
                  </span>
                  {department && (
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {department.name}
                    </span>
                  )}
                  <ServiceStatusBadge status={service.status} />
                </span>
              </span>

              <ChevronRight
                size={20}
                className={`mt-1 shrink-0 ${selected ? 'text-primary' : 'text-on-surface-variant'}`}
                aria-hidden="true"
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
