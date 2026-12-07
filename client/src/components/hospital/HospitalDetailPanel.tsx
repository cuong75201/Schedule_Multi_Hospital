import { CalendarPlus, Clock3, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router';
import type { Hospital } from '@/response/HospitalResponse';
import type { Department, HospitalPolicy } from '@/response/HospitalDetailResponse';
import type { Service } from '@/response/ServiceResponse';
import { HospitalStatusBadge } from './HospitalDirectoryList';

export type DetailSection<T> = { data: T | null; failed: boolean };

export type HospitalDetails = {
  policy: DetailSection<HospitalPolicy>;
  departments: DetailSection<Department[]>;
  services: DetailSection<Service[]>;
};

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const neutralText = 'font-body text-body-sm text-on-surface-variant';

function SectionMessage({ loading, failed, empty, onRetry }: { loading: boolean; failed?: boolean; empty: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-gutter-sm">
      <p role="status" className={neutralText}>{loading ? 'Đang tải…' : failed ? 'Không tải được dữ liệu.' : empty}</p>
      {!loading && failed && <button type="button" onClick={onRetry} className="min-h-11 rounded-md px-2 font-label text-label-md text-primary hover:underline">Thử lại</button>}
    </div>
  );
}

function bookingLink(hospital: Hospital, serviceId?: string) {
  const params = new URLSearchParams({ hospitalId: hospital.id });
  if (serviceId) params.set('serviceId', serviceId);
  return `/?${params}#booking-hero`;
}

export function HospitalDetailPanel({ hospital, details, onRetry }: { hospital: Hospital; details: HospitalDetails | null; onRetry: () => void }) {
  const departments = details?.departments.data?.filter(department => department.status === 'ACTIVE') ?? [];
  const services = details?.services.data?.filter(service => service.status === 'ACTIVE') ?? [];
  const policy = details?.policy.data;

  return (
    <article id="hospital-detail-panel" aria-labelledby="hospital-detail-name" tabIndex={-1} className="scroll-mt-20 flex flex-col gap-gutter-lg rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg sm:p-gutter-xl">
      <header className="flex flex-col gap-gutter-md border-b border-surface-container pb-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-primary-soft px-3 py-1 font-mono text-mono-md text-on-primary-soft">{hospital.code}</span>
            <HospitalStatusBadge status={hospital.status} />
          </div>
          {hospital.phone && <a href={`tel:${hospital.phone.replace(/[^+\d]/g, '')}`} className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-primary hover:underline"><Phone size={16} aria-hidden="true" />{hospital.phone}</a>}
        </div>
        <h2 id="hospital-detail-name" className="font-headline text-headline-md wrap-break-word">{hospital.name}</h2>
        <div className={`flex flex-wrap gap-x-gutter-lg gap-y-2 ${neutralText}`}>
          <span className="inline-flex items-start gap-1.5"><MapPin size={18} className="shrink-0 text-primary" aria-hidden="true" />{hospital.address ?? 'Chưa cập nhật địa chỉ'}</span>
          <span className="inline-flex items-center gap-1.5"><Clock3 size={18} className="shrink-0 text-primary" aria-hidden="true" />{hospital.timezone}</span>
        </div>
        {hospital.status === 'ACTIVE' && (
          <div className="flex flex-wrap gap-gutter-sm">
            <Link to={bookingLink(hospital)} state={{ bookingHospital: hospital }} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-gutter-md font-label text-label-lg text-on-primary no-underline hover:bg-primary-container"><CalendarPlus size={18} aria-hidden="true" />Đặt lịch tại bệnh viện này</Link>
          </div>
        )}
      </header>

      <section className="grid gap-gutter-sm" aria-labelledby="hospital-policy-title">
        <h3 id="hospital-policy-title" className="font-headline text-title-md">Chính sách đặt lịch &amp; tiếp nhận</h3>
        {policy ? <dl className="grid gap-gutter-sm sm:grid-cols-3">
          {[['Đặt trước tối đa', `${policy.bookingAdvanceDays} ngày`], ['Check-in sớm tối đa', `${policy.checkinEarlyMin} phút`], ['Hạn hủy trước giờ hẹn', `${policy.cancelCutoffMin} phút`]].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-surface-container-low p-gutter-md">
              <dt className="font-label text-label-sm text-on-surface-variant">{label}</dt>
              <dd className="mt-1 font-headline text-title-lg">{value}</dd>
            </div>
          ))}
        </dl> : <SectionMessage loading={!details} failed={details?.policy.failed} empty="Bệnh viện chưa công bố chính sách đặt lịch." onRetry={onRetry} />}
      </section>

      <section className="grid gap-gutter-sm" aria-labelledby="hospital-departments-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="hospital-departments-title" className="font-headline text-title-md">Chuyên khoa tiếp nhận</h3>
          {departments.length > 0 && <span className={neutralText}>{departments.length} chuyên khoa</span>}
        </div>
        {departments.length > 0 ? <ul className="flex flex-wrap gap-2">
          {departments.map(department => <li key={department.id} className="rounded-full bg-primary-soft px-3 py-1.5 font-label text-label-md text-on-primary-soft">{department.name} ({department.code})</li>)}
        </ul> : <SectionMessage loading={!details} failed={details?.departments.failed} empty="Chưa có chuyên khoa đang hoạt động." onRetry={onRetry} />}
      </section>

      <section id="hospital-detail-services" className="scroll-mt-20 grid gap-gutter-sm" aria-labelledby="hospital-services-title">
        <h3 id="hospital-services-title" className="font-headline text-title-md">Dịch vụ khám</h3>
        {services.length > 0 ? <ul className="grid gap-gutter-sm">
          {services.map(service => <li key={service.id} className="flex flex-col justify-between gap-gutter-sm rounded-lg border border-outline-variant p-gutter-md sm:flex-row sm:items-center">
            <div className="min-w-0">
              <h4 className="font-headline text-title-md wrap-break-word">{service.name}</h4>
              <p className={neutralText}>{[departments.find(department => department.id === service.departmentId)?.name, service.durationMin === null ? null : `${service.durationMin} phút`, service.requiresDoctorSelection ? 'Cần chọn bác sĩ' : null].filter(Boolean).join(' · ') || service.code}</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-gutter-sm">
              <span className="font-mono text-mono-md text-primary">{service.price === null ? 'Chưa niêm yết giá' : currency.format(service.price)}</span>
              {hospital.status === 'ACTIVE' && <Link to={bookingLink(hospital, service.id)} state={{ bookingHospital: hospital }} aria-label={`Đặt lịch: ${service.name}`} className="inline-flex min-h-11 items-center rounded-md bg-primary px-3 font-label text-label-md text-on-primary no-underline hover:bg-primary-container">Đặt lịch</Link>}
            </div>
          </li>)}
        </ul> : <SectionMessage loading={!details} failed={details?.services.failed} empty="Chưa có dịch vụ khám đang hoạt động." onRetry={onRetry} />}
      </section>
    </article>
  );
}
