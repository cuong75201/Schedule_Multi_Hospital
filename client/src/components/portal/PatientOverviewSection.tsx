import { Building2, CalendarPlus, ListChecks, QrCode, UserCircle } from 'lucide-react';
import { Link } from 'react-router';
import type { Appointment } from '@/response/AppointmentResponse';
import type { AboutMeResponse } from '@/response/AuthResponse';
import type { Hospital } from '@/response/HospitalResponse';
import type { Service } from '@/response/ServiceResponse';

interface PatientOverviewSectionProps {
  user: AboutMeResponse;
  appointments: Appointment[] | null;
  hospitalById: Record<string, Hospital>;
  serviceById: Record<string, Service>;
}

function formatDate(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(new Date(iso.split('[')[0]));
}

function formatDateTime(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hourCycle: 'h23',
    timeZone,
  }).format(new Date(iso.split('[')[0]));
}

export function PatientOverviewSection({
  user,
  appointments,
  hospitalById,
  serviceById,
}: PatientOverviewSectionProps) {
  const list = appointments ?? [];
  const bookedCount = list.filter((item) => item.status === 'BOOKED').length;
  const waitingCount = list.filter(
    (item) => item.status === 'WAITING' || item.status === 'CHECKED_IN' || item.status === 'IN_PROGRESS',
  ).length;
  const completedCount = list.filter((item) => item.status === 'COMPLETED').length;
  const upcomingCount = bookedCount + waitingCount;

  const activeTicket =
    list.find((item) => item.status === 'IN_PROGRESS') ??
    list.find((item) => item.status === 'WAITING') ??
    list.find((item) => item.status === 'CHECKED_IN') ??
    list.find((item) => item.status === 'BOOKED') ??
    null;

  const ticketHospital = activeTicket ? hospitalById[activeTicket.hospitalId] : undefined;
  const ticketService = activeTicket ? serviceById[activeTicket.serviceId] : undefined;

  return (
    <section id="patient-overview" className="bg-surface-container-low py-section">
      <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-start gap-gutter-xl px-page-margin lg:grid-cols-12">
        <div className="flex flex-col gap-gutter-lg lg:col-span-7">
          <div className="flex flex-col gap-gutter-sm">
            <div className="inline-flex items-center gap-gutter-sm self-start rounded-full bg-primary-soft px-3 py-1 text-on-primary-soft">
              <UserCircle size={16} aria-hidden="true" />
              <span className="font-label text-label-md">
                {user.accountType} · {user.username}
              </span>
            </div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Xin chào, {user.username}
            </h1>
            <p className="max-w-prose font-body text-body-lg text-on-surface-variant">
              Theo dõi lịch hẹn đã đặt, tự check-in trực tuyến hoặc đổi khung giờ tại các bệnh viện đối tác trên CarePath.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-3">
            <div className="flex flex-col gap-1 rounded-lg bg-surface-container-lowest p-gutter-md">
              <span className="font-body text-body-sm text-on-surface-variant">Lịch sắp tới</span>
              <span className="font-headline text-headline-md text-primary tabular-nums">
                {appointments === null ? '—' : String(upcomingCount).padStart(2, '0')}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {appointments === null
                  ? 'Đang tải…'
                  : `${bookedCount} đã đặt · ${waitingCount} đang chờ`}
              </span>
            </div>

            <div className="flex flex-col gap-1 rounded-lg bg-surface-container-lowest p-gutter-md">
              <span className="font-body text-body-sm text-on-surface-variant">Đang chờ khám</span>
              <span className="font-mono text-headline-md text-success tabular-nums">
                {appointments === null ? '—' : String(waitingCount).padStart(2, '0')}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {activeTicket && ticketHospital
                  ? ticketHospital.name
                  : 'Chưa có phiếu đang chờ'}
              </span>
            </div>

            <div className="flex flex-col gap-1 rounded-lg bg-surface-container-lowest p-gutter-md">
              <span className="font-body text-body-sm text-on-surface-variant">Lượt đã hoàn thành</span>
              <span className="font-headline text-headline-md text-on-surface tabular-nums">
                {appointments === null ? '—' : String(completedCount).padStart(2, '0')}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Tổng lịch sử khám
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Link
              to="/#booking-hero"
              className="inline-flex h-11 items-center justify-center gap-gutter-sm rounded-md bg-primary px-gutter-md font-label text-label-lg text-on-primary no-underline transition-colors duration-state-change hover:bg-primary-container"
            >
              <CalendarPlus size={18} aria-hidden="true" />
              <span>Đặt lịch khám mới</span>
            </Link>

            <a
              href="#my-appointments"
              className="inline-flex h-11 items-center justify-center gap-gutter-sm rounded-md border border-outline-variant bg-surface-container-low px-gutter-md font-label text-label-md text-on-surface no-underline transition-colors duration-state-change hover:bg-surface-container"
            >
              <ListChecks size={18} className="text-primary" aria-hidden="true" />
              <span>Xem tất cả lịch hẹn</span>
            </a>

            {user.hospitalRole.length > 0 && (
              <Link
                to="/hospital-portal"
                className="inline-flex h-11 items-center justify-center gap-gutter-sm rounded-md border border-outline-variant bg-surface-container-low px-gutter-md font-label text-label-md text-on-surface no-underline transition-colors duration-state-change hover:bg-surface-container"
              >
                <Building2 size={18} className="text-primary" aria-hidden="true" />
                <span>Cổng bệnh viện</span>
              </Link>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <article className="flex flex-col gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg shadow-sm">
            <header className="flex items-start justify-between gap-gutter-sm border-b border-surface-container pb-gutter-sm">
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-body-sm text-on-surface-variant">
                  Phiếu khám đang hoạt động
                </span>
                <span className="font-mono text-mono-md text-on-surface tabular-nums">
                  {activeTicket ? activeTicket.bookingCode : 'Chưa có lịch hẹn'}
                </span>
              </div>
              {activeTicket && (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 font-label text-label-md text-on-primary-soft">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  <span>{activeTicket.status}</span>
                </span>
              )}
            </header>

            {activeTicket ? (
              <>
                <div className="flex items-center justify-between gap-gutter-md rounded-lg bg-surface-container-low p-gutter-md">
                  <div className="flex flex-col gap-1">
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Mã đặt lịch
                    </span>
                    <span className="font-mono text-headline-sm text-primary tabular-nums">
                      {activeTicket.bookingCode}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {activeTicket.checkedInAt
                        ? `Đã check-in lúc ${formatDateTime(activeTicket.checkedInAt, ticketHospital?.timezone)}`
                        : `Đặt lúc ${formatDateTime(activeTicket.bookedAt, ticketHospital?.timezone)}`}
                    </span>
                  </div>
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-lowest">
                    <QrCode size={32} className="text-primary" aria-hidden="true" />
                  </div>
                </div>

                <div className="flex flex-col gap-2 font-body text-body-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">Bệnh viện</span>
                    <span className="text-right font-medium text-on-surface">
                      {ticketHospital
                        ? `${ticketHospital.name} (${ticketHospital.code})`
                        : activeTicket.hospitalId.slice(0, 8)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">Dịch vụ</span>
                    <span className="text-right font-medium text-on-surface">
                      {ticketService ? ticketService.name : activeTicket.serviceId.slice(0, 8)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">Ngày khám</span>
                    <span className="text-right font-mono text-mono-sm text-primary tabular-nums">
                      {formatDate(activeTicket.windowDate, ticketHospital?.timezone)}
                    </span>
                  </div>
                </div>

                <footer className="flex items-center justify-between gap-gutter-sm border-t border-surface-container pt-gutter-sm">
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {ticketHospital?.address ?? 'Xem chi tiết bên dưới'}
                  </span>
                  <a
                    href="#my-appointments"
                    className="shrink-0 font-label text-label-md text-primary no-underline hover:underline"
                  >
                    Chi tiết lịch hẹn
                  </a>
                </footer>
              </>
            ) : (
              <div className="flex flex-col gap-gutter-sm rounded-lg bg-surface-container-low p-gutter-md text-center">
                <p className="font-body text-body-md text-on-surface-variant">
                  {appointments === null
                    ? 'Đang tải thông tin lịch hẹn…'
                    : 'Bạn hiện chưa có lịch hẹn nào đang chờ khám.'}
                </p>
                <Link
                  to="/#booking-hero"
                  className="self-center font-label text-label-md text-primary no-underline hover:underline"
                >
                  Đặt lịch khám ngay
                </Link>
              </div>
            )}
          </article>
        </div>
      </div>
    </section>
  );
}
