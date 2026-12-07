import { MapPin } from 'lucide-react';
import { CatalogEmptyState } from '@/components/fallback/CatalogEmptyState';
import { HospitalCardSkeleton } from '@/components/fallback/HospitalCardSkeleton';
import { CatalogViewAllButton } from './CatalogViewAllButton';
import type { Hospital } from '@/response/HospitalResponse';

interface HospitalSelectorProps {
  hospitals: Hospital[] | null;
  selectedHospital: string | null;
  onSelectHospital: (id: string) => void;
  onRetry: () => void;
}

export default function HospitalSelector({ hospitals, selectedHospital, onSelectHospital, onRetry }: HospitalSelectorProps) {
  const selectHospital = (id: string) => {
    onSelectHospital(id);
    const bookingField = document.getElementById('booking-hospital');
    bookingField?.focus({ preventScroll: true });
    bookingField?.scrollIntoView({ block: 'center' });
  };

  return (
    <section id="hospitals-section" className="py-section-lg bg-surface border-b border-surface-container">
      <div className="max-w-310 mx-auto px-page-margin flex flex-col gap-gutter-lg">
        <div className="flex flex-col justify-between gap-gutter-md md:flex-row md:items-end">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-lg text-on-surface">{hospitals?.length === 0 ? 'Chọn bệnh viện đối tác để đặt lịch' : 'Chọn bệnh viện để đặt lịch'}</h2>
            <p className="font-body text-body-md text-on-surface-variant" data-design-text-token="body-md">
              Chọn bệnh viện liên kết phù hợp để xem chuyên khoa, dịch vụ và khung tiếp nhận tương ứng.
            </p>
          </div>
          {hospitals?.length === 0 && <span className="shrink-0 font-body text-body-sm text-on-surface-variant">Đang đồng bộ từ API</span>}
        </div>

        {hospitals?.length === 0 ? (
          <CatalogEmptyState title="Danh sách bệnh viện đối tác đang cập nhật" description="Hệ thống chưa nhận được danh sách bệnh viện liên kết từ máy chủ. Vui lòng thử tải lại sau ít phút." onRetry={onRetry} />
        ) : (
        <div id="hospitals-grid" aria-busy={hospitals === null} className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
          {hospitals === null ? (
            <>
              <span className="sr-only">Đang tải danh sách bệnh viện</span>
              {[0, 1, 2].map(index => <HospitalCardSkeleton key={index} />)}
            </>
          ) : hospitals.map(({ id, code, name, address, phone, status }) => {
            const isSelected = selectedHospital === id;
            return (
              <article key={id} data-hospital-code={code} className={`hospital-card h-full bg-surface-container-lowest rounded-xl p-gutter-lg border flex flex-col justify-between gap-gutter-md ${isSelected ? 'border-primary ring-1 ring-primary' : 'border-outline-variant'}`}>
                <div className="flex flex-col gap-gutter-sm">
                  <header className="flex items-center justify-between gap-gutter-sm">
                    <span className={`font-mono text-mono-sm px-2.5 py-1 rounded-md ${isSelected ? 'bg-primary-soft text-on-primary-soft' : 'bg-surface-container-low text-on-surface'}`}>{code}</span>
                  </header>
                  <h3 className="font-headline text-title-lg text-on-surface">{name}</h3>
                  <div className="flex flex-col gap-1.5 font-body text-body-sm text-on-surface-variant">
                    <span className="inline-flex items-start gap-1.5">
                      <MapPin size={18} className="shrink-0 text-primary" aria-hidden="true" />
                      <span>{address ?? 'Chưa cập nhật địa chỉ'}</span>
                    </span>
                  </div>
                </div>
                <footer className="pt-gutter-sm border-t border-surface-container flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">{phone ?? 'Chưa có số liên hệ'}</span>
                  <button
                    type="button"
                    onClick={() => selectHospital(id)}
                    disabled={status !== 'ACTIVE'}
                    aria-label={`Chọn ${name} để đặt lịch`}
                    aria-pressed={isSelected}
                    className={`hospital-select-btn px-gutter-md py-2 rounded-md border font-label text-label-md transition-colors duration-state-change ${isSelected ? 'border-primary bg-primary text-on-primary hover:bg-primary-container' : 'border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container'}`}
                  >
                    {status !== 'ACTIVE' ? 'Tạm ngưng' : isSelected ? 'Đang chọn' : 'Chọn đặt lịch'}
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
        )}
        {!!hospitals?.length && <CatalogViewAllButton label="Xem tất cả bệnh viện" to="/hospital" />}
      </div>
    </section>
  );
}
