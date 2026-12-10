import { ChevronRight, MapPin, SearchX } from 'lucide-react';
import { HospitalCardSkeleton } from '@/components/fallback/HospitalCardSkeleton';
import type { Hospital } from '@/response/HospitalResponse';

export function HospitalStatusBadge({ status }: { status: Hospital['status'] }) {
  const labels = { ACTIVE: 'Đang hoạt động', INACTIVE: 'Ngừng hoạt động', SUSPENDED: 'Tạm ngưng' };
  return <span className={`rounded-full px-2 py-0.5 font-label text-label-sm ${status === 'ACTIVE' ? 'bg-success-container text-on-success-container' : 'bg-surface-container text-on-surface-variant'}`}>{labels[status]}</span>;
}

interface Props {
  hospitals: Hospital[];
  selectedId?: string;
  loading: boolean;
  failed: boolean;
  filtered: boolean;
  onSelect: (id: string) => void;
  onRetry: () => void;
  onReset: () => void;
}

export function HospitalDirectoryList({ hospitals, selectedId, loading, failed, filtered, onSelect, onRetry, onReset }: Props) {
  if (loading) return <div aria-busy="true" className="grid gap-gutter-sm"><span className="sr-only" role="status">Đang tải bệnh viện</span>{[0, 1, 2].map(index => <HospitalCardSkeleton key={index} />)}</div>;

  if (filtered && !failed && hospitals.length === 0) return (
    <div className="mx-auto flex min-h-64 w-full max-w-4xl flex-col items-center justify-center gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest px-gutter-lg py-gutter-xl text-center">
      <span className="grid size-16 place-items-center rounded-full bg-primary-soft text-primary" aria-hidden="true">
        <SearchX size={36} strokeWidth={1.75} />
      </span>
      <p role="status" className="font-headline text-headline-sm sm:text-headline-md">Không tìm thấy bệnh viện phù hợp</p>
      <button type="button" onClick={onReset} className="min-h-11 rounded-md border border-outline-variant px-gutter-md font-label text-label-lg text-primary hover:bg-surface-container-low">Đặt lại bộ lọc</button>
    </div>
  );

  if (failed || hospitals.length === 0) return (
    <div className="mx-auto flex min-h-64 w-full max-w-4xl flex-col items-center justify-center gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest px-gutter-lg py-gutter-xl text-center">
      <span className="grid size-16 place-items-center rounded-full bg-surface-container-low text-on-surface-variant" aria-hidden="true">
        <SearchX size={36} strokeWidth={1.75} />
      </span>
      <p role="status" className="font-headline text-headline-sm sm:text-headline-md">{failed ? 'Không tải được danh sách bệnh viện' : 'Chưa có bệnh viện để hiển thị'}</p>
      {failed && <button type="button" onClick={onRetry} className="min-h-11 rounded-md border border-outline-variant px-gutter-md font-label text-label-lg text-primary hover:bg-surface-container-low">Thử tải lại</button>}
    </div>
  );

  return (
    <ul aria-label="Danh sách bệnh viện" className="flex flex-col gap-gutter-sm">
      {hospitals.map(hospital => {
        const selected = hospital.id === selectedId;
        return (
          <li key={hospital.id}>
            <button type="button" aria-pressed={selected} aria-controls="hospital-detail-panel" onClick={() => onSelect(hospital.id)} className={`flex w-full items-start justify-between gap-gutter-sm rounded-xl border bg-surface-container-lowest p-gutter-md text-left transition-colors ${selected ? 'border-primary ring-2 ring-primary-soft' : 'border-outline-variant hover:bg-surface-container-low'}`}>
              <span className="grid min-w-0 gap-1.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-md px-2 py-0.5 font-mono text-mono-sm ${selected ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface'}`}>{hospital.code}</span>
                  <HospitalStatusBadge status={hospital.status} />
                </span>
                <span className="font-headline text-title-md wrap-break-word">{hospital.name}</span>
                <span className="inline-flex items-start gap-1.5 font-body text-body-sm text-on-surface-variant">
                  <MapPin size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                  {hospital.address ?? 'Chưa cập nhật địa chỉ'}
                </span>
              </span>
              <ChevronRight size={20} className={`mt-1 shrink-0 ${selected ? 'text-primary' : 'text-on-surface-variant'}`} aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
