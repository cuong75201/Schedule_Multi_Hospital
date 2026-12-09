import {
  Banknote,
  Bell,
  Building2,
  CalendarClock,
  ClipboardList,
  Clock,
  History,
  Info,
  Pencil,
  Plus,
  ReceiptText,
  Save,
  Search,
  ShieldCheck,
  Users,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useAdminContext } from '@/layout/admin/AdminLayout';
import { useToast } from '@/context/Toast.context';
import useCallApi from '@/hook/useCallApi';
import type { AppointmentStatus, HospitalDispatchItem } from '@/response/AppointmentResponse';
import type { DoctorSchedule } from '@/response/DoctorScheduleResponse';
import type { Department, HospitalPolicy } from '@/response/HospitalDetailResponse';
import type { Service } from '@/response/ServiceResponse';
import {
  callNextQueue,
  callQueueByPosition,
  completeQueueEntry,
  getHospitalAppointments,
  handleLateArrival,
  setAppointmentPriority,
  staffCheckInAppointment,
  transitionAppointmentStatus,
} from '@/service/AppointmentService';
import { getHospitalSchedules } from '@/service/DoctorScheduleService';
import {
  createDepartment,
  getEffectiveHospitalPolicy,
  getHospitalDepartments,
  getServiceListByHospital,
  updateHospital,
  upsertHospitalPolicy,
  upsertServicePolicy,
} from '@/service/TenantService';

export type AdminSection =
  | 'overview'
  | 'hospital'
  | 'services'
  | 'policies'
  | 'staff'
  | 'schedules'
  | 'finance'
  | 'audit';

type HospitalAdminPageProps = {
  section: AdminSection;
};

const QUEUE_STATUS_BADGE: Record<AppointmentStatus, string> = {
  IN_PROGRESS: 'bg-primary-soft text-on-primary-soft',
  WAITING: 'bg-warning-container text-on-warning-container',
  BOOKED: 'bg-surface-container-low text-on-surface',
  CHECKED_IN: 'bg-primary-soft text-on-primary-soft',
  COMPLETED: 'bg-success-container text-on-success-container',
  NO_SHOW: 'bg-error-container text-on-error-container',
  CANCELLED: 'bg-surface-container text-on-surface-variant',
  RESCHEDULED: 'bg-surface-container text-on-surface-variant',
};

const FORMAT_VND = new Intl.NumberFormat('vi-VN');

type WalletTxKind = 'IN' | 'REFUND' | 'WITHDRAW';

const WALLET_TRANSACTIONS: {
  id: string;
  time: string;
  code: string;
  description: string;
  channel: string;
  channelBadgeClass: string;
  amountText: string;
  amountClass: string;
  kind: WalletTxKind;
}[] = [
  {
    id: 'tx-9012',
    time: '08:45 · 07/12',
    code: 'TX-9012',
    description: 'Thu phí khám nội · CP-8042',
    channel: 'VNPay',
    channelBadgeClass: 'bg-primary-soft text-on-primary-soft',
    amountText: '+200.000đ',
    amountClass: 'text-success',
    kind: 'IN',
  },
  {
    id: 'tx-9011',
    time: '08:20 · 07/12',
    code: 'TX-9011',
    description: 'Thu phí ECG · CP-8039',
    channel: 'Tại quầy',
    channelBadgeClass: 'bg-surface-container-low text-on-surface',
    amountText: '+350.000đ',
    amountClass: 'text-success',
    kind: 'IN',
  },
  {
    id: 'tx-9008',
    time: '07:55 · 07/12',
    code: 'TX-9008',
    description: 'Hoàn tiền hủy lịch · CP-8019',
    channel: 'VNPay',
    channelBadgeClass: 'bg-primary-soft text-on-primary-soft',
    amountText: '-350.000đ',
    amountClass: 'text-error',
    kind: 'REFUND',
  },
  {
    id: 'wd-2041',
    time: '16:30 · 05/12',
    code: 'WD-2041',
    description: 'Rút tiền về TK Vietcombank *2201',
    channel: 'Ngân hàng',
    channelBadgeClass: 'bg-surface-container-low text-on-surface',
    amountText: '-20.000.000đ',
    amountClass: 'text-on-surface-variant',
    kind: 'WITHDRAW',
  },
];

function getTodayIsoDateTime(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}T00:00:00+07:00`;
}

export default function HospitalAdminPage({ section }: HospitalAdminPageProps) {
  const { hospitalId, hospital, onHospitalUpdated } = useAdminContext();
  const { showToast } = useToast();
  const { execute } = useCallApi({ showErrorToast: false });
  const { execute: executeMutation } = useCallApi({ showErrorToast: true });
  const executeRef = useRef(execute);
  executeRef.current = execute;

  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [policy, setPolicy] = useState<HospitalPolicy | null>(null);
  const [schedules, setSchedules] = useState<DoctorSchedule[]>([]);
  const [loading, setLoading] = useState(false);

  const [selectedPolicyServiceId, setSelectedPolicyServiceId] = useState('');
  const [bookingAdvanceDays, setBookingAdvanceDays] = useState('30');
  const [allowOverbooking, setAllowOverbooking] = useState(false);
  const [overbookingLimitPct, setOverbookingLimitPct] = useState('0');
  const [preventDuplicateBooking, setPreventDuplicateBooking] = useState(true);
  const [checkinEarlyMin, setCheckinEarlyMin] = useState('30');
  const [checkinLateMin, setCheckinLateMin] = useState('15');
  const [cancelCutoffMin, setCancelCutoffMin] = useState('120');
  const [allowSelfCancelAfterCutoff, setAllowSelfCancelAfterCutoff] = useState(false);
  const [noShowAfterMin, setNoShowAfterMin] = useState('30');
  const [priorityPolicyEnabled, setPriorityPolicyEnabled] = useState(true);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [showCreateDeptForm, setShowCreateDeptForm] = useState(false);
  const [newDeptCode, setNewDeptCode] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [creatingDept, setCreatingDept] = useState(false);

  const [editingHospital, setEditingHospital] = useState(false);
  const [editHospitalName, setEditHospitalName] = useState('');
  const [editHospitalPhone, setEditHospitalPhone] = useState('');
  const [editHospitalAddress, setEditHospitalAddress] = useState('');
  const [editHospitalTimezone, setEditHospitalTimezone] = useState('Asia/Ho_Chi_Minh');
  const [editHospitalStatus, setEditHospitalStatus] = useState<'ACTIVE' | 'INACTIVE' | 'SUSPENDED'>('ACTIVE');
  const [savingHospital, setSavingHospital] = useState(false);

  const [queueAppointments, setQueueAppointments] = useState<HospitalDispatchItem[]>([]);
  const [dispatchActionId, setDispatchActionId] = useState<string | null>(null);
  const [dispatchAttempt, setDispatchAttempt] = useState(0);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'WAITING' | 'BOOKED' | 'IN_PROGRESS'>('ALL');
  const [priorityOnly, setPriorityOnly] = useState(false);
  const [timeSlotFilter, setTimeSlotFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [walletTxFilter, setWalletTxFilter] = useState<'ALL' | WalletTxKind>('ALL');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    const loadData = async () => {
      try {
        if (section === 'overview') {
          const [deptRes, svcRes, apptRes, polRes] = await Promise.all([
            executeRef.current(() => getHospitalDepartments(hospitalId, controller.signal), controller.signal),
            executeRef.current(
              () => getServiceListByHospital(hospitalId, '0', '50', undefined, controller.signal),
              controller.signal,
            ),
            executeRef.current(() => getHospitalAppointments(hospitalId, controller.signal), controller.signal),
            executeRef.current(() => getEffectiveHospitalPolicy(hospitalId, controller.signal), controller.signal),
          ]);
          if (deptRes && !('failed' in deptRes) && deptRes.result) setDepartments(deptRes.result);
          if (svcRes && !('failed' in svcRes) && svcRes.result) setServices(svcRes.result);
          if (apptRes && !('failed' in apptRes) && apptRes.result) setQueueAppointments(apptRes.result);
          if (polRes && !('failed' in polRes) && polRes.result) setPolicy(polRes.result);
        } else if (section === 'hospital' || section === 'services') {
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
          if (polRes && !('failed' in polRes) && polRes.result) {
            const p = polRes.result;
            setPolicy(p);
            setBookingAdvanceDays(String(p.bookingAdvanceDays));
            setAllowOverbooking(Boolean(p.allowOverbooking));
            setOverbookingLimitPct(String(p.overbookingLimitPct ?? 0));
            setPreventDuplicateBooking(Boolean(p.preventDuplicateBooking));
            setCheckinEarlyMin(String(p.checkinEarlyMin));
            setCheckinLateMin(String(p.checkinLateMin));
            setCancelCutoffMin(String(p.cancelCutoffMin));
            setAllowSelfCancelAfterCutoff(Boolean(p.allowSelfCancelAfterCutoff));
            setNoShowAfterMin(String(p.noShowAfterMin));
            setPriorityPolicyEnabled(Boolean(p.priorityPolicyEnabled));
          }
        } else if (section === 'schedules') {
          const schRes = await executeRef.current(
            () => getHospitalSchedules(hospitalId, getTodayIsoDateTime(), controller.signal),
            controller.signal,
          );
          if (schRes && !('failed' in schRes) && schRes.result) setSchedules(schRes.result);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadData();
    return () => controller.abort();
  }, [hospitalId, section, selectedPolicyServiceId, dispatchAttempt]);

  const hospitalName = hospital?.name ?? 'Bệnh viện đang quản lý';

  if (section === 'overview') {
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

    const timeSlotOptions = Array.from(
      new Set(queueAppointments.map((a) => `${a.startTime} – ${a.endTime}`)),
    ).sort();

    const filteredAppointments = queueAppointments.filter((item) => {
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

    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">Điều phối &amp; Hàng đợi hôm nay</h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Theo dõi lượt khám, check-in và phân bổ hàng đợi tại {hospitalName}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary-soft text-on-primary-soft font-label text-label-md">
              <Building2 size={15} aria-hidden="true" />
              <span>{departments.length} chuyên khoa</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-md">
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
                        'Admin gọi số tiếp theo',
                      ),
                    );
                  },
                  `Đã gọi số tiếp theo ${nextPosLabel} (${nextWaiting.patientName}).`,
                );
              }}
              className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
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

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Tổng lịch hẹn</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-headline text-headline-md text-on-surface tabular-nums">
                {queueAppointments.length}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-primary-soft text-on-primary-soft font-label text-label-sm">
                BOOKED: {bookedCount}
              </span>
            </div>
          </div>

          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Đang chờ hàng đợi</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-headline text-headline-md text-primary tabular-nums">{waitingCount}</span>
              <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                WAITING
              </span>
            </div>
          </div>

          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Đã hoàn thành</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-headline text-headline-md text-on-surface tabular-nums">{completedCount}</span>
              <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                COMPLETED
              </span>
            </div>
          </div>

          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Ngoại lệ / Vắng mặt</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-headline text-headline-md text-on-surface tabular-nums">{noShowCount}</span>
              <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-sm">
                NO_SHOW
              </span>
            </div>
          </div>
        </div>

        <section className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden flex flex-col">
          <div className="p-gutter-md border-b border-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Lọc trạng thái lịch hẹn">
              {(
                [
                  { key: 'ALL', label: `Tất cả (${queueAppointments.length})` },
                  { key: 'WAITING', label: 'WAITING' },
                  { key: 'BOOKED', label: 'BOOKED' },
                  { key: 'IN_PROGRESS', label: 'IN_PROGRESS' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setStatusFilter(chip.key)}
                  className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors cursor-pointer ${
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
                className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors cursor-pointer ${
                  priorityOnly
                    ? 'bg-tertiary text-on-tertiary'
                    : 'bg-tertiary-container text-on-tertiary-container hover:opacity-90'
                }`}
              >
                Ưu tiên ({priorityCount})
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm">
              <div className="sm:w-48">
                <SelectDropdown
                  value={timeSlotFilter}
                  onChange={setTimeSlotFilter}
                  ariaLabel="Lọc theo khung giờ"
                  className="py-1.5 text-body-sm"
                  options={[
                    { value: 'ALL', label: 'Tất cả khung giờ' },
                    ...timeSlotOptions.map((slot) => ({ value: slot, label: slot })),
                  ]}
                />
              </div>

              <label className="relative flex items-center sm:w-64">
                <span className="sr-only">Tìm mã đặt lịch hoặc bệnh nhân</span>
                <Search size={18} className="text-on-surface-variant absolute left-3" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm bookingCode, tên BN..."
                  className="w-full rounded-md bg-surface-container-lowest border border-outline-variant pl-9 pr-3 py-1.5 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant font-label text-label-sm text-on-surface-variant">
                  <th className="py-3 px-4">Số TT / Mã</th>
                  <th className="py-3 px-4">Bệnh nhân</th>
                  <th className="py-3 px-4">Dịch vụ &amp; Khoa</th>
                  <th className="py-3 px-4">Bác sĩ / Khung giờ</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container font-body text-body-sm">
                {loading && queueAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-4 text-center text-on-surface-variant">
                      Đang tải danh sách lịch hẹn và hàng đợi...
                    </td>
                  </tr>
                ) : filteredAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-4 text-center text-on-surface-variant">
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
                            <span className="font-mono text-mono-sm text-on-surface-variant">{item.bookingCode}</span>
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
                                          nextPriority ? 'Ưu tiên tiếp nhận theo chỉ định bệnh viện' : undefined,
                                        ),
                                      ),
                                    nextPriority
                                      ? `Đã đánh dấu ưu tiên cho ${item.bookingCode}.`
                                      : `Đã bỏ ưu tiên cho ${item.bookingCode}.`,
                                  );
                                }}
                                className={`px-2.5 py-1.5 rounded-md font-label text-label-sm cursor-pointer disabled:opacity-50 ${
                                  item.priorityFlag
                                    ? 'bg-tertiary-container text-on-tertiary-container hover:opacity-90'
                                    : 'bg-surface-container-low text-on-surface border border-outline-variant hover:bg-surface-container'
                                }`}
                              >
                                {item.priorityFlag ? 'Bỏ ưu tiên' : 'Ưu tiên'}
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
                                    `Đã hoàn thành lượt khám ${item.bookingCode}.`,
                                  )
                                }
                                className="px-3 py-1.5 rounded-md bg-success-container text-on-success-container font-label text-label-sm hover:opacity-90 cursor-pointer disabled:opacity-50"
                              >
                                Hoàn thành
                              </button>
                            )}
                            {item.status === 'WAITING' && item.queuePosition !== null && (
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
                                          'Admin gọi số vào khám',
                                        ),
                                      );
                                    },
                                    `Đã gọi số ${queueNumber} (${item.patientName}).`,
                                  )
                                }
                                className="px-3 py-1.5 rounded-md bg-primary text-on-primary font-label text-label-sm hover:bg-primary-container cursor-pointer disabled:opacity-50"
                              >
                                Gọi số {queueNumber}
                              </button>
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
                                        `Đã tiếp nhận trễ và xếp ${item.bookingCode} vào cuối hàng đợi.`,
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-md bg-amber-500/15 text-amber-800 border border-amber-500/30 font-label text-label-sm hover:bg-amber-500/25 cursor-pointer disabled:opacity-50"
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
                                        `Đã check-in ${item.bookingCode} vào hàng đợi.`,
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-md bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-sm hover:bg-surface-container cursor-pointer disabled:opacity-50"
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
                                            'Admin đánh dấu vắng mặt',
                                          ),
                                        ),
                                      `Đã đánh dấu NO_SHOW cho ${item.bookingCode}.`,
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-md bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  NO_SHOW
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </section>
    );
  }

  if (section === 'hospital') {
    const startEditHospital = () => {
      setEditHospitalName(hospital?.name ?? '');
      setEditHospitalPhone(hospital?.phone ?? '');
      setEditHospitalAddress(hospital?.address ?? '');
      setEditHospitalTimezone(hospital?.timezone ?? 'Asia/Ho_Chi_Minh');
      setEditHospitalStatus(hospital?.status ?? 'ACTIVE');
      setEditingHospital(true);
    };

    const handleUpdateHospital = async (e: React.FormEvent) => {
      e.preventDefault();
      setSavingHospital(true);
      try {
        const res = await executeMutation(() =>
          updateHospital(hospitalId, {
            name: editHospitalName.trim() || null,
            phone: editHospitalPhone.trim() || null,
            address: editHospitalAddress.trim() || null,
            timezone: editHospitalTimezone.trim() || null,
            status: editHospitalStatus,
          }),
        );
        if (res && !('failed' in res) && res.result) {
          onHospitalUpdated(res.result);
          setEditingHospital(false);
          showToast('Thành công', 'Đã cập nhật thông tin bệnh viện.', 'success');
        }
      } finally {
        setSavingHospital(false);
      }
    };

    const handleCreateDepartment = async (e: React.FormEvent) => {
      e.preventDefault();
      const code = newDeptCode.trim();
      const name = newDeptName.trim();
      if (!code || !name) {
        showToast('Thiếu thông tin', 'Vui lòng nhập đầy đủ mã khoa và tên chuyên khoa.', 'warning');
        return;
      }

      setCreatingDept(true);
      try {
        const res = await executeMutation(() => createDepartment(hospitalId, { code, name }));
        if (res && !('failed' in res) && res.result) {
          const created = res.result;
          setDepartments((prev) => [...prev, created]);
          setNewDeptCode('');
          setNewDeptName('');
          setShowCreateDeptForm(false);
          showToast('Thành công', `Đã thêm chuyên khoa ${created.name}.`, 'success');
        }
      } finally {
        setCreatingDept(false);
      }
    };

    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">Hồ sơ Bệnh viện &amp; Chuyên khoa</h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Thông tin cơ sở, địa chỉ, trạng thái vận hành và danh sách chuyên khoa.
            </p>
          </div>
          {!editingHospital && (
            <button
              type="button"
              onClick={startEditHospital}
              className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface hover:bg-surface-container transition-colors cursor-pointer self-start"
            >
              <Pencil size={15} aria-hidden="true" />
              <span>Sửa thông tin</span>
            </button>
          )}
        </div>

        {editingHospital ? (
          <form
            onSubmit={handleUpdateHospital}
            className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Tên bệnh viện</span>
                <input
                  type="text"
                  maxLength={255}
                  value={editHospitalName}
                  onChange={(e) => setEditHospitalName(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Số điện thoại</span>
                <input
                  type="text"
                  maxLength={20}
                  value={editHospitalPhone}
                  onChange={(e) => setEditHospitalPhone(e.target.value)}
                  placeholder="Ví dụ: 02438253531"
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-mono-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Múi giờ</span>
                <input
                  type="text"
                  value={editHospitalTimezone}
                  onChange={(e) => setEditHospitalTimezone(e.target.value)}
                  placeholder="Asia/Ho_Chi_Minh"
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-mono-md text-on-surface"
                />
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Trạng thái</span>
                <SelectDropdown
                  value={editHospitalStatus}
                  onChange={(val) => setEditHospitalStatus(val as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED')}
                  ariaLabel="Trạng thái bệnh viện"
                  className="bg-surface-container-low"
                  options={[
                    { value: 'ACTIVE', label: 'ACTIVE' },
                    { value: 'INACTIVE', label: 'INACTIVE' },
                    { value: 'SUSPENDED', label: 'SUSPENDED' },
                  ]}
                />
              </div>

              <label className="flex flex-col gap-1 md:col-span-2">
                <span className="font-label text-label-md text-on-surface">Địa chỉ</span>
                <input
                  type="text"
                  maxLength={500}
                  value={editHospitalAddress}
                  onChange={(e) => setEditHospitalAddress(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-md text-on-surface"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-gutter-sm pt-2 border-t border-surface-container">
              <button
                type="button"
                onClick={() => setEditingHospital(false)}
                className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface hover:bg-surface-container cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingHospital}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container cursor-pointer disabled:opacity-50"
              >
                <Save size={16} aria-hidden="true" />
                <span>{savingHospital ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">Mã bệnh viện</span>
              <span className="font-mono text-mono-md text-on-surface">{hospital?.code ?? '—'}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">Tên bệnh viện</span>
              <span className="font-title text-title-md text-on-surface">{hospitalName}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">Số điện thoại</span>
              <span className="font-body text-body-md text-on-surface">{hospital?.phone ?? 'Chưa cập nhật'}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">Múi giờ</span>
              <span className="font-mono text-mono-md text-on-surface">{hospital?.timezone ?? 'Asia/Ho_Chi_Minh'}</span>
            </div>
            <div className="flex flex-col gap-1 md:col-span-2">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">Địa chỉ</span>
              <span className="font-body text-body-md text-on-surface">{hospital?.address ?? 'Chưa cập nhật địa chỉ'}</span>
            </div>
          </div>
        )}

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-lg text-on-surface">Danh sách chuyên khoa ({departments.length})</h2>
            <button
              type="button"
              onClick={() => setShowCreateDeptForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer self-start"
            >
              <Plus size={16} aria-hidden="true" />
              <span>Thêm chuyên khoa</span>
            </button>
          </div>

          {showCreateDeptForm && (
            <form
              onSubmit={handleCreateDepartment}
              className="rounded-lg border border-outline-variant bg-surface-container-low p-gutter-md flex flex-col gap-gutter-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Mã khoa</span>
                  <input
                    type="text"
                    required
                    value={newDeptCode}
                    onChange={(e) => setNewDeptCode(e.target.value)}
                    placeholder="Ví dụ: NOI, TIM, SAN"
                    className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 font-mono text-mono-md text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Tên chuyên khoa</span>
                  <input
                    type="text"
                    required
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    placeholder="Ví dụ: Khoa Nội tổng quát"
                    className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body text-body-md text-on-surface"
                  />
                </label>
              </div>
              <div className="flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setShowCreateDeptForm(false)}
                  className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface hover:bg-surface-container cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creatingDept}
                  className="px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container cursor-pointer disabled:opacity-50"
                >
                  {creatingDept ? 'Đang tạo...' : 'Tạo chuyên khoa'}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <p className="font-body text-body-md text-on-surface-variant">Đang tải danh sách chuyên khoa...</p>
          ) : departments.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">Chưa có chuyên khoa nào được khai báo.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant text-on-surface-variant font-label text-label-md">
                    <th className="py-2.5 pr-4">Mã khoa</th>
                    <th className="py-2.5 pr-4">Tên chuyên khoa</th>
                    <th className="py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {departments.map((dept) => (
                    <tr key={dept.id} className="font-body text-body-md">
                      <td className="py-3 pr-4 font-mono text-mono-sm text-primary">{dept.code}</td>
                      <td className="py-3 pr-4 text-on-surface font-medium">{dept.name}</td>
                      <td className="py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                            dept.status === 'ACTIVE'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {dept.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    );
  }

  if (section === 'services') {
    const departmentMap = new Map(departments.map((d) => [d.id, d.name]));

    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">Dịch vụ khám &amp; Bảng giá</h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Danh mục dịch vụ y tế, thời lượng khám, đơn giá và yêu cầu chọn bác sĩ.
            </p>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer self-start"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Thêm dịch vụ</span>
          </button>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg">
          {loading ? (
            <p className="font-body text-body-md text-on-surface-variant">Đang tải danh sách dịch vụ...</p>
          ) : services.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">Bệnh viện chưa có dịch vụ nào.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant text-on-surface-variant font-label text-label-md">
                    <th className="py-2.5 pr-4">Mã</th>
                    <th className="py-2.5 pr-4">Tên dịch vụ</th>
                    <th className="py-2.5 pr-4">Chuyên khoa</th>
                    <th className="py-2.5 pr-4">Thời lượng</th>
                    <th className="py-2.5 pr-4">Đơn giá</th>
                    <th className="py-2.5 pr-4">Chọn bác sĩ</th>
                    <th className="py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {services.map((service) => (
                    <tr key={service.id} className="font-body text-body-md">
                      <td className="py-3 pr-4 font-mono text-mono-sm text-primary">{service.code}</td>
                      <td className="py-3 pr-4 font-medium text-on-surface">{service.name}</td>
                      <td className="py-3 pr-4 text-on-surface-variant">
                        {service.departmentId ? departmentMap.get(service.departmentId) ?? '—' : 'Chung'}
                      </td>
                      <td className="py-3 pr-4 font-mono text-mono-sm">
                        {service.durationMin ? `${service.durationMin} phút` : '—'}
                      </td>
                      <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface">
                        {service.price != null ? `${FORMAT_VND.format(service.price)} đ` : 'Liên hệ'}
                      </td>
                      <td className="py-3 pr-4">
                        <span className="font-label text-label-sm text-on-surface-variant">
                          {service.requiresDoctorSelection ? 'Bắt buộc' : 'Tự động'}
                        </span>
                      </td>
                      <td className="py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                            service.status === 'ACTIVE'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {service.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    );
  }

  if (section === 'policies') {
    const handleSavePolicy = async () => {
      const payload = {
        serviceId: selectedPolicyServiceId || null,
        bookingAdvanceDays: Math.max(0, Number.parseInt(bookingAdvanceDays, 10) || 0),
        allowOverbooking,
        overbookingLimitPct: Math.min(100, Math.max(0, Number.parseFloat(overbookingLimitPct) || 0)),
        preventDuplicateBooking,
        checkinEarlyMin: Math.max(0, Number.parseInt(checkinEarlyMin, 10) || 0),
        checkinLateMin: Math.max(0, Number.parseInt(checkinLateMin, 10) || 0),
        cancelCutoffMin: Math.max(0, Number.parseInt(cancelCutoffMin, 10) || 0),
        allowSelfCancelAfterCutoff,
        noShowAfterMin: Math.max(0, Number.parseInt(noShowAfterMin, 10) || 0),
      };

      setSavingPolicy(true);
      try {
        const res = await executeMutation(() =>
          selectedPolicyServiceId
            ? upsertServicePolicy(hospitalId, selectedPolicyServiceId, payload)
            : upsertHospitalPolicy(hospitalId, payload),
        );
        if (res && !('failed' in res) && res.result) {
          setPolicy(res.result);
          showToast('Thành công', 'Đã lưu cấu hình chính sách tiếp nhận.', 'success');
        }
      } finally {
        setSavingPolicy(false);
      }
    };

    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface">Chính sách tiếp nhận &amp; Hủy lịch</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Thiết lập quy tắc đặt lịch, check-in, hủy lịch, vắng mặt và đặt vượt cho {hospitalName}.
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-lg w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm pb-gutter-md border-b border-surface-container">
            <div className="flex items-center gap-2 text-primary font-label text-label-md">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                {policy
                  ? policy.serviceId
                    ? 'Đang áp dụng chính sách riêng theo dịch vụ'
                    : 'Đang áp dụng chính sách mặc định của bệnh viện'
                  : 'Đang dùng chính sách mặc định'}
              </span>
            </div>

            <div className="flex items-center gap-2 min-w-0 sm:w-80">
              <span className="font-label text-label-sm text-on-surface-variant shrink-0">Áp dụng cho:</span>
              <SelectDropdown
                value={selectedPolicyServiceId}
                onChange={setSelectedPolicyServiceId}
                ariaLabel="Phạm vi áp dụng chính sách"
                className="bg-surface-container-low py-1.5 text-body-sm"
                options={[
                  { value: '', label: 'Mặc định toàn bệnh viện' },
                  ...services.map((svc) => ({
                    value: svc.id,
                    label: `${svc.code} — ${svc.name}`,
                  })),
                ]}
              />
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <h2 className="font-label text-label-md text-on-surface-variant uppercase tracking-wider">
              Giới hạn thời gian &amp; Sức chứa
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Đặt trước tối đa</span>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min={0}
                    value={bookingAdvanceDays}
                    onChange={(e) => setBookingAdvanceDays(e.target.value)}
                    className="w-full rounded-md border border-outline-variant bg-surface-container-low pl-3 pr-14 py-2 font-mono text-mono-md text-on-surface"
                  />
                  <span className="absolute right-3 font-body text-body-sm text-on-surface-variant pointer-events-none">
                    ngày
                  </span>
                </div>
                <span className="font-body text-body-sm text-on-surface-variant">Mặc định: 30 ngày</span>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Check-in sớm tối đa</span>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min={0}
                    value={checkinEarlyMin}
                    onChange={(e) => setCheckinEarlyMin(e.target.value)}
                    className="w-full rounded-md border border-outline-variant bg-surface-container-low pl-3 pr-14 py-2 font-mono text-mono-md text-on-surface"
                  />
                  <span className="absolute right-3 font-body text-body-sm text-on-surface-variant pointer-events-none">
                    phút
                  </span>
                </div>
                <span className="font-body text-body-sm text-on-surface-variant">Trước giờ hẹn · Mặc định: 30 phút</span>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Check-in trễ tối đa</span>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min={0}
                    value={checkinLateMin}
                    onChange={(e) => setCheckinLateMin(e.target.value)}
                    className="w-full rounded-md border border-outline-variant bg-surface-container-low pl-3 pr-14 py-2 font-mono text-mono-md text-on-surface"
                  />
                  <span className="absolute right-3 font-body text-body-sm text-on-surface-variant pointer-events-none">
                    phút
                  </span>
                </div>
                <span className="font-body text-body-sm text-on-surface-variant">Sau giờ hẹn · Mặc định: 15 phút</span>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Hạn hủy lịch trước giờ hẹn</span>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min={0}
                    value={cancelCutoffMin}
                    onChange={(e) => setCancelCutoffMin(e.target.value)}
                    className="w-full rounded-md border border-outline-variant bg-surface-container-low pl-3 pr-14 py-2 font-mono text-mono-md text-on-surface"
                  />
                  <span className="absolute right-3 font-body text-body-sm text-on-surface-variant pointer-events-none">
                    phút
                  </span>
                </div>
                <span className="font-body text-body-sm text-on-surface-variant">Mặc định: 120 phút</span>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Đánh dấu vắng mặt (No-show)</span>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min={0}
                    value={noShowAfterMin}
                    onChange={(e) => setNoShowAfterMin(e.target.value)}
                    className="w-full rounded-md border border-outline-variant bg-surface-container-low pl-3 pr-14 py-2 font-mono text-mono-md text-on-surface"
                  />
                  <span className="absolute right-3 font-body text-body-sm text-on-surface-variant pointer-events-none">
                    phút
                  </span>
                </div>
                <span className="font-body text-body-sm text-on-surface-variant">Sau giờ hẹn · Mặc định: 30 phút</span>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Giới hạn đặt vượt</span>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    disabled={!allowOverbooking}
                    value={overbookingLimitPct}
                    onChange={(e) => setOverbookingLimitPct(e.target.value)}
                    className="w-full rounded-md border border-outline-variant bg-surface-container-low pl-3 pr-10 py-2 font-mono text-mono-md text-on-surface disabled:opacity-50"
                  />
                  <span className="absolute right-3 font-body text-body-sm text-on-surface-variant pointer-events-none">
                    %
                  </span>
                </div>
                <span className="font-body text-body-sm text-on-surface-variant">
                  {allowOverbooking ? 'Tỷ lệ vượt sức chứa (0 – 100%)' : 'Bật đặt vượt bên dưới để chỉnh'}
                </span>
              </label>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <h2 className="font-label text-label-md text-on-surface-variant uppercase tracking-wider">
              Tùy chọn vận hành
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex items-start gap-3 p-3.5 rounded-lg border border-outline-variant bg-surface-container-low hover:border-outline transition-colors cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowOverbooking}
                  onChange={(e) => setAllowOverbooking(e.target.checked)}
                  className="mt-1 rounded border-outline text-primary"
                />
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-md text-on-surface">Cho phép đặt vượt sức chứa</span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Nhận thêm lịch khám vượt quá sức chứa tiêu chuẩn theo tỷ lệ giới hạn.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3.5 rounded-lg border border-outline-variant bg-surface-container-low hover:border-outline transition-colors cursor-pointer">
                <input
                  type="checkbox"
                  checked={preventDuplicateBooking}
                  onChange={(e) => setPreventDuplicateBooking(e.target.checked)}
                  className="mt-1 rounded border-outline text-primary"
                />
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-md text-on-surface">Chặn đặt lịch trùng</span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Ngăn bệnh nhân tạo các lịch khám bị trùng lặp.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3.5 rounded-lg border border-outline-variant bg-surface-container-low hover:border-outline transition-colors cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowSelfCancelAfterCutoff}
                  onChange={(e) => setAllowSelfCancelAfterCutoff(e.target.checked)}
                  className="mt-1 rounded border-outline text-primary"
                />
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-md text-on-surface">Cho phép tự hủy sau hạn</span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Bệnh nhân vẫn có thể tự hủy lịch sau khi quá thời hạn hủy.
                  </span>
                </div>
              </label>

              <div className="flex items-start gap-3 p-3.5 rounded-lg border border-outline-variant bg-surface-container-low/70">
                <input
                  type="checkbox"
                  checked={priorityPolicyEnabled}
                  readOnly
                  disabled
                  className="mt-1 rounded border-outline text-primary"
                />
                <div className="flex flex-col gap-0.5 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-on-surface">Chính sách ưu tiên tiếp nhận</span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-sm ${
                        priorityPolicyEnabled
                          ? 'bg-emerald-500/10 text-emerald-700'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {priorityPolicyEnabled ? 'Đang bật' : 'Đang tắt'}
                    </span>
                  </div>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Cho phép nhân viên đánh dấu ưu tiên trong quy trình tiếp nhận.
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-gutter-sm border-t border-surface-container gap-2">
            <span className="font-body text-body-sm text-on-surface-variant">
              {policy?.id
                ? `Mã cấu hình: ${policy.id}`
                : 'Chưa có bản ghi riêng — hệ thống đang dùng cấu hình mặc định'}
            </span>
            <button
              type="button"
              disabled={savingPolicy || loading}
              onClick={handleSavePolicy}
              className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save size={16} aria-hidden="true" />
              <span>{savingPolicy ? 'Đang lưu...' : 'Lưu chính sách'}</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (section === 'staff') {
    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">Nhân sự &amp; Bác sĩ</h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Quản lý quyền ADMIN / STAFF và hồ sơ bác sĩ trực thuộc {hospitalName}.
            </p>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer self-start"
          >
            <Users size={16} aria-hidden="true" />
            <span>Thêm nhân sự</span>
          </button>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg flex items-start gap-3">
          <Info size={18} className="text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-body text-body-md text-on-surface-variant">
            Danh sách nhân sự và gán bác sĩ theo chuyên khoa sẽ được đồng bộ từ endpoint{' '}
            <code className="font-mono text-mono-sm text-on-surface">/api/hospitals/{hospitalId}/staff</code>.
          </p>
        </div>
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
    const formatScheduleTime = (value: string) => {
      const parsed = new Date(value.split('[')[0]);
      return Number.isNaN(parsed.getTime()) ? value : timeFmt.format(parsed);
    };
    const formatScheduleDate = (value: string) => {
      const parsed = new Date(value.split('[')[0]);
      return Number.isNaN(parsed.getTime()) ? '' : dateFmt.format(parsed);
    };
    const shiftLabelMap = {
      MORNING: 'Ca sáng (MORNING)',
      AFTERNOON: 'Ca chiều (AFTERNOON)',
      EVENING: 'Ca tối (EVENING)',
    } as const;

    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface">Lịch trực &amp; Khung giờ tiếp nhận</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Ca trực bác sĩ và cấu hình sức chứa theo khung giờ hôm nay.
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg">
          {loading ? (
            <p className="font-body text-body-md text-on-surface-variant">Đang tải lịch trực...</p>
          ) : schedules.length === 0 ? (
            <div className="flex items-center gap-3 text-on-surface-variant">
              <CalendarClock size={18} className="text-primary shrink-0" aria-hidden="true" />
              <p className="font-body text-body-md">Chưa có ca trực nào được ghi nhận cho ngày hôm nay.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant text-on-surface-variant font-label text-label-md">
                    <th className="py-2.5 pr-4">Bác sĩ</th>
                    <th className="py-2.5 pr-4">Ca trực</th>
                    <th className="py-2.5 pr-4">Khung giờ</th>
                    <th className="py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {schedules.map((sch) => {
                    const dateLabel = formatScheduleDate(sch.startTime);
                    return (
                      <tr key={sch.id} className="font-body text-body-md">
                        <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface">{sch.doctorId}</td>
                        <td className="py-3 pr-4 font-label text-label-md">
                          {shiftLabelMap[sch.shift] ?? sch.shift}
                        </td>
                        <td className="py-3 pr-4 font-mono text-mono-sm">
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <Clock size={14} aria-hidden="true" />
                            <span>
                              {formatScheduleTime(sch.startTime)} – {formatScheduleTime(sch.endTime)}
                              {dateLabel ? ` · ${dateLabel}` : ''}
                            </span>
                          </span>
                        </td>
                        <td className="py-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                              sch.status === 'ACTIVE'
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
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
      </section>
    );
  }

  if (section === 'finance') {
    const visibleTransactions =
      walletTxFilter === 'ALL'
        ? WALLET_TRANSACTIONS
        : WALLET_TRANSACTIONS.filter((tx) => tx.kind === walletTxFilter);

    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">
              Tài chính, Ví bệnh viện &amp; Hóa đơn nền tảng
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant">
              Theo dõi doanh thu VNPay &amp; tại quầy, biến động ví (WalletTransaction), yêu cầu rút tiền và hóa đơn tháng.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container transition-colors duration-state-change cursor-pointer"
            >
              <ReceiptText size={18} className="text-primary" aria-hidden="true" />
              <span>Hoàn tiền giao dịch</span>
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors duration-state-change cursor-pointer"
            >
              <Banknote size={18} aria-hidden="true" />
              <span>Tạo yêu cầu rút tiền</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Số dư ví (HospitalWallet)</span>
            <span className="font-mono text-headline-md text-primary tabular-nums">48.500.000đ</span>
            <span className="font-body text-body-sm text-success">Sẵn sàng rút về tài khoản</span>
          </div>

          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Doanh thu Online (VNPay)</span>
            <span className="font-mono text-headline-md text-on-surface tabular-nums">85.950.000đ</span>
            <span className="font-body text-body-sm text-on-surface-variant">68% tổng doanh thu tháng</span>
          </div>

          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Doanh thu Tại quầy</span>
            <span className="font-mono text-headline-md text-on-surface tabular-nums">40.450.000đ</span>
            <span className="font-body text-body-sm text-on-surface-variant">32% tổng doanh thu tháng</span>
          </div>

          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Hóa đơn tháng (MonthlyInvoice)</span>
            <span className="font-mono text-headline-md text-on-surface tabular-nums">3.792.000đ</span>
            <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm self-start">
              Chờ đối soát · Hạn 10/12
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
            <section className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden flex flex-col">
              <div className="p-gutter-md border-b border-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                <div className="flex flex-col">
                  <h2 className="font-headline text-title-md text-on-surface">
                    Biến động số dư ví (WalletTransaction)
                  </h2>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Ghi nhận thu phí khám, hoàn tiền và rút tiền theo thời gian thực
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc loại giao dịch">
                  {(
                    [
                      { key: 'ALL', label: 'Tất cả' },
                      { key: 'IN', label: 'Thu phí' },
                      { key: 'REFUND', label: 'Hoàn tiền' },
                      { key: 'WITHDRAW', label: 'Rút tiền' },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setWalletTxFilter(chip.key)}
                      className={`px-3 py-1 rounded-full font-label text-label-sm transition-colors cursor-pointer ${
                        walletTxFilter === chip.key
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant font-label text-label-sm text-on-surface-variant">
                      <th className="py-3 px-4">Thời gian / Mã</th>
                      <th className="py-3 px-4">Nội dung giao dịch</th>
                      <th className="py-3 px-4">Kênh</th>
                      <th className="py-3 px-4 text-right">Số tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container font-body text-body-sm">
                    {visibleTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-3 px-4">
                          <div className="flex flex-col">
                            <span className="font-mono text-mono-sm text-on-surface">{tx.time}</span>
                            <span className="font-mono text-mono-sm text-on-surface-variant">{tx.code}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">{tx.description}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded font-label text-label-sm ${tx.channelBadgeClass}`}>
                            {tx.channel}
                          </span>
                        </td>
                        <td className={`py-3 px-4 text-right font-mono tabular-nums ${tx.amountClass}`}>
                          {tx.amountText}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-on-surface">
                  Yêu cầu rút tiền gần đây (WithdrawalRequest)
                </h2>
                <span className="font-body text-body-sm text-on-surface-variant">2 yêu cầu</span>
              </div>

              <div className="rounded-lg border border-surface-container p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-on-surface">WD-2045 · Chờ duyệt giải ngân</span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Vietcombank · STK 1029 8844 2201 · Tạo lúc 09:10 07/12
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-mono-md text-on-surface tabular-nums">15.000.000đ</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                    PENDING
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-surface-container p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-on-surface">WD-2041 · Đã chuyển khoản</span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Vietcombank · STK 1029 8844 2201 · Hoàn tất 05/12
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-mono-md text-on-surface tabular-nums">20.000.000đ</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                    COMPLETED
                  </span>
                </div>
              </div>
            </section>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
            <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-on-surface">Cổng thanh toán Merchant</h2>
                <button type="button" className="font-label text-label-sm text-primary hover:underline cursor-pointer">
                  Thêm cổng
                </button>
              </div>

              <div className="rounded-lg bg-surface-container-low p-3 flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-on-surface">Ví VNPay / VNPAY-QR</span>
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    TMN_CODE: {hospital?.code ?? 'ANSINH01'}
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                  ACTIVE
                </span>
              </div>

              <div className="rounded-lg bg-surface-container-low p-3 flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-on-surface">Thanh toán tại quầy</span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Đối soát tự động theo ca tiếp nhận
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                  ACTIVE
                </span>
              </div>
            </section>

            <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-on-surface">Hóa đơn tháng</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                  Chờ thanh toán
                </span>
              </div>

              <div className="flex flex-col gap-2 font-body text-body-sm">
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Kỳ đối soát</span>
                  <span className="font-mono text-on-surface">11/2026</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Tổng lượt đặt lịch hợp lệ</span>
                  <span className="font-mono text-on-surface tabular-nums">1.264 lượt</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-surface-container">
                  <span className="font-label text-label-md text-on-surface">Phí nền tảng (3%)</span>
                  <span className="font-mono text-title-md text-primary tabular-nums">3.792.000đ</span>
                </div>
              </div>

              <button
                type="button"
                className="w-full py-2.5 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors duration-state-change cursor-pointer"
              >
                Thanh toán hóa đơn 3.792.000đ
              </button>
            </section>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-md text-on-surface">Kiểm toán &amp; Thông báo</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Nhật ký thao tác quản trị và trạng thái gửi thông báo tới bệnh nhân.
        </p>
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center gap-2 text-on-surface font-headline text-title-md">
          <History size={18} className="text-primary" aria-hidden="true" />
          <span>Nhật ký hệ thống (Audit Log)</span>
        </div>
        <div className="rounded-lg border border-outline-variant bg-surface-container-low p-gutter-md flex items-center gap-3 text-on-surface-variant">
          <Bell size={18} className="text-primary shrink-0" aria-hidden="true" />
          <p className="font-body text-body-md">
            Chưa có bản ghi kiểm toán mới trong phiên làm việc hiện tại cho {hospitalName}.
          </p>
        </div>
      </div>
    </section>
  );
}
