import { Building2, CalendarPlus, CheckCircle2, Clock3, MapPin, ShieldCheck, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { DetailSection } from '@/components/hospital/HospitalDetailPanel';
import type { DoctorSchedule } from '@/response/DoctorScheduleResponse';
import type { Department, HospitalPolicy } from '@/response/HospitalDetailResponse';
import type { EffectiveCapacity, ReceptionWindow } from '@/response/ReceptionWindowResponse';
import type { Service } from '@/response/ServiceResponse';
import { ServiceStatusBadge } from './ServiceDirectoryList';

export interface WindowWithCapacity {
  window: ReceptionWindow;
  capacity: EffectiveCapacity | null;
}

export interface DoctorScheduleItem {
  schedule: DoctorSchedule;
  availableForService: boolean | null;
}

export interface ServiceDetails {
  policy: DetailSection<HospitalPolicy>;
  windows: DetailSection<WindowWithCapacity[]>;
  schedules: DetailSection<DoctorScheduleItem[]>;
}

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

const shiftLabels: Record<DoctorSchedule['shift'], string> = {
  MORNING: 'Ca sáng',
  AFTERNOON: 'Ca chiều',
  EVENING: 'Ca tối',
};

function formatTimeRange(startIso: string, endIso: string, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  });
  return `${formatter.format(new Date(startIso))} – ${formatter.format(new Date(endIso))}`;
}

function bookingLink(service: Service, date: string, doctorId?: string) {
  const params = new URLSearchParams({
    hospitalId: service.hospitalId,
    serviceId: service.id,
    date,
  });
  if (doctorId) params.set('doctorId', doctorId);
  return `/?${params}#booking-hero`;
}

function SectionStatus({
  loading,
  failed,
  empty,
  onRetry,
}: {
  loading: boolean;
  failed?: boolean;
  empty: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-gutter-sm">
      <p role="status" className="font-body text-body-sm text-on-surface-variant">
        {loading ? 'Đang tải…' : failed ? 'Không tải được dữ liệu.' : empty}
      </p>
      {!loading && failed && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-11 rounded-md px-2 font-label text-label-md text-primary hover:underline"
        >
          Thử lại
        </button>
      )}
    </div>
  );
}

interface ServiceDetailPanelProps {
  service: Service;
  department?: Department;
  selectedDate: string;
  minDate: string;
  details: ServiceDetails | null;
  onDateChange: (date: string) => void;
  onRetry: () => void;
}

export function ServiceDetailPanel({
  service,
  department,
  selectedDate,
  minDate,
  details,
  onDateChange,
  onRetry,
}: ServiceDetailPanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const policy = details?.policy.data;
  const windows = details?.windows.data ?? [];
  const schedules = details?.schedules.data ?? [];

  const totalCapacity = windows.reduce((sum, item) => sum + item.window.capacity, 0);
  const totalAvailable = windows.reduce(
    (sum, item) => sum + (item.capacity ? item.capacity.available : 0),
    0,
  );
  const hasCapacityData = windows.length > 0 && windows.every((item) => item.capacity !== null);

  const slotLabel = !details
    ? 'Đang tải chỗ trống…'
    : details.windows.failed
      ? 'Chưa rõ chỗ trống'
      : windows.length === 0
        ? 'Chưa mở khung'
        : hasCapacityData
          ? `Còn ${totalAvailable}/${totalCapacity} chỗ`
          : `${windows.length} khung mở`;

  const slotTone =
    !details || details.windows.failed || windows.length === 0
      ? 'bg-surface-container-low text-on-surface-variant'
      : hasCapacityData && totalAvailable === 0
        ? 'bg-error-container text-on-error-container'
        : hasCapacityData && totalAvailable <= 3
          ? 'bg-warning-container text-on-warning-container'
          : 'bg-success-container text-on-success-container';

  const departmentLabel = department
    ? `${department.name} (${department.code})`
    : `Mã dịch vụ: ${service.code}`;

  return (
    <article
      id="service-detail-panel"
      aria-labelledby="service-detail-name"
      tabIndex={-1}
      className="scroll-mt-20 flex flex-col gap-gutter-lg rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg sm:p-gutter-xl"
    >
      <header className="flex flex-col gap-gutter-md border-b border-surface-container pb-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-primary-soft px-3 py-1 font-mono text-mono-md text-on-primary-soft">
              {departmentLabel}
            </span>
            <span
              className={`rounded-full px-3 py-1 font-label text-label-md ${
                service.requiresDoctorSelection
                  ? 'bg-primary-soft text-on-primary-soft'
                  : 'bg-surface-container-low text-on-surface-variant'
              }`}
            >
              {service.requiresDoctorSelection ? 'Cho phép chọn bác sĩ' : 'Phân bổ theo khoa'}
            </span>
            <span className={`rounded-full px-3 py-1 font-label text-label-md ${slotTone}`}>
              {slotLabel}
            </span>
            <ServiceStatusBadge status={service.status} />
          </div>

          <span className="font-mono text-headline-sm text-primary tabular-nums">
            {service.price !== null ? currency.format(service.price) : 'Liên hệ'}
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <h2 id="service-detail-name" className="font-headline text-headline-md text-on-surface wrap-break-word">
            {service.name}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Dịch vụ thuộc {department ? department.name : 'bệnh viện'} tại {service.hospital.name}.{' '}
            {service.requiresDoctorSelection
              ? 'Bệnh nhân có thể chọn bác sĩ phù hợp khi đặt lịch.'
              : 'Hệ thống tự động phân bổ bác sĩ trực theo khoa trong khung giờ tiếp nhận.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-gutter-lg gap-y-2 font-body text-body-sm text-on-surface-variant">
          <span className="inline-flex items-start gap-1.5">
            <MapPin size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              {service.hospital.name} ({service.hospital.code})
              {service.hospital.address ? ` · ${service.hospital.address}` : ''}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 size={18} className="shrink-0 text-primary" aria-hidden="true" />
            <span>
              Thời lượng khám: {service.durationMin ? `${service.durationMin} phút` : 'Theo lượt'}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm pt-1">
          {service.status === 'ACTIVE' && service.hospital.status === 'ACTIVE' && (
            <Link
              to={bookingLink(service, selectedDate)}
              state={{ bookingHospital: service.hospital }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-gutter-lg font-label text-label-lg text-on-primary no-underline transition-colors duration-state-change hover:bg-primary-container"
            >
              <CalendarPlus size={18} aria-hidden="true" />
              Đặt lịch dịch vụ này
            </Link>
          )}
          <Link
            to={`/hospital?hospitalId=${encodeURIComponent(service.hospitalId)}`}
            state={{ selectedHospital: service.hospital }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-outline-variant bg-surface-container-low px-gutter-md font-label text-label-lg text-on-surface no-underline transition-colors duration-state-change hover:bg-surface-container"
          >
            <Building2 size={18} className="text-primary" aria-hidden="true" />
            Xem thông tin bệnh viện
          </Link>
        </div>
      </header>

      <section className="flex flex-col gap-gutter-sm" aria-labelledby="service-specs-title">
        <h3 id="service-specs-title" className="font-headline text-title-md text-on-surface">
          Thông số tiếp nhận dịch vụ
        </h3>
        <dl className="grid grid-cols-1 gap-gutter-md sm:grid-cols-3">
          <div className="flex flex-col gap-1 rounded-lg bg-surface-container-low p-gutter-md">
            <dt className="font-label text-label-sm text-on-surface-variant">Thời lượng tiêu chuẩn</dt>
            <dd className="font-headline text-title-lg text-on-surface">
              {service.durationMin ? `${service.durationMin} phút` : 'Theo thực tế'}
            </dd>
          </div>
          <div className="flex flex-col gap-1 rounded-lg bg-surface-container-low p-gutter-md">
            <dt className="font-label text-label-sm text-on-surface-variant">Phân bổ bác sĩ</dt>
            <dd className="font-headline text-title-lg text-on-surface">
              {service.requiresDoctorSelection ? 'Chọn đích danh' : 'Theo khoa'}
            </dd>
          </div>
          <div className="flex flex-col gap-1 rounded-lg bg-surface-container-low p-gutter-md">
            <dt className="font-label text-label-sm text-on-surface-variant">Chỗ trống ngày chọn</dt>
            <dd className="font-headline text-title-lg text-on-surface tabular-nums">
              {!details
                ? '…'
                : windows.length === 0
                  ? '0 khung mở'
                  : hasCapacityData
                    ? `${totalAvailable} / ${totalCapacity} chỗ`
                    : `${windows.length} khung`}
            </dd>
          </div>
        </dl>
      </section>

      <section className="flex flex-col gap-gutter-sm" aria-labelledby="service-windows-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="service-windows-title" className="font-headline text-title-md text-on-surface">
            Khung giờ tiếp nhận
          </h3>
          <label className="flex items-center gap-2 font-label text-label-md text-on-surface-variant">
            <span>Ngày khám:</span>
            <input
              type="date"
              min={minDate}
              value={selectedDate}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (value && value >= minDate) onDateChange(value);
              }}
              className="rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
            />
          </label>
        </div>

        {windows.length > 0 ? (
          <ul className="grid gap-gutter-sm sm:grid-cols-2">
            {windows.map(({ window: win, capacity }) => {
              const startMs = Date.parse(win.startTime.split('[')[0]);
              const isPast = !Number.isNaN(startMs) && startMs <= nowMs;
              return (
                <li
                  key={win.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border border-outline-variant p-gutter-md ${
                    isPast ? 'bg-surface-container-low opacity-60' : ''
                  }`}
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-mono-md text-primary tabular-nums">
                      {formatTimeRange(win.startTime, win.endTime, service.hospital.timezone)}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Sức chứa: {win.capacity}
                      {capacity && capacity.overbookingLimit > 0
                        ? ` (+${capacity.overbookingLimit} dự phòng)`
                        : ''}
                    </span>
                    <span className="font-label text-label-sm text-primary">
                      {win.doctorId
                        ? `Chọn bác sĩ (#${win.doctorId.slice(0, 8).toUpperCase()})`
                        : 'Phân bổ theo khoa (không cần chọn BS)'}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 font-label text-label-sm tabular-nums ${
                      isPast
                        ? 'bg-surface-container text-on-surface-variant'
                        : capacity && capacity.available === 0
                          ? 'bg-error-container text-on-error-container'
                          : 'bg-success-container text-on-success-container'
                    }`}
                  >
                    {isPast ? 'Đã qua giờ' : capacity ? `Còn ${capacity.available} chỗ` : win.status}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <SectionStatus
            loading={!details}
            failed={details?.windows.failed}
            empty="Chưa có khung giờ tiếp nhận mở cho ngày đã chọn."
            onRetry={onRetry}
          />
        )}
      </section>

      <section className="flex flex-col gap-gutter-sm" aria-labelledby="service-policy-title">
        <h3 id="service-policy-title" className="font-headline text-title-md text-on-surface">
          Quy định tiếp nhận &amp; lưu ý đặt lịch
        </h3>
        {policy ? (
          <ul className="flex flex-col gap-2 font-body text-body-sm text-on-surface-variant">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Có mặt tại quầy tiếp nhận trước giờ hẹn tối đa{' '}
                <strong className="text-on-surface">{policy.checkinEarlyMin} phút</strong> để làm thủ tục check-in.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Cho phép đặt lịch trước tối đa{' '}
                <strong className="text-on-surface">{policy.bookingAdvanceDays} ngày</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Hạn tự hủy hoặc đổi lịch trước giờ hẹn ít nhất{' '}
                <strong className="text-on-surface">{policy.cancelCutoffMin} phút</strong>.
              </span>
            </li>
          </ul>
        ) : (
          <SectionStatus
            loading={!details}
            failed={details?.policy.failed}
            empty="Bệnh viện chưa thiết lập chính sách riêng cho dịch vụ này."
            onRetry={onRetry}
          />
        )}
      </section>

      <section className="flex flex-col gap-gutter-sm" aria-labelledby="service-doctors-title">
        <div className="flex items-center justify-between gap-2">
          <h3 id="service-doctors-title" className="font-headline text-title-md text-on-surface">
            Lịch trực bác sĩ theo khoa
          </h3>
          {schedules.length > 0 && (
            <span className="font-body text-body-sm text-on-surface-variant">
              {schedules.length} ca trực
            </span>
          )}
        </div>

        {schedules.length > 0 ? (
          <ul className="flex flex-col gap-gutter-sm">
            {schedules.map(({ schedule, availableForService }) => {
              const isLeave = schedule.status === 'LEAVE';
              const shortId = schedule.doctorId.slice(0, 8).toUpperCase();
              const canBookDoctor =
                !isLeave &&
                service.status === 'ACTIVE' &&
                service.requiresDoctorSelection &&
                availableForService !== false;

              return (
                <li
                  key={schedule.id}
                  className="flex flex-col justify-between gap-gutter-md rounded-lg border border-outline-variant p-gutter-md sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-gutter-md">
                    <span
                      className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"
                      aria-hidden="true"
                    >
                      <UserRound size={22} />
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-headline text-title-md text-on-surface">
                          Bác sĩ #{shortId}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-label text-label-sm ${
                            isLeave
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-success-container text-on-success-container'
                          }`}
                        >
                          {isLeave ? 'Nghỉ phép' : 'Đang trực'}
                        </span>
                        {availableForService && !isLeave && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 font-label text-label-sm text-on-primary-soft">
                            <ShieldCheck size={13} aria-hidden="true" />
                            Khả dụng cho dịch vụ
                          </span>
                        )}
                      </div>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {department ? department.name : 'Theo bệnh viện'} · {shiftLabels[schedule.shift]}
                      </span>
                      <span className="font-mono text-mono-sm text-primary tabular-nums">
                        {formatTimeRange(
                          schedule.startTime,
                          schedule.endTime,
                          service.hospital.timezone,
                        )}
                      </span>
                    </div>
                  </div>

                  {isLeave ? (
                    <span className="shrink-0 font-body text-body-sm text-warning">
                      Tạm nghỉ ca hôm nay
                    </span>
                  ) : canBookDoctor ? (
                    <Link
                      to={bookingLink(service, selectedDate, schedule.doctorId)}
                      state={{ bookingHospital: service.hospital }}
                      className="self-start shrink-0 rounded-md bg-primary px-3 py-2 font-label text-label-md text-on-primary no-underline transition-colors duration-state-change hover:bg-primary-container sm:self-center"
                    >
                      Đặt lịch với bác sĩ
                    </Link>
                  ) : (
                    <span className="shrink-0 font-body text-body-sm text-on-surface-variant">
                      {service.requiresDoctorSelection ? 'Chưa gắn dịch vụ' : 'Phân bổ theo khoa'}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <SectionStatus
            loading={!details}
            failed={details?.schedules.failed}
            empty="Chưa có lịch trực bác sĩ cho chuyên khoa này vào ngày đã chọn."
            onRetry={onRetry}
          />
        )}
      </section>
    </article>
  );
}
