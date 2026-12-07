import { Hospital as HospitalIcon } from 'lucide-react';
import { CatalogEmptyState } from '@/components/fallback/CatalogEmptyState';
import { EmptyStateIcon } from '@/components/fallback/EmptyStateIcon';
import { ServiceCardSkeleton } from '@/components/fallback/ServiceCardSkeleton';
import { CatalogViewAllButton } from './CatalogViewAllButton';
import type { Service } from '@/response/ServiceResponse';

interface ServiceCatalogProps {
  services: Service[] | null;
  onPickService: (service: Service) => void;
  onRetry: () => void;
}

const priceFormat = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const emptyDepartments = ['Tất cả khoa', 'Khoa Nội (NOI)', 'Khoa Tim mạch (TIM)', 'Khoa Nhi (NHI)'];

export default function ServiceCatalog({ services, onPickService, onRetry }: ServiceCatalogProps) {
  const isEmpty = services?.length === 0;

  return (
    <section id="services-section" className="py-section-lg bg-surface">
      <div className="max-w-[1240px] mx-auto px-page-margin flex flex-col gap-gutter-lg">
        <div className="flex flex-col justify-between gap-gutter-md md:flex-row md:items-end">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-lg text-on-surface">Danh mục dịch vụ khám</h2>
            <p className="font-body text-body-md text-on-surface-variant">{isEmpty ? 'Tổng hợp toàn bộ dịch vụ khám từ tất cả bệnh viện đối tác trên CarePath — lọc theo chuyên khoa hoặc tìm kiếm nhanh để đặt lịch.' : 'Xem dịch vụ, thời lượng và chi phí khám tại các bệnh viện trên CarePath.'}</p>
          </div>
          {isEmpty && (
            <label className="relative flex w-full shrink-0 items-center md:w-80">
              <span className="sr-only">Tìm dịch vụ khám</span>
              <EmptyStateIcon name="search" size={20} className="absolute left-3 text-on-surface-variant" />
              <input type="search" disabled placeholder="Tìm dịch vụ, bệnh viện, mã khoa..." className="w-full rounded-md border border-outline-variant bg-surface-container-lowest py-2.5 pr-gutter-md pl-10 font-body text-body-md text-on-surface placeholder:text-on-surface-variant" />
            </label>
          )}
        </div>

        {isEmpty ? (
          <>
            <div className="flex flex-wrap items-center gap-gutter-sm" role="group" aria-label="Lọc theo chuyên khoa">
              {emptyDepartments.map((label, index) => (
                <button key={label} type="button" disabled aria-pressed={index === 0} className={`inline-flex items-center gap-1.5 rounded-full px-gutter-md py-2 font-label text-label-md ${index === 0 ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface'}`}>{label}</button>
              ))}
            </div>
            <CatalogEmptyState title="Danh mục dịch vụ khám đang cập nhật" description="Hệ thống chưa nhận được danh sách dịch vụ khám từ các bệnh viện đối tác. Vui lòng thử tải lại sau ít phút." onRetry={onRetry} />
          </>
        ) : (
          <div id="services-grid" aria-busy={services === null} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
            {services === null ? (
              <>
                <span className="sr-only">Đang tải danh sách dịch vụ</span>
                {[0, 1, 2, 3].map(index => <ServiceCardSkeleton key={index} />)}
              </>
            ) : services.map(service => {
              const { hospital } = service;
              const inactive = service.status !== 'ACTIVE' || hospital.status !== 'ACTIVE';

              return (
                <article key={service.id} data-component-id="card-action" data-component-type="card" data-component-variant="action" className="service-card h-full bg-surface-container-lowest rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-sm">
                    <div className="flex flex-wrap items-center justify-between gap-x-gutter-sm gap-y-1">
                      <span className="font-body text-body-sm text-on-surface-variant">{service.durationMin === null ? 'Chưa rõ thời lượng' : `${service.durationMin} phút`}</span>
                      <span className="font-mono text-mono-md text-primary tabular-nums">{service.price === null ? 'Chưa niêm yết giá' : priceFormat.format(service.price)}</span>
                    </div>
                    <h3 className="font-headline text-title-lg text-on-surface wrap-break-word">{service.name}</h3>
                    <div className="inline-flex items-start gap-1 font-body text-body-sm text-secondary">
                      <HospitalIcon size={15} className="shrink-0" aria-hidden="true" />
                      <span>{hospital.name}</span>
                    </div>
                  </div>
                  <footer className="pt-gutter-sm border-t border-surface-container flex flex-wrap items-center justify-between gap-gutter-sm">
                    <span className="font-label text-label-md text-on-surface-variant">{service.code}</span>
                    <button type="button" disabled={inactive} aria-label={`Chọn dịch vụ: ${service.name}`} onClick={() => onPickService(service)} className="px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors duration-state-change disabled:cursor-not-allowed disabled:opacity-60">
                      {inactive ? 'Tạm ngưng' : 'Chọn dịch vụ'}
                    </button>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
        {!!services?.length && <CatalogViewAllButton label="Xem tất cả dịch vụ" to="/service" />}
      </div>
    </section>
  );
}
