import { CalendarCheck, CalendarClock, CalendarPlus, History, ScanQrCode, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type SubmitEventHandler } from 'react';
import { useNavigate } from 'react-router';
import receptionImage from '@/assets/pexels-hospital-reception.jpg';
import { QuickBookingEmptyState } from '@/components/fallback/QuickBookingEmptyState';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useAuth } from '@/context/Auth.context';
import { useToast } from '@/context/Toast.context';
import type { Hospital } from '@/response/HospitalResponse';
import type { ReceptionWindow } from '@/response/ReceptionWindowResponse';
import type { Service } from '@/response/ServiceResponse';

interface TimeSlotGroup {
  key: string;
  label: string;
  totalCapacity: number;
  windows: ReceptionWindow[];
}

interface QuickBookingHeroProps {
  hospitals: Hospital[];
  selectedHospital: string | null;
  onSelectHospital: (id: string) => void;
  services: Service[];
  hospitalServicesLoading: boolean;
  hospitalServicesFailed: boolean;
  onRetryHospitalServices: () => void;
  service: Service | undefined;
  onSelectService: (id: string) => void;
  selectedDoctorId: string | null;
  onSelectDoctor: (id: string | null) => void;
  bookingDate: string;
  minBookingDate: string;
  onSelectBookingDate: (date: string) => void;
  windows: ReceptionWindow[];
  windowsLoading: boolean;
  windowsFailed: boolean;
  onRetryWindows: () => void;
  isCatalogEmpty: boolean;
  onRetry: () => void;
}

function groupWindowsByTime(windows: ReceptionWindow[], timeZone?: string): TimeSlotGroup[] {
  const formatter = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  });
  const formatTime = (value: string) => formatter.format(new Date(value.split('[')[0]));
  const groups = new Map<string, TimeSlotGroup>();

  for (const win of windows) {
    const key = `${win.startTime}|${win.endTime}`;
    const existing = groups.get(key);
    if (existing) {
      existing.totalCapacity += win.capacity;
      existing.windows.push(win);
    } else {
      groups.set(key, {
        key,
        label: `${formatTime(win.startTime)} – ${formatTime(win.endTime)}`,
        totalCapacity: win.capacity,
        windows: [win],
      });
    }
  }

  return Array.from(groups.values());
}

export function QuickBookingHero({
  hospitals,
  selectedHospital,
  onSelectHospital,
  services,
  hospitalServicesLoading,
  hospitalServicesFailed,
  onRetryHospitalServices,
  service,
  onSelectService,
  selectedDoctorId,
  onSelectDoctor,
  bookingDate,
  minBookingDate,
  onSelectBookingDate,
  windows,
  windowsLoading,
  windowsFailed,
  onRetryWindows,
  isCatalogEmpty,
  onRetry,
}: QuickBookingHeroProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);
  const [bookingMessage, setBookingMessage] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [previousSelection, setPreviousSelection] = useState({
    selectedHospital,
    serviceId: service?.id,
    bookingDate,
  });

  if (
    selectedHospital !== previousSelection.selectedHospital ||
    service?.id !== previousSelection.serviceId ||
    bookingDate !== previousSelection.bookingDate
  ) {
    setPreviousSelection({ selectedHospital, serviceId: service?.id, bookingDate });
    setSelectedSlotKey(null);
    setBookingMessage('');
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const isSlotPast = (slot: TimeSlotGroup) =>
    slot.windows.every((win) => {
      const startMs = Date.parse(win.startTime.split('[')[0]);
      return !Number.isNaN(startMs) && startMs <= nowMs;
    });

  const canLoadWindows = !!(selectedHospital && service && bookingDate);
  const timeSlots = groupWindowsByTime(windows, service?.hospital.timezone);
  const candidateSlot =
    timeSlots.find((slot) => slot.key === selectedSlotKey) ??
    (selectedDoctorId
      ? timeSlots.find((slot) => slot.windows.some((win) => win.doctorId === selectedDoctorId))
      : undefined);
  const activeSlot = candidateSlot && !isSlotPast(candidateSlot) ? candidateSlot : undefined;

  const assignedDoctorWindows = activeSlot
    ? activeSlot.windows.filter((win): win is ReceptionWindow & { doctorId: string } => win.doctorId !== null)
    : [];
  const unassignedWindow = activeSlot ? activeSlot.windows.find((win) => win.doctorId === null) : undefined;
  const hasUnassignedWindow = !!unassignedWindow;
  const showDoctorPicker = !!activeSlot && (!!service?.requiresDoctorSelection || assignedDoctorWindows.length > 0);

  const effectiveDoctorId =
    selectedDoctorId && assignedDoctorWindows.some((win) => win.doctorId === selectedDoctorId)
      ? selectedDoctorId
      : !hasUnassignedWindow && assignedDoctorWindows.length === 1
        ? assignedDoctorWindows[0].doctorId
        : '';

  const resolvedWindow = !activeSlot
    ? undefined
    : showDoctorPicker
      ? effectiveDoctorId
        ? assignedDoctorWindows.find((win) => win.doctorId === effectiveDoctorId)
        : hasUnassignedWindow
          ? activeSlot.windows.find((win) => win.doctorId === null)
          : undefined
      : activeSlot.windows[0];

  const selectSlot = (slot: TimeSlotGroup) => {
    setSelectedSlotKey(slot.key);
    const matchesCurrentDoctor = selectedDoctorId && slot.windows.some((win) => win.doctorId === selectedDoctorId);
    if (!matchesCurrentDoctor) {
      const assigned = slot.windows.filter((win) => win.doctorId !== null);
      const hasUnassigned = slot.windows.some((win) => win.doctorId === null);
      onSelectDoctor(!hasUnassigned && assigned.length === 1 ? assigned[0].doctorId : null);
    }
    setBookingMessage('');
  };

  const handleDoctorChange = (doctorIdValue: string) => {
    onSelectDoctor(doctorIdValue || null);
    setBookingMessage('');
  };

  const handleSubmit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    if (!service || !activeSlot || !resolvedWindow) {
      setBookingMessage('Vui lòng chọn dịch vụ, khung tiếp nhận và bác sĩ (nếu có).');
      return;
    }

    if (!user) {
      const msg = 'Vui lòng đăng nhập để đặt lịch khám.';
      showToast('Yêu cầu đăng nhập', msg, 'warning');
      setBookingMessage(msg);
      return;
    }

    if (user.isVerified === false) {
      const msg = 'Vui lòng xác thực email qua OTP trong Cổng bệnh nhân trước khi đặt lịch.';
      showToast('Chưa xác thực tài khoản', msg, 'warning');
      setBookingMessage(msg);
      return;
    }

    const params = new URLSearchParams({
      hospitalId: service.hospitalId,
      serviceId: service.id,
      windowId: resolvedWindow.id,
      date: bookingDate,
    });

    void navigate(`/payment?${params.toString()}`, {
      state: {
        service,
        window: resolvedWindow,
      },
    });
  };

  return (
    <section id="booking-hero" className="bg-surface-container-low py-section">
      <div className="max-w-310 mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">

        <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-md">
            <div className="inline-flex items-center gap-gutter-sm self-start px-3 py-1 rounded-full bg-primary-soft text-on-primary-soft">
              <ShieldCheck size={16} className="shrink-0" aria-hidden="true" />
              <span className="font-label text-label-md" data-design-text-token="label-md">An toàn - Uy tín - Minh bạch</span>
            </div>
            <h1 className="font-headline text-display-lg text-on-surface text-balance" data-design-text-token="display-lg">
              Đặt lịch khám bệnh trực tuyến, nhận số ngay tại nhà.
            </h1>
            <p className="font-body text-body-lg text-on-surface-variant max-w-prose text-pretty" data-design-text-token="body-lg">
              Thử chọn cơ sở, dịch vụ, khung tiếp nhận và bác sĩ phụ trách.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
            <div className="bg-surface-container-lowest rounded-lg p-gutter-md flex items-center gap-gutter-sm">
              <CalendarCheck size={22} className="shrink-0 text-primary" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface" data-design-text-token="label-md">Chọn giờ thuận tiện</span>
                <span className="font-body text-body-sm text-on-surface-variant" data-design-text-token="body-sm">Xem các khung tiếp nhận</span>
              </div>
            </div>
            <div className="bg-surface-container-lowest rounded-lg p-gutter-md flex items-center gap-gutter-sm">
              <ScanQrCode size={22} className="shrink-0 text-primary" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface" data-design-text-token="label-md">Dễ tìm dịch vụ</span>
                <span className="font-body text-body-sm text-on-surface-variant" data-design-text-token="body-sm">Xem dịch vụ theo bệnh viện</span>
              </div>
            </div>
            <div className="bg-surface-container-lowest rounded-lg p-gutter-md flex items-center gap-gutter-sm">
              <History size={22} className="shrink-0 text-primary" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface" data-design-text-token="label-md">Biết trước chi phí</span>
                <span className="font-body text-body-sm text-on-surface-variant" data-design-text-token="body-sm">Xem giá và thời lượng khám</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl overflow-hidden bg-surface-container">
            <img
              src={receptionImage}
              alt="Khách làm thủ tục tại quầy tiếp nhận bệnh viện"
              width={1000}
              height={668}
              className="h-64 w-full object-cover object-[right_60%]"
            />
          </div>
        </div>

        <div className="lg:col-span-5">
          {isCatalogEmpty ? <QuickBookingEmptyState onRetry={onRetry} /> : (
            <article data-component-id="card-elevated" data-component-type="card" data-component-variant="elevated" className="bg-surface-container-lowest rounded-xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header className="flex items-start justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface" data-design-text-token="headline-sm">Đặt lịch khám nhanh</h2>
                  <p className="font-body text-body-sm text-on-surface-variant" data-design-text-token="body-sm">Chọn bệnh viện, dịch vụ và ngày khám để xem khung tiếp nhận.</p>
                </div>
              </header>

              <form id="quick-booking-form" onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="booking-hospital" className="font-label text-label-md text-on-surface" data-design-text-token="label-md">
                    Chọn bệnh viện
                  </label>
                  <SelectDropdown
                    id="booking-hospital"
                    value={selectedHospital ?? ''}
                    onChange={onSelectHospital}
                    placeholder="Chọn bệnh viện"
                    className="px-gutter-md py-2.5"
                    options={hospitals.map(({ id, code, name, status }) => ({
                      value: id,
                      label: `${name} (${code})`,
                      disabled: status !== 'ACTIVE',
                    }))}
                  />
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface" data-design-text-token="label-md">Ngày khám</span>
                  <input id="booking-date" type="date" min={minBookingDate} value={bookingDate} required onChange={(event) => onSelectBookingDate(event.currentTarget.value)} className="w-full rounded-md bg-surface-container-lowest border border-outline-variant px-gutter-md py-2.5 font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none" />
                </label>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="booking-service" className="font-label text-label-md text-on-surface" data-design-text-token="label-md">
                    Dịch vụ khám
                  </label>
                  <SelectDropdown
                    id="booking-service"
                    value={service?.id ?? ''}
                    disabled={services.length === 0}
                    ariaBusy={hospitalServicesLoading}
                    onChange={onSelectService}
                    placeholder={
                      !selectedHospital
                        ? 'Chọn bệnh viện trước'
                        : hospitalServicesLoading
                          ? 'Đang tải dịch vụ…'
                          : hospitalServicesFailed
                            ? 'Không tải được dịch vụ'
                            : 'Chưa có dịch vụ để chọn'
                    }
                    className="px-gutter-md py-2.5"
                    options={services.map((item) => ({
                      value: item.id,
                      label: item.name,
                    }))}
                  />
                </div>
                {hospitalServicesFailed && (
                  <button type="button" onClick={onRetryHospitalServices} className="self-start rounded px-2 py-1 font-label text-label-md text-primary hover:underline">Thử tải lại dịch vụ</button>
                )}

                <div className="flex flex-col gap-1.5" role="group" aria-labelledby="booking-windows-label">
                  <span id="booking-windows-label" className="font-label text-label-md text-on-surface" data-design-text-token="label-md">
                    Khung tiếp nhận
                  </span>
                  {!canLoadWindows ? (
                    <div className="flex items-start gap-3 rounded-md border border-primary-soft bg-surface-container-low p-gutter-md">
                      <CalendarClock size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                      <p className="font-body text-body-sm text-on-surface-variant">{service ? 'Hãy chọn ngày khám để xem các khung tiếp nhận' : 'Hãy chọn bệnh viện hoặc dịch vụ để xem các khung tiếp nhận'}</p>
                    </div>
                  ) : windowsLoading ? (
                    <p role="status" className="rounded-md bg-surface-container-low p-gutter-md font-body text-body-sm text-on-surface-variant">Đang tải khung tiếp nhận…</p>
                  ) : windowsFailed ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-container-low p-gutter-md">
                      <p role="status" className="font-body text-body-sm text-on-surface-variant">Không tải được khung tiếp nhận.</p>
                      <button type="button" className="rounded px-2 py-1 font-label text-label-md text-primary hover:underline" onClick={onRetryWindows}>Thử lại</button>
                    </div>
                  ) : timeSlots.length === 0 ? (
                    <p role="status" className="rounded-md bg-surface-container-low p-gutter-md font-body text-body-sm text-on-surface-variant">Không có khung tiếp nhận cho ngày này.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-gutter-sm">
                      {timeSlots.map((slot) => {
                        const isPast = isSlotPast(slot);
                        const isSelected = activeSlot?.key === slot.key;
                        const assignedCount = slot.windows.filter((win) => win.doctorId !== null).length;
                        const hasUnassigned = slot.windows.some((win) => win.doctorId === null);
                        const slotDoctorNote = isPast
                          ? 'Đã qua giờ'
                          : assignedCount > 0 && hasUnassigned
                            ? 'Có chọn BS & theo khoa'
                            : assignedCount > 1
                              ? `${assignedCount} bác sĩ`
                              : assignedCount === 1
                                ? 'Có bác sĩ chỉ định'
                                : 'Phân bổ theo khoa';
                        return (
                          <button
                            key={slot.key}
                            type="button"
                            disabled={isPast}
                            onClick={() => selectSlot(slot)}
                            aria-pressed={isSelected}
                            className={`window-slot flex flex-col items-start p-3 rounded-md border text-left transition-colors duration-state-change ${
                              isPast
                                ? 'cursor-not-allowed bg-surface-container text-on-surface-variant border-outline-variant opacity-55'
                                : isSelected
                                  ? 'bg-primary-soft text-on-primary-soft border-primary cursor-pointer'
                                  : 'bg-surface-container-low text-on-surface border-outline-variant hover:bg-surface-container cursor-pointer'
                            }`}
                          >
                            <span className="font-mono text-mono-md tabular-nums" data-design-text-token="mono-md">{slot.label}</span>
                            <span className={`font-body text-body-sm ${isSelected || isPast ? '' : 'text-on-surface-variant'}`} data-design-text-token="body-sm">
                              Sức chứa: {slot.totalCapacity} chỗ
                            </span>
                            <span className={`font-label text-label-sm ${isPast ? 'text-on-surface-variant' : isSelected ? 'text-on-primary-soft' : 'text-primary'}`}>
                              {slotDoctorNote}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {showDoctorPicker && (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="booking-doctor" className="font-label text-label-md text-on-surface" data-design-text-token="label-md">
                      Chọn bác sĩ
                    </label>
                    <SelectDropdown
                      id="booking-doctor"
                      value={effectiveDoctorId}
                      disabled={assignedDoctorWindows.length === 0}
                      onChange={handleDoctorChange}
                      placeholder={
                        assignedDoctorWindows.length === 0
                          ? 'Phân bổ theo khoa (khung này chưa gắn bác sĩ riêng)'
                          : hasUnassignedWindow
                            ? 'Bất kỳ bác sĩ nào phù hợp (theo khoa)'
                            : 'Chọn bác sĩ cho khung giờ này'
                      }
                      className="px-gutter-md py-2.5"
                      options={
                        assignedDoctorWindows.length === 0
                          ? [{ value: '', label: 'Phân bổ theo khoa (khung này chưa gắn bác sĩ riêng)' }]
                          : [
                              ...(hasUnassignedWindow && unassignedWindow
                                ? [
                                    {
                                      value: '',
                                      label: `Bất kỳ bác sĩ nào phù hợp (theo khoa) · Sức chứa: ${unassignedWindow.capacity} chỗ`,
                                    },
                                  ]
                                : []),
                              ...assignedDoctorWindows.map((win) => ({
                                value: win.doctorId,
                                label: `Bác sĩ #${win.doctorId.slice(0, 8).toUpperCase()} · Sức chứa: ${win.capacity} chỗ`,
                              })),
                            ]
                      }
                    />
                  </div>
                )}

                <button data-component-id="button-with-icon" data-component-type="button" data-component-variant="with-icon" type="submit" disabled={!resolvedWindow} className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3.5 rounded-md bg-primary text-on-primary font-label text-label-lg enabled:hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-state-change disabled:cursor-not-allowed disabled:bg-surface-container disabled:text-on-surface-variant">
                  <CalendarPlus size={20} className="shrink-0" aria-hidden="true" />
                  <span data-design-text-token="label-lg">Đặt lịch ngay</span>
                </button>

                <p role="status" className={`font-body text-body-sm text-on-surface-variant${bookingMessage ? '' : ' sr-only'}`}>
                  {bookingMessage}
                </p>
              </form>
            </article>
          )}
        </div>

      </div>
    </section>
  );
}
