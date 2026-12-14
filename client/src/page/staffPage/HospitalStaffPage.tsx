import {
  Building2,
  CalendarClock,
  ClipboardList,
  History,
  Search,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { DispatchPaymentCell } from '@/components/admin/DispatchPaymentCell';
import { useToast } from '@/context/Toast.context';
import useCallApi from '@/hook/useCallApi';
import { useStaffContext } from '@/layout/staff/StaffLayout';
import type { AppointmentStatus, HospitalDispatchItem } from '@/response/AppointmentResponse';
import type { DoctorSchedule } from '@/response/DoctorScheduleResponse';
import type { Department, HospitalPolicy } from '@/response/HospitalDetailResponse';
import type { ReceptionWindow } from '@/response/ReceptionWindowResponse';
import type { Service } from '@/response/ServiceResponse';
import {
  type AppointmentStatusHistoryItem,
  callNextQueue,
  callQueueByPosition,
  cancelAppointmentByStaff,
  completeQueueEntry,
  getHospitalAppointmentHistory,
  getHospitalAppointments,
  handleLateArrival,
  restoreQueueEntry,
  setAppointmentPriority,
  skipQueueEntry,
  staffCheckInAppointment,
  transitionAppointmentStatus,
} from '@/service/AppointmentService';
import { createCounterPayment } from '@/service/PaymentService';
import { getHospitalSchedules } from '@/service/DoctorScheduleService';
import { getReceptionWindows } from '@/service/ReceptionWindowService';
import {
  getEffectiveHospitalPolicy,
  getHospitalDepartments,
  getServiceListByHospital,
} from '@/service/TenantService';

export type StaffSection = 'reception' | 'schedules' | 'services' | 'policies';

interface HospitalStaffPageProps {
  section: StaffSection;
}

const QUEUE_STATUS_BADGE: Record<AppointmentStatus, string> = {
  BOOKED: 'bg-primary-soft text-on-primary-soft',
  CHECKED_IN: 'bg-warning-container text-on-warning-container',
  WAITING: 'bg-warning-container text-on-warning-container',
  IN_PROGRESS: 'bg-primary text-on-primary',
  COMPLETED: 'bg-success-container text-on-success-container',
  CANCELLED: 'bg-error-container text-on-error-container',
  NO_SHOW: 'bg-error-container text-on-error-container',
  RESCHEDULED: 'bg-surface-container text-on-surface-variant',
};

const SCHEDULE_STATUS_BADGE: Record<DoctorSchedule['status'], string> = {
  ACTIVE: 'bg-success-container text-on-success-container',
  LEAVE: 'bg-warning-container text-on-warning-container',
};

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function HospitalStaffPage({ section }: HospitalStaffPageProps) {
  const { hospitalId, hospital } = useStaffContext();
  const { showToast } = useToast();
  const { execute } = useCallApi({ showErrorToast: false });
  const { execute: executeMutation } = useCallApi({ showErrorToast: true });
  const executeRef = useRef(execute);
  executeRef.current = execute;

  const [loading, setLoading] = useState(false);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [schedules, setSchedules] = useState<DoctorSchedule[]>([]);
  const [policy, setPolicy] = useState<HospitalPolicy | null>(null);
  const [selectedPolicyServiceId, setSelectedPolicyServiceId] = useState('');

  // Reception & queue state
  const [queueAppointments, setQueueAppointments] = useState<HospitalDispatchItem[]>([]);
  const [dispatchActionId, setDispatchActionId] = useState<string | null>(null);
  const [dispatchAttempt, setDispatchAttempt] = useState(0);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'WAITING' | 'BOOKED' | 'IN_PROGRESS'>('ALL');
  const [priorityOnly, setPriorityOnly] = useState(false);
  const [dateFilter, setDateFilter] = useState('');
  const [timeSlotFilter, setTimeSlotFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // History modal & cancel modal state
  const [historyTarget, setHistoryTarget] = useState<HospitalDispatchItem | null>(null);
  const [historyItems, setHistoryItems] = useState<AppointmentStatusHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<HospitalDispatchItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Schedules & reception windows lookup state
  const [selectedDate, setSelectedDate] = useState(getTodayDateString);
  const [selectedWindowServiceId, setSelectedWindowServiceId] = useState('');
  const [receptionWindows, setReceptionWindows] = useState<ReceptionWindow[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    const loadData = async () => {
      try {
        if (section === 'reception') {
          const [svcRes, apptRes, polRes] = await Promise.all([
            executeRef.current(
              () => getServiceListByHospital(hospitalId, '0', '50', undefined, controller.signal),
              controller.signal,
            ),
            executeRef.current(() => getHospitalAppointments(hospitalId, controller.signal), controller.signal),
            executeRef.current(() => getEffectiveHospitalPolicy(hospitalId, controller.signal), controller.signal),
          ]);
          if (svcRes && !('failed' in svcRes) && svcRes.result) setServices(svcRes.result);
          if (apptRes && !('failed' in apptRes) && apptRes.result) setQueueAppointments(apptRes.result);
          if (polRes && !('failed' in polRes) && polRes.result) setPolicy(polRes.result);
        } else if (section === 'schedules') {
          const [schRes, svcRes] = await Promise.all([
            executeRef.current(
              () => getHospitalSchedules(hospitalId, `${selectedDate}T00:00:00+07:00`, controller.signal),
              controller.signal,
            ),
            executeRef.current(
              () => getServiceListByHospital(hospitalId, '0', '50', undefined, controller.signal),
              controller.signal,
            ),
          ]);
          if (schRes && !('failed' in schRes) && schRes.result) setSchedules(schRes.result);
          if (svcRes && !('failed' in svcRes) && svcRes.result) {
            setServices(svcRes.result);
            setSelectedWindowServiceId((prev) => prev || svcRes.result?.[0]?.id || '');
          }
        } else if (section === 'services') {
          const [deptRes, svcRes] = await Promise.all([
            executeRef.current(() => getHospitalDepartments(hospitalId, controller.signal), controller.signal),
            executeRef.current(
              () => getServiceListByHospital(hospitalId, '0', '50', undefined, controller.signal),
              controller.signal,
            ),
          ]);
          if (deptRes && !('failed' in deptRes) && deptRes.result) setDepartments(deptRes.result);
          if (svcRes && !('failed' in svcRes) && svcRes.result) setServices(svcRes.result);
        } else if (section === 'policies') {
          const [svcRes, polRes] = await Promise.all([
            executeRef.current(
              () => getServiceListByHospital(hospitalId, '0', '50', undefined, controller.signal),
              controller.signal,
            ),
            executeRef.current(
              () => getEffectiveHospitalPolicy(hospitalId, controller.signal, selectedPolicyServiceId || undefined),
              controller.signal,
            ),
          ]);
          if (svcRes && !('failed' in svcRes) && svcRes.result) setServices(svcRes.result);
          if (polRes && !('failed' in polRes) && polRes.result) setPolicy(polRes.result);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadData();
    return () => controller.abort();
  }, [hospitalId, section, dispatchAttempt, selectedDate, selectedPolicyServiceId]);

  useEffect(() => {
    if (section !== 'schedules' || !selectedWindowServiceId || !selectedDate) {
      setReceptionWindows([]);
      return;
    }
    const controller = new AbortController();
    executeRef
      .current(
        () => getReceptionWindows(hospitalId, selectedWindowServiceId, selectedDate, controller.signal),
        controller.signal,
      )
      .then((res) => {
        if (res && !('failed' in res) && res.result) {
          setReceptionWindows(res.result);
        } else if (!controller.signal.aborted) {
          setReceptionWindows([]);
        }
      });
    return () => controller.abort();
  }, [hospitalId, section, selectedWindowServiceId, selectedDate]);

  const hospitalName = hospital?.name ?? 'Bệnh viện đang tác nghiệp';

  if (section === 'reception') {
    const bookedCount = queueAppointments.filter((a) => a.status === 'BOOKED').length;
    const waitingAppointments = queueAppointments
      .filter((a) => a.status === 'WAITING')
      .sort((a, b) => (a.queuePosition ?? Number.MAX_SAFE_INTEGER) - (b.queuePosition ?? Number.MAX_SAFE_INTEGER));
    const waitingCount = waitingAppointments.length;
    const nextWaiting = waitingAppointments[0];
    const completedCount = queueAppointments.filter((a) => a.status === 'COMPLETED').length;
    const noShowCount = queueAppointments.filter((a) => a.status === 'NO_SHOW').length;
    const priorityCount = queueAppointments.filter((a) => a.priorityFlag).length;

    const tz = hospital?.timezone ?? 'Asia/Ho_Chi_Minh';
    const nowParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date());
    const getPart = (type: Intl.DateTimeFormatPartTypes) =>
      nowParts.find((p) => p.type === type)?.value ?? '00';
    const todayDateStr = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
    const nowMinutes = Number(getPart('hour')) * 60 + Number(getPart('minute'));
    const lateLimitMin = Math.min(policy?.checkinLateMin ?? 15, policy?.noShowAfterMin ?? 30);
    const noShowAfterMinLimit = policy?.noShowAfterMin ?? 30;

    const getBookedTiming = (item: HospitalDispatchItem) => {
      const [hh, mm] = item.startTime.split(':').map(Number);
      const startMinutes = (Number.isFinite(hh) ? hh : 0) * 60 + (Number.isFinite(mm) ? mm : 0);
      const isSameDay = item.windowDate === todayDateStr;
      const isPastLateLimitSameDay = isSameDay && nowMinutes > startMinutes + lateLimitMin;
      const isPastNoShowDeadline =
        item.windowDate < todayDateStr || (isSameDay && nowMinutes > startMinutes + noShowAfterMinLimit);
      const isInGracePeriod = isPastLateLimitSameDay && !isPastNoShowDeadline;
      return { isPastLateLimitSameDay, isPastNoShowDeadline, isInGracePeriod };
    };

    const dateScopedAppointments = dateFilter
      ? queueAppointments.filter((a) => a.windowDate === dateFilter)
      : queueAppointments;

    const timeSlotOptions = Array.from(
      new Set(dateScopedAppointments.map((a) => `${a.startTime} – ${a.endTime}`)),
    ).sort();

    const filteredAppointments = dateScopedAppointments.filter((item) => {
      const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
      const matchesPriority = !priorityOnly || item.priorityFlag;
      const itemSlot = `${item.startTime} – ${item.endTime}`;
      const matchesTimeSlot = timeSlotFilter === 'ALL' || itemSlot === timeSlotFilter;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return matchesStatus && matchesPriority && matchesTimeSlot;
      const haystack =
        `${item.bookingCode} ${item.patientName} ${item.patientPhone} ${item.serviceName} ${item.doctorName ?? ''}`.toLowerCase();
      return matchesStatus && matchesPriority && matchesTimeSlot && haystack.includes(q);
    });

    const runDispatchAction = async (appointmentId: string, action: () => Promise<unknown>, successMessage: string) => {
      setDispatchActionId(appointmentId);
      try {
        const res = await action();
        if (res && typeof res === 'object' && 'failed' in res && res.failed) return;
        showToast('Thành công', successMessage, 'success');
        setDispatchAttempt((prev) => prev + 1);
      } finally {
        setDispatchActionId(null);
      }
    };

    const openHistoryModal = async (item: HospitalDispatchItem) => {
      setHistoryTarget(item);
      setHistoryItems([]);
      setHistoryLoading(true);
      try {
        const res = await executeMutation(() => getHospitalAppointmentHistory(hospitalId, item.appointmentId));
        if (res && !('failed' in res) && res.result) {
          setHistoryItems(res.result);
        }
      } finally {
        setHistoryLoading(false);
      }
    };

    const submitStaffCancel = async () => {
      if (!cancelTarget) return;
      const reason = cancelReason.trim();
      if (!reason) {
        showToast('Thiếu lý do', 'Vui lòng nhập lý do hủy lịch khám (BR-1104).', 'warning');
        return;
      }
      const target = cancelTarget;
      setCancelTarget(null);
      setCancelReason('');
      await runDispatchAction(
        target.appointmentId,
        () => executeMutation(() => cancelAppointmentByStaff(hospitalId, target.appointmentId, reason)),
        `Đã hủy lịch khám của ${target.patientName}.`,
      );
    };

    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">Tiếp đón, Check-in &amp; Hàng đợi</h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Check-in, xử lý đến trễ, ưu tiên tiếp nhận, gọi/bỏ lượt, hủy lịch có lý do và theo dõi lịch sử tại {hospitalName}.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-md text-on-surface-variant">
              <ClipboardList size={15} aria-hidden="true" />
              <span>{services.length} dịch vụ</span>
            </span>
            <button
              type="button"
              disabled={!nextWaiting || dispatchActionId !== null}
              onClick={() => {
                if (!nextWaiting) return;
                const nextPosLabel =
                  nextWaiting.queuePosition !== null
                    ? `#${String(nextWaiting.queuePosition).padStart(2, '0')}`
                    : nextWaiting.bookingCode;
                void runDispatchAction(
                  nextWaiting.appointmentId,
                  async () => {
                    const callRes = await executeMutation(() =>
                      callNextQueue(hospitalId, `${nextWaiting.windowDate}T00:00:00+07:00`),
                    );
                    if (!callRes || 'failed' in callRes || !callRes.result) {
                      return callRes;
                    }
                    const calledAppointmentId = callRes.result.appointmentId;
                    return executeMutation(() =>
                      transitionAppointmentStatus(
                        hospitalId,
                        calledAppointmentId,
                        'IN_PROGRESS',
                        'Nhân viên gọi số tiếp theo',
                      ),
                    );
                  },
                  `Đã gọi số tiếp theo ${nextPosLabel} (${nextWaiting.patientName}).`,
                );
              }}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 justify-center whitespace-nowrap"
            >
              <Volume2 size={16} aria-hidden="true" />
              <span>
                {nextWaiting && nextWaiting.queuePosition !== null
                  ? `Gọi số tiếp theo (#${String(nextWaiting.queuePosition).padStart(2, '0')})`
                  : 'Gọi số tiếp theo'}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Chờ check-in (BOOKED)</span>
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">{bookedCount}</span>
            <span className="font-body text-body-sm text-on-surface-variant">Khách đặt lịch chưa đến quầy</span>
          </div>
          <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Đang chờ khám (WAITING)</span>
            <span className="font-headline text-headline-lg text-primary tabular-nums">{waitingCount}</span>
            <span className="font-body text-body-sm text-on-surface-variant">Đã cấp số thứ tự hàng đợi</span>
          </div>
          <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Đã hoàn thành (COMPLETED)</span>
            <span className="font-headline text-headline-lg text-success tabular-nums">{completedCount}</span>
            <span className="font-body text-body-sm text-on-surface-variant">Hoàn tất quy trình khám</span>
          </div>
          <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Vắng mặt (NO_SHOW)</span>
            <span className="font-headline text-headline-lg text-error tabular-nums">{noShowCount}</span>
            <span className="font-body text-body-sm text-on-surface-variant">Quá thời hạn check-in</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] overflow-hidden">
          <div className="p-gutter-md border-b border-outline-variant flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: 'ALL', label: `Tất cả (${queueAppointments.length})` },
                  { key: 'WAITING', label: `Đang chờ (${waitingCount})` },
                  { key: 'BOOKED', label: `Đã đặt (${bookedCount})` },
                  {
                    key: 'IN_PROGRESS',
                    label: `Đang khám (${queueAppointments.filter((a) => a.status === 'IN_PROGRESS').length})`,
                  },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setStatusFilter(chip.key)}
                  className={`inline-flex items-center justify-center px-3 h-8 rounded-[6px] font-label text-label-md transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === chip.key
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={priorityOnly}
                onClick={() => setPriorityOnly((prev) => !prev)}
                className={`inline-flex items-center justify-center px-3 h-8 rounded-[6px] font-label text-label-md transition-colors cursor-pointer whitespace-nowrap ${
                  priorityOnly
                    ? 'bg-tertiary text-on-tertiary'
                    : 'bg-tertiary-container text-on-tertiary-container hover:opacity-90'
                }`}
              >
                Ưu tiên ({priorityCount})
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm">
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Lọc theo ngày khám"
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setTimeSlotFilter('ALL');
                  }}
                  className="h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 font-body text-body-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                />
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFilter('');
                      setTimeSlotFilter('ALL');
                    }}
                    className="inline-flex items-center justify-center h-9 px-2.5 rounded-[6px] border border-outline-variant bg-surface-container-low font-label text-label-sm text-on-surface-variant hover:bg-surface-container cursor-pointer whitespace-nowrap"
                  >
                    Tất cả ngày
                  </button>
                )}
              </div>

              <div className="sm:w-44">
                <SelectDropdown
                  value={timeSlotFilter}
                  onChange={setTimeSlotFilter}
                  ariaLabel="Lọc theo khung giờ"
                  className="text-body-sm"
                  options={[
                    { value: 'ALL', label: 'Tất cả khung giờ' },
                    ...timeSlotOptions.map((slot) => ({ value: slot, label: slot })),
                  ]}
                />
              </div>

              <label className="relative flex items-center sm:w-56">
                <span className="sr-only">Tìm mã đặt lịch hoặc bệnh nhân</span>
                <Search size={18} className="text-on-surface-variant absolute left-3" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm bookingCode, tên BN..."
                  className="w-full rounded-[6px] bg-surface-container-lowest border border-outline-variant pl-9 pr-3 h-9 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                  <th className="py-3 px-4 text-center">Số TT / Mã</th>
                  <th className="py-3 px-4 text-center">Bệnh nhân</th>
                  <th className="py-3 px-4 text-center">Dịch vụ &amp; Khoa</th>
                  <th className="py-3 px-4 text-center">Bác sĩ / Khung giờ</th>
                  <th className="py-3 px-4 text-center">Thanh toán</th>
                  <th className="py-3 px-4 text-center">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container font-body text-body-sm">
                {loading && queueAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 px-4 text-center text-on-surface-variant">
                      Đang tải danh sách tiếp đón và hàng đợi...
                    </td>
                  </tr>
                ) : filteredAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 px-4 text-center text-on-surface-variant">
                      Không có lịch hẹn nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredAppointments.map((item) => {
                    const queueNumber =
                      item.queuePosition !== null ? `#${String(item.queuePosition).padStart(2, '0')}` : null;
                    const busy = dispatchActionId === item.appointmentId;
                    const bookedTiming = item.status === 'BOOKED' ? getBookedTiming(item) : null;
                    return (
                      <tr key={item.appointmentId}>
                        <td className="py-3 px-4">
                          <div className="flex flex-col">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`font-mono text-mono-md tabular-nums ${
                                  queueNumber ? 'text-primary' : 'text-on-surface-variant'
                                }`}
                              >
                                {queueNumber ?? '—'}
                              </span>
                              {item.priorityFlag && (
                                <span className="px-1.5 py-0.5 rounded bg-tertiary-container text-on-tertiary-container font-label text-label-sm">
                                  Ưu tiên
                                </span>
                              )}
                            </div>
                            <span className="group relative inline-flex max-w-28 items-center">
                              <span
                                title={item.bookingCode}
                                className="block truncate font-mono text-mono-sm text-on-surface-variant cursor-help"
                              >
                                {item.bookingCode}
                              </span>
                              <span
                                role="tooltip"
                                className="pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-opacity duration-150 absolute left-0 bottom-full mb-1.5 z-30 whitespace-nowrap rounded-[6px] bg-inverse-surface px-2.5 py-1 font-mono text-mono-sm text-inverse-on-surface shadow-md"
                              >
                                {item.bookingCode}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-on-surface">{item.patientName}</span>
                            <span className="text-on-surface-variant">{item.patientPhone || '—'}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col">
                            <span className="text-on-surface">{item.serviceName}</span>
                            <span className="text-on-surface-variant">{item.departmentName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col">
                            <span className="text-on-surface">{item.doctorName ?? 'Phân bổ theo khoa'}</span>
                            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                              {item.startTime} – {item.endTime} · {item.windowDate}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <DispatchPaymentCell item={item} />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`px-2.5 py-1 rounded-full font-label text-label-sm ${QUEUE_STATUS_BADGE[item.status]}`}
                            >
                              {item.status}
                            </span>
                            {bookedTiming?.isInGracePeriod && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 font-label text-label-sm">
                                Quá hạn check-in · Chờ xử lý
                              </span>
                            )}
                            {item.status === 'WAITING' && item.queueStatus === 'SKIPPED' && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 font-label text-label-sm">
                                Đã bỏ lượt
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {(item.status === 'BOOKED' || item.status === 'CHECKED_IN' || item.status === 'WAITING') && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  const nextPriority = !item.priorityFlag;
                                  void runDispatchAction(
                                    item.appointmentId,
                                    () =>
                                      executeMutation(() =>
                                        setAppointmentPriority(
                                          hospitalId,
                                          item.appointmentId,
                                          nextPriority,
                                          nextPriority ? 'Ưu tiên tiếp nhận theo chỉ định nhân viên' : undefined,
                                        ),
                                      ),
                                    nextPriority
                                      ? `Đã đánh dấu ưu tiên cho ${item.patientName}.`
                                      : `Đã bỏ ưu tiên cho ${item.patientName}.`,
                                  );
                                }}
                                className={`inline-flex items-center justify-center px-2.5 h-8 rounded-[6px] font-label text-label-sm cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                                  item.priorityFlag
                                    ? 'bg-tertiary-container text-on-tertiary-container hover:opacity-90'
                                    : 'bg-surface-container-low text-on-surface border border-outline-variant hover:bg-surface-container'
                                }`}
                              >
                                {item.priorityFlag ? 'Bỏ ưu tiên' : 'Ưu tiên'}
                              </button>
                            )}
                            {['CHECKED_IN', 'WAITING', 'IN_PROGRESS', 'COMPLETED'].includes(item.status) &&
                              !!item.price &&
                              item.paymentStatus !== 'SUCCESS' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void runDispatchAction(
                                      item.appointmentId,
                                      () => executeMutation(() => createCounterPayment(hospitalId, item.appointmentId)),
                                      `Đã ghi nhận thu tiền mặt cho ${item.patientName}.`,
                                    )
                                  }
                                  className="inline-flex items-center justify-center px-2.5 h-8 rounded-[6px] bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-sm hover:bg-surface-container cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  Thu tiền mặt
                                </button>
                              )}
                            {item.status === 'IN_PROGRESS' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runDispatchAction(
                                    item.appointmentId,
                                    () =>
                                      executeMutation(() =>
                                        item.queueEntryId
                                          ? completeQueueEntry(hospitalId, item.queueEntryId)
                                          : transitionAppointmentStatus(hospitalId, item.appointmentId, 'COMPLETED'),
                                      ),
                                    `Đã hoàn thành lượt khám của ${item.patientName}.`,
                                  )
                                }
                                className="inline-flex items-center justify-center px-3 h-8 rounded-[6px] bg-success-container text-on-success-container font-label text-label-sm hover:opacity-90 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                Hoàn thành
                              </button>
                            )}
                            {item.status === 'WAITING' && item.queuePosition !== null && (
                              item.queueStatus === 'SKIPPED' ? (
                                item.queueEntryId && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void runDispatchAction(
                                        item.appointmentId,
                                        () =>
                                          executeMutation(() => restoreQueueEntry(hospitalId, item.queueEntryId!)),
                                        `Đã khôi phục lượt cho ${item.patientName}.`,
                                      )
                                    }
                                    className="inline-flex items-center justify-center px-3 h-8 rounded-[6px] bg-amber-500/15 text-amber-800 border border-amber-500/30 font-label text-label-sm hover:bg-amber-500/25 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Khôi phục lượt
                                  </button>
                                )
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void runDispatchAction(
                                        item.appointmentId,
                                        async () => {
                                          const callRes = await executeMutation(() =>
                                            callQueueByPosition(
                                              hospitalId,
                                              `${item.windowDate}T00:00:00+07:00`,
                                              item.queuePosition!,
                                            ),
                                          );
                                          if (callRes && typeof callRes === 'object' && 'failed' in callRes && callRes.failed) {
                                            return callRes;
                                          }
                                          return executeMutation(() =>
                                            transitionAppointmentStatus(
                                              hospitalId,
                                              item.appointmentId,
                                              'IN_PROGRESS',
                                              'Nhân viên gọi số vào khám',
                                            ),
                                          );
                                        },
                                        `Đã gọi số ${queueNumber} (${item.patientName}).`,
                                      )
                                    }
                                    className="inline-flex items-center justify-center px-3 h-8 rounded-[6px] bg-primary text-on-primary font-label text-label-sm hover:bg-primary-container cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Gọi số {queueNumber}
                                  </button>
                                  {item.queueEntryId && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void runDispatchAction(
                                          item.appointmentId,
                                          () =>
                                            executeMutation(() => skipQueueEntry(hospitalId, item.queueEntryId!)),
                                          `Đã bỏ lượt ${queueNumber} (${item.patientName}).`,
                                        )
                                      }
                                      className="inline-flex items-center justify-center px-2.5 h-8 rounded-[6px] bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-sm hover:bg-surface-container cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                    >
                                      Bỏ lượt
                                    </button>
                                  )}
                                </>
                              )
                            )}
                            {item.status === 'BOOKED' && (
                              <>
                                {bookedTiming?.isPastLateLimitSameDay ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void runDispatchAction(
                                        item.appointmentId,
                                        () =>
                                          executeMutation(() =>
                                            handleLateArrival(hospitalId, item.appointmentId, 'MOVE_TO_END'),
                                          ),
                                        `Đã tiếp nhận trễ và xếp ${item.patientName} vào cuối hàng đợi.`,
                                      )
                                    }
                                    className="inline-flex items-center justify-center px-2.5 h-8 rounded-[6px] bg-amber-500/15 text-amber-800 border border-amber-500/30 font-label text-label-sm hover:bg-amber-500/25 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Nhận trễ (cuối hàng)
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void runDispatchAction(
                                        item.appointmentId,
                                        () =>
                                          executeMutation(() =>
                                            staffCheckInAppointment(hospitalId, item.appointmentId),
                                          ),
                                        `Đã check-in ${item.patientName} vào hàng đợi.`,
                                      )
                                    }
                                    className="inline-flex items-center justify-center px-2.5 h-8 rounded-[6px] bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-sm hover:bg-surface-container cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Check-in
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busy || !bookedTiming?.isPastNoShowDeadline}
                                  title={
                                    bookedTiming?.isPastNoShowDeadline
                                      ? 'Đánh dấu vắng mặt'
                                      : `Chỉ được đánh dấu sau ${noShowAfterMinLimit} phút từ giờ hẹn`
                                  }
                                  onClick={() =>
                                    void runDispatchAction(
                                      item.appointmentId,
                                      () =>
                                        executeMutation(() =>
                                          transitionAppointmentStatus(
                                            hospitalId,
                                            item.appointmentId,
                                            'NO_SHOW',
                                            'Nhân viên đánh dấu vắng mặt',
                                          ),
                                        ),
                                      `Đã đánh dấu NO_SHOW cho ${item.patientName}.`,
                                    )
                                  }
                                  className="inline-flex items-center justify-center px-2.5 h-8 rounded-[6px] bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                                >
                                  NO_SHOW
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setCancelTarget(item);
                                    setCancelReason('');
                                  }}
                                  className="inline-flex items-center justify-center px-2.5 h-8 rounded-[6px] border border-outline-variant bg-surface-container-lowest text-error font-label text-label-sm hover:bg-error-container/40 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  Hủy lịch
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                void openHistoryModal(item);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label text-label-sm hover:bg-surface-container-low cursor-pointer justify-center whitespace-nowrap"
                            >
                              <History size={13} aria-hidden="true" />
                              <span>Lịch sử</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {cancelTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg w-full max-w-md flex flex-col gap-gutter-md shadow-lg">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-on-surface">
                  Hủy lịch khám {cancelTarget.bookingCode}
                </h2>
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="inline-flex items-center justify-center h-8 w-8 rounded-[6px] text-on-surface-variant hover:bg-surface-container"
                  aria-label="Đóng"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                Bệnh nhân: <strong className="text-on-surface">{cancelTarget.patientName}</strong>. Theo quy định
                BR-1104, hủy lịch bởi bệnh viện cần ghi rõ lý do.
              </p>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.currentTarget.value)}
                placeholder="VD: Bác sĩ nghỉ đột xuất / Đổi lịch theo yêu cầu bệnh nhân..."
                className="w-full rounded-[6px] border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-low font-label text-label-md text-on-surface cursor-pointer whitespace-nowrap"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void submitStaffCancel();
                  }}
                  className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] bg-error text-on-error font-label text-label-md cursor-pointer whitespace-nowrap"
                >
                  Xác nhận hủy
                </button>
              </div>
            </div>
          </div>
        )}

        {historyTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg w-full max-w-lg flex flex-col gap-gutter-md shadow-lg max-h-[80vh]">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-on-surface">
                  Lịch sử trạng thái · {historyTarget.bookingCode}
                </h2>
                <button
                  type="button"
                  onClick={() => setHistoryTarget(null)}
                  className="inline-flex items-center justify-center h-8 w-8 rounded-[6px] text-on-surface-variant hover:bg-surface-container"
                  aria-label="Đóng"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="overflow-y-auto flex flex-col gap-2">
                {historyLoading ? (
                  <p className="font-body text-body-sm text-on-surface-variant">Đang tải lịch sử...</p>
                ) : historyItems.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant">Chưa có bản ghi thay đổi trạng thái.</p>
                ) : (
                  historyItems.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-[8px] border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-md text-on-surface">
                          {h.fromStatus ?? 'MỚI'} → {h.toStatus}
                        </span>
                        <span className="font-mono text-mono-sm text-on-surface-variant">
                          {new Date(h.changedAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        Người thực hiện: <span className="font-medium text-on-surface">{h.changedBy}</span>
                      </span>
                      {h.note && <span className="font-body text-body-sm text-on-surface">Ghi chú: {h.note}</span>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  if (section === 'schedules') {
    const tz = hospital?.timezone ?? 'Asia/Ho_Chi_Minh';
    const timeFmt = new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: tz,
    });
    const dateFmt = new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: tz,
    });
    const formatScheduleTime = (iso: string) => {
      const parsed = new Date(iso.split('[')[0]);
      return Number.isNaN(parsed.getTime()) ? iso : timeFmt.format(parsed);
    };
    const formatScheduleDate = (iso: string) => {
      const parsed = new Date(iso.split('[')[0]);
      return Number.isNaN(parsed.getTime()) ? '' : dateFmt.format(parsed);
    };
    const shiftLabelMap: Record<DoctorSchedule['shift'], string> = {
      MORNING: 'Ca sáng (MORNING)',
      AFTERNOON: 'Ca chiều (AFTERNOON)',
      EVENING: 'Ca tối (EVENING)',
    };

    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">Lịch trực &amp; Khung giờ tiếp nhận</h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Tra cứu ca trực bác sĩ và khung tiếp nhận đang mở theo ngày tại {hospitalName}.
            </p>
          </div>
          <label className="flex items-center gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Ngày:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.currentTarget.value)}
              className="rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 h-9 font-mono text-mono-sm text-on-surface"
            />
          </label>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-headline text-title-md text-on-surface">Ca trực bác sĩ</h2>
          {loading && schedules.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">Đang tải lịch trực...</p>
          ) : schedules.length === 0 ? (
            <div className="flex items-start gap-3">
              <CalendarClock size={18} className="text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <p className="font-body text-body-md text-on-surface-variant">
                Chưa có ca trực nào được tạo cho ngày {selectedDate}.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                    <th className="py-2.5 px-4 text-center">Bác sĩ</th>
                    <th className="py-2.5 px-4 text-center">Ca trực</th>
                    <th className="py-2.5 px-4 text-center">Khung giờ</th>
                    <th className="py-2.5 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container font-body text-body-sm">
                  {schedules.map((sch) => {
                    const dateLabel = formatScheduleDate(sch.startTime);
                    return (
                      <tr key={sch.id}>
                        <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface">{sch.doctorId}</td>
                        <td className="py-3 pr-4 font-label text-label-md text-on-surface">
                          {shiftLabelMap[sch.shift] ?? sch.shift}
                        </td>
                        <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {formatScheduleTime(sch.startTime)} – {formatScheduleTime(sch.endTime)}
                          {dateLabel ? ` · ${dateLabel}` : ''}
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${SCHEDULE_STATUS_BADGE[sch.status]}`}
                          >
                            {sch.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-md text-on-surface">Khung tiếp nhận theo dịch vụ</h2>
            <div className="sm:w-80">
              <SelectDropdown
                value={selectedWindowServiceId}
                onChange={setSelectedWindowServiceId}
                ariaLabel="Chọn dịch vụ xem khung giờ"
                options={[
                  { value: '', label: '-- Chọn dịch vụ --' },
                  ...services.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` })),
                ]}
              />
            </div>
          </div>

          {receptionWindows.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant">
              Không có khung tiếp nhận mở cho dịch vụ này vào ngày {selectedDate}.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
              {receptionWindows.map((win) => (
                <div
                  key={win.id}
                  className="rounded-[8px] border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-mono-md text-on-surface tabular-nums">
                      {win.startTime.slice(11, 16)} – {win.endTime.slice(11, 16)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                      {win.status}
                    </span>
                  </div>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Sức chứa: <strong className="text-on-surface">{win.capacity}</strong> · Overbooking tối đa:{' '}
                    <strong className="text-on-surface">{win.overbookingLimit}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  if (section === 'services') {
    const deptNameById = new Map(departments.map((d) => [d.id, `${d.code} — ${d.name}`]));

    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface">Danh mục Khoa &amp; Dịch vụ</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Tra cứu chuyên khoa, thời lượng, mức giá và yêu cầu chọn bác sĩ của {hospitalName} để tư vấn tại quầy.
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center gap-2 text-primary font-label text-label-md">
            <Building2 size={18} aria-hidden="true" />
            <span>Chuyên khoa ({departments.length})</span>
          </div>
          {departments.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant">Chưa có chuyên khoa nào.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {departments.map((dept) => (
                <span
                  key={dept.id}
                  className="px-3 py-1.5 rounded-[8px] border border-outline-variant bg-surface-container-low font-label text-label-md text-on-surface"
                >
                  {dept.code} — {dept.name}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-headline text-title-md text-on-surface">Dịch vụ &amp; Giá tham khảo ({services.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                  <th className="py-2.5 px-4 text-center">Mã</th>
                  <th className="py-2.5 px-4 text-center">Tên dịch vụ</th>
                  <th className="py-2.5 px-4 text-center">Khoa</th>
                  <th className="py-2.5 px-4 text-center">Thời lượng</th>
                  <th className="py-2.5 px-4 text-center">Giá</th>
                  <th className="py-2.5 text-center">Chọn bác sĩ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container font-body text-body-sm">
                {services.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-on-surface-variant">
                      Chưa có dịch vụ nào.
                    </td>
                  </tr>
                ) : (
                  services.map((svc) => (
                    <tr key={svc.id}>
                      <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface">{svc.code}</td>
                      <td className="py-3 pr-4 font-label text-label-md text-on-surface">{svc.name}</td>
                      <td className="py-3 pr-4 text-on-surface-variant">
                        {svc.departmentId ? (deptNameById.get(svc.departmentId) ?? 'Chung') : 'Chung'}
                      </td>
                      <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface-variant">
                        {svc.durationMin ? `${svc.durationMin} phút` : '—'}
                      </td>
                      <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface">
                        {svc.price !== null ? `${svc.price.toLocaleString('vi-VN')} đ` : 'Liên hệ'}
                      </td>
                      <td className="py-3 text-right">
                        <span className="px-2.5 py-0.5 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface">
                          {svc.requiresDoctorSelection ? 'Bắt buộc chọn BS' : 'Bệnh viện phân công'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-md text-on-surface">Chính sách tiếp nhận &amp; Hủy lịch</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Tra cứu các quy tắc đặt lịch, check-in, hủy lịch và no-show đang áp dụng tại {hospitalName} (chỉ đọc).
        </p>
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-lg w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm pb-gutter-md border-b border-surface-container">
          <div className="flex items-center gap-2 text-primary font-label text-label-md">
            <ShieldCheck size={18} aria-hidden="true" />
            <span>
              {policy?.serviceId ? 'Chính sách riêng theo dịch vụ' : 'Chính sách mặc định của bệnh viện'}
            </span>
          </div>
          <div className="flex items-center gap-2 min-w-0 sm:w-80">
            <span className="font-label text-label-sm text-on-surface-variant shrink-0">Áp dụng cho:</span>
            <SelectDropdown
              value={selectedPolicyServiceId}
              onChange={setSelectedPolicyServiceId}
              ariaLabel="Phạm vi chính sách"
              className="bg-surface-container-low py-1.5 text-body-sm"
              options={[
                { value: '', label: 'Mặc định toàn bệnh viện' },
                ...services.map((svc) => ({ value: svc.id, label: `${svc.code} — ${svc.name}` })),
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
          <div className="rounded-[8px] border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Đặt trước tối đa</span>
            <span className="font-headline text-title-lg text-on-surface">{policy?.bookingAdvanceDays ?? 30} ngày</span>
          </div>
          <div className="rounded-[8px] border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Check-in sớm tối đa</span>
            <span className="font-headline text-title-lg text-on-surface">{policy?.checkinEarlyMin ?? 30} phút</span>
          </div>
          <div className="rounded-[8px] border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Check-in trễ tối đa</span>
            <span className="font-headline text-title-lg text-on-surface">{policy?.checkinLateMin ?? 15} phút</span>
          </div>
          <div className="rounded-[8px] border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Hạn hủy lịch trước giờ hẹn</span>
            <span className="font-headline text-title-lg text-on-surface">{policy?.cancelCutoffMin ?? 120} phút</span>
          </div>
          <div className="rounded-[8px] border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Đánh dấu vắng mặt (No-show)</span>
            <span className="font-headline text-title-lg text-on-surface">{policy?.noShowAfterMin ?? 30} phút</span>
          </div>
          <div className="rounded-[8px] border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Đặt vượt sức chứa</span>
            <span className="font-headline text-title-lg text-on-surface">
              {policy?.allowOverbooking ? `Bật (${policy.overbookingLimitPct}%)` : 'Đang tắt'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
