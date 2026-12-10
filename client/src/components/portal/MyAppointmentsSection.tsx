import { Calendar, CalendarX, Clock3, CreditCard } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import useCallApi from '@/hook/useCallApi';
import type { Appointment, AppointmentStatus } from '@/response/AppointmentResponse';
import type { Hospital } from '@/response/HospitalResponse';
import type { ReceptionWindow } from '@/response/ReceptionWindowResponse';
import type { Service } from '@/response/ServiceResponse';
import {
  cancelMyAppointment,
  rescheduleMyAppointment,
  selfCheckInAppointment,
} from '@/service/AppointmentService';
import { AppointmentPayment } from './AppointmentPayment';
import { getReceptionWindows } from '@/service/ReceptionWindowService';

type StatusFilter = 'ALL' | 'BOOKED' | 'WAITING' | 'COMPLETED' | 'CANCELLED';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

const statusStyles: Record<AppointmentStatus, string> = {
  BOOKED: 'bg-success-container text-on-success-container',
  CHECKED_IN: 'bg-primary-soft text-on-primary-soft',
  WAITING: 'bg-primary-soft text-on-primary-soft',
  IN_PROGRESS: 'bg-warning-container text-on-warning-container',
  COMPLETED: 'bg-surface-container text-on-surface-variant',
  CANCELLED: 'bg-tertiary-container text-on-tertiary-container',
  NO_SHOW: 'bg-error-container text-on-error-container',
  RESCHEDULED: 'bg-surface-container text-on-surface-variant',
};

function formatDate(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(new Date(iso.split('[')[0]));
}

function formatTimeRange(startIso: string, endIso: string, timeZone?: string) {
  const fmt = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  });
  return `${fmt.format(new Date(startIso.split('[')[0]))} – ${fmt.format(new Date(endIso.split('[')[0]))}`;
}

function toIsoDate(iso: string) {
  return iso.slice(0, 10);
}

interface MyAppointmentsSectionProps {
  appointments: Appointment[] | null;
  failed: boolean;
  hospitalById: Record<string, Hospital>;
  serviceById: Record<string, Service>;
  onRetry: () => void;
  onRefresh: () => void;
}

export function MyAppointmentsSection({
  appointments,
  failed,
  hospitalById,
  serviceById,
  onRetry,
  onRefresh,
}: MyAppointmentsSectionProps) {
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<{
    appointment: Appointment;
    date: string;
    windows: ReceptionWindow[];
    loading: boolean;
  } | null>(null);

  const { execute, loading: actionLoading } = useCallApi({ showErrorToast: false });

  const list = appointments ?? [];
  const visible = list.filter((item) => {
    if (filter === 'ALL') return true;
    if (filter === 'WAITING') {
      return item.status === 'WAITING' || item.status === 'CHECKED_IN' || item.status === 'IN_PROGRESS';
    }
    return item.status === filter;
  });

  const getErrorMessage = (response: { message: string | null; result: unknown } | undefined, fallback: string) => {
    if (!response) return fallback;
    if (Array.isArray(response.result)) {
      const msg = response.result
        .map((item) =>
          typeof item === 'object' && item !== null && 'message' in item && typeof item.message === 'string'
            ? item.message
            : '',
        )
        .filter(Boolean)
        .join(' • ');
      if (msg) return msg;
    }
    return response.message ?? fallback;
  };

  const handleCheckIn = async (appointment: Appointment) => {
    setFeedback(null);
    const res = await execute(() => selfCheckInAppointment(appointment.id));
    if (!res) return;
    if ('failed' in res) {
      setFeedback({ type: 'error', text: getErrorMessage(res, 'Không thể tự check-in lúc này.') });
      return;
    }
    setFeedback({
      type: 'success',
      text: `Tự check-in thành công cho mã ${appointment.bookingCode} (SELF).`,
    });
    onRefresh();
  };

  const handleCancel = async (appointment: Appointment) => {
    setFeedback(null);
    const res = await execute(() => cancelMyAppointment(appointment.id, 'Bệnh nhân tự hủy trên cổng trực tuyến'));
    if (!res) return;
    if ('failed' in res) {
      setFeedback({ type: 'error', text: getErrorMessage(res, 'Không thể hủy lịch hẹn.') });
      return;
    }
    setFeedback({
      type: 'success',
      text: `Đã hủy lịch ${appointment.bookingCode} và giải phóng chỗ.`,
    });
    onRefresh();
  };

  const openReschedule = async (appointment: Appointment, nextDate?: string) => {
    const date = nextDate ?? toIsoDate(appointment.windowDate);
    setRescheduleTarget({ appointment, date, windows: [], loading: true });
    const res = await execute(() =>
      getReceptionWindows(appointment.hospitalId, appointment.serviceId, date),
    );
    if (!res || 'failed' in res) {
      setRescheduleTarget({ appointment, date, windows: [], loading: false });
      return;
    }
    setRescheduleTarget({
      appointment,
      date,
      windows: (res.result ?? []).filter((w) => w.id !== appointment.windowId),
      loading: false,
    });
  };

  const confirmReschedule = async (appointment: Appointment, newWindowId: string) => {
    setFeedback(null);
    const res = await execute(() => rescheduleMyAppointment(appointment.id, newWindowId));
    if (!res) return;
    if ('failed' in res) {
      setFeedback({ type: 'error', text: getErrorMessage(res, 'Không thể đổi khung giờ.') });
      return;
    }
    setRescheduleTarget(null);
    setFeedback({
      type: 'success',
      text: `Đã đổi khung giờ thành công cho mã ${appointment.bookingCode}.`,
    });
    onRefresh();
  };

  const filterOptions: { value: StatusFilter; label: string }[] = [
    { value: 'ALL', label: `Tất cả (${list.length})` },
    { value: 'BOOKED', label: 'Đã đặt (BOOKED)' },
    { value: 'WAITING', label: 'Đang chờ (WAITING)' },
    { value: 'COMPLETED', label: 'Hoàn thành' },
    { value: 'CANCELLED', label: 'Đã hủy' },
  ];

  return (
    <section id="my-appointments" className="bg-surface py-section-lg">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-gutter-lg px-page-margin">
        <div className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-lg text-on-surface">
              Lịch hẹn của tôi
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Quản lý toàn bộ lịch khám tại các bệnh viện đối tác: tự check-in, đổi khung giờ hoặc hủy lịch theo chính sách từng bệnh viện.
            </p>
          </div>

          <div
            className="flex flex-nowrap items-center gap-gutter-sm overflow-x-auto pb-1"
            role="group"
            aria-label="Lọc theo trạng thái lịch hẹn"
          >
            {filterOptions.map(({ value, label }) => {
              const active = filter === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(value)}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-gutter-md py-2 font-label text-label-md transition-colors duration-state-change ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                  }`}
                >
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {feedback && (
          <p
            role="status"
            className={`rounded-md p-gutter-md font-body text-body-sm ${
              feedback.type === 'success'
                ? 'bg-success-container text-on-success-container'
                : 'bg-error-container text-on-error-container'
            }`}
          >
            {feedback.text}
          </p>
        )}

        {appointments === null ? (
          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
            Đang tải danh sách lịch hẹn…
          </div>
        ) : failed ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-xl text-center">
            <p role="status" className="font-headline text-title-md text-on-surface">
              Không tải được danh sách lịch hẹn
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-md px-3 py-1.5 font-label text-label-md text-primary hover:underline"
            >
              Thử lại
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center gap-gutter-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-xl text-center">
            <CalendarX size={32} className="text-on-surface-variant" aria-hidden="true" />
            <p className="font-headline text-title-md text-on-surface">
              {list.length === 0 ? 'Bạn chưa có lịch hẹn nào' : 'Không có lịch hẹn phù hợp bộ lọc'}
            </p>
            <Link
              to="/#booking-hero"
              className="font-label text-label-md text-primary no-underline hover:underline"
            >
              Đặt lịch khám mới
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-2">
            {visible.map((appointment) => {
              const hospital = hospitalById[appointment.hospitalId];
              const service = serviceById[appointment.serviceId];
              const isBooked = appointment.status === 'BOOKED';
              const isRescheduling = rescheduleTarget?.appointment.id === appointment.id;

              return (
                <article
                  key={appointment.id}
                  className={`flex h-full flex-col justify-between gap-gutter-md rounded-xl bg-surface-container-lowest p-gutter-lg ${
                    appointment.status === 'WAITING'
                      ? 'border-2 border-primary'
                      : 'border border-outline-variant'
                  }`}
                >
                  <div className="flex flex-col gap-gutter-sm">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <span className="rounded-md bg-surface-container-low px-2.5 py-1 font-mono text-mono-sm text-on-surface tabular-nums">
                        {appointment.bookingCode}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-label text-label-md ${statusStyles[appointment.status]}`}
                      >
                        {appointment.status}
                      </span>
                    </header>

                    <div>
                      <h3 className="font-headline text-title-lg text-on-surface">
                        {service ? service.name : `Dịch vụ #${appointment.serviceId.slice(0, 8)}`}
                      </h3>
                      <p className="font-body text-body-sm text-secondary">
                        {hospital
                          ? `${hospital.name} (${hospital.code})`
                          : `Bệnh viện #${appointment.hospitalId.slice(0, 8)}`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-md pt-1 font-body text-body-sm text-on-surface-variant">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar size={16} className="text-primary" aria-hidden="true" />
                        <span className="font-mono tabular-nums">
                          {formatDate(appointment.windowDate, hospital?.timezone)}
                        </span>
                      </span>
                      {service?.price !== null && service?.price !== undefined && (
                        <span className="inline-flex items-center gap-1.5">
                          <CreditCard size={16} className="text-primary" aria-hidden="true" />
                          <span className="font-mono tabular-nums">
                            {currency.format(service.price)}
                          </span>
                        </span>
                      )}
                    </div>

                    <AppointmentPayment
                      appointmentId={appointment.id}
                      payable={['BOOKED', 'CHECKED_IN', 'WAITING', 'IN_PROGRESS'].includes(appointment.status)}
                      hasPrice={!!service?.price}
                    />

                    {appointment.cancelReason && (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Lý do hủy: {appointment.cancelReason}
                      </p>
                    )}

                    {isRescheduling && rescheduleTarget && (
                      <div className="mt-2 flex flex-col gap-2 rounded-lg border border-outline-variant bg-surface-container-low p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-md text-on-surface">
                            Chọn khung giờ mới
                          </span>
                          <input
                            type="date"
                            value={rescheduleTarget.date}
                            onChange={(e) => {
                              if (e.currentTarget.value) {
                                void openReschedule(appointment, e.currentTarget.value);
                              }
                            }}
                            className="rounded border border-outline-variant bg-surface-container-lowest px-2 py-1 font-mono text-mono-sm"
                          />
                        </div>
                        {rescheduleTarget.loading ? (
                          <p className="font-body text-body-sm text-on-surface-variant">
                            Đang tải khung giờ…
                          </p>
                        ) : rescheduleTarget.windows.length === 0 ? (
                          <p className="font-body text-body-sm text-on-surface-variant">
                            Không có khung giờ khác cho ngày này.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {rescheduleTarget.windows.map((win) => (
                              <button
                                key={win.id}
                                type="button"
                                disabled={actionLoading}
                                onClick={() => void confirmReschedule(appointment, win.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 font-mono text-mono-sm text-primary hover:bg-primary-soft"
                              >
                                <Clock3 size={14} aria-hidden="true" />
                                {formatTimeRange(win.startTime, win.endTime, hospital?.timezone)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <footer className="flex flex-wrap items-center justify-between gap-gutter-sm border-t border-surface-container pt-gutter-sm">
                    {isBooked ? (
                      <>
                        <div className="flex items-center gap-gutter-sm">
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() =>
                              isRescheduling
                                ? setRescheduleTarget(null)
                                : void openReschedule(appointment)
                            }
                            className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-1.5 font-label text-label-md text-on-surface transition-colors duration-state-change hover:bg-surface-container disabled:opacity-60"
                          >
                            {isRescheduling ? 'Đóng' : 'Đổi khung giờ'}
                          </button>
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => void handleCancel(appointment)}
                            className="rounded-md bg-tertiary-container px-3 py-1.5 font-label text-label-md text-on-tertiary-container transition-opacity duration-state-change hover:opacity-90 disabled:opacity-60"
                          >
                            Hủy lịch
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => void handleCheckIn(appointment)}
                          className="rounded-md bg-primary px-gutter-md py-2 font-label text-label-md text-on-primary transition-colors duration-state-change hover:bg-primary-container disabled:opacity-60"
                        >
                          Tự check-in
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {appointment.status === 'WAITING'
                            ? 'Đang chờ gọi vào phòng khám'
                            : appointment.status === 'COMPLETED'
                              ? 'Đã hoàn thành khám'
                              : 'Đã kết thúc'}
                        </span>
                        <Link
                          to={`/?hospitalId=${encodeURIComponent(appointment.hospitalId)}&serviceId=${encodeURIComponent(appointment.serviceId)}#booking-hero`}
                          className="rounded-md border border-outline-variant bg-surface-container-low px-gutter-md py-2 font-label text-label-md text-on-surface no-underline transition-colors duration-state-change hover:bg-surface-container"
                        >
                          Đặt lại dịch vụ
                        </Link>
                      </>
                    )}
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
