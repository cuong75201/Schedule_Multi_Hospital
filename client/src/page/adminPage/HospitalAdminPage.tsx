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
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useAdminContext } from '@/layout/admin/AdminLayout';
import { useToast } from '@/context/Toast.context';
import useCallApi from '@/hook/useCallApi';
import type { DoctorSchedule } from '@/response/DoctorScheduleResponse';
import type { Department, HospitalPolicy } from '@/response/HospitalDetailResponse';
import type { Service } from '@/response/ServiceResponse';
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

type QueueAppointmentStatus = 'IN_PROGRESS' | 'WAITING' | 'BOOKED' | 'COMPLETED' | 'NO_SHOW' | 'CANCELLED';

type QueueAppointmentItem = {
  id: string;
  queueNumber: string | null;
  priority: boolean;
  bookingCode: string;
  patientName: string;
  phone: string;
  serviceName: string;
  departmentName: string;
  doctorName: string;
  timeRange: string;
  status: QueueAppointmentStatus;
};

const INITIAL_QUEUE_APPOINTMENTS: QueueAppointmentItem[] = [
  {
    id: 'appt-8041',
    queueNumber: '#04',
    priority: false,
    bookingCode: 'CP-8041',
    patientName: 'Trần Văn Hùng',
    phone: '0903 112 458',
    serviceName: 'Khám nội tổng quát',
    departmentName: 'Khoa Nội (NOI)',
    doctorName: 'BS. Nguyễn An',
    timeRange: '08:00 – 08:30',
    status: 'IN_PROGRESS',
  },
  {
    id: 'appt-8042',
    queueNumber: '#05',
    priority: true,
    bookingCode: 'CP-8042',
    patientName: 'Nguyễn Thị Mai',
    phone: '0918 774 309',
    serviceName: 'Khám nội tổng quát',
    departmentName: 'Khoa Nội (NOI)',
    doctorName: 'BS. Nguyễn An',
    timeRange: '08:30 – 09:00',
    status: 'WAITING',
  },
  {
    id: 'appt-8043',
    queueNumber: '#06',
    priority: false,
    bookingCode: 'CP-8043',
    patientName: 'Lê Hoàng Nam',
    phone: '0932 665 120',
    serviceName: 'Tái khám Nội tiết',
    departmentName: 'Khoa Nội (NOI)',
    doctorName: 'BS. Phạm Thu Hà',
    timeRange: '08:30 – 09:00',
    status: 'WAITING',
  },
  {
    id: 'appt-8044',
    queueNumber: null,
    priority: false,
    bookingCode: 'CP-8044',
    patientName: 'Phạm Minh Tú',
    phone: '0987 401 992',
    serviceName: 'Khám nội tổng quát',
    departmentName: 'Khoa Nội (NOI)',
    doctorName: 'Phân bổ theo khoa',
    timeRange: '09:00 – 09:30',
    status: 'BOOKED',
  },
  {
    id: 'appt-8045',
    queueNumber: null,
    priority: false,
    bookingCode: 'CP-8045',
    patientName: 'Võ Ngọc Lan',
    phone: '0914 228 765',
    serviceName: 'Khám & điện tâm đồ',
    departmentName: 'Khoa Tim mạch (TIM)',
    doctorName: 'BS. Trần Linh',
    timeRange: '09:30 – 10:10',
    status: 'BOOKED',
  },
];

const QUEUE_STATUS_BADGE: Record<QueueAppointmentStatus, string> = {
  IN_PROGRESS: 'bg-primary-soft text-on-primary-soft',
  WAITING: 'bg-warning-container text-on-warning-container',
  BOOKED: 'bg-surface-container-low text-on-surface',
  COMPLETED: 'bg-success-container text-on-success-container',
  NO_SHOW: 'bg-error-container text-on-error-container',
  CANCELLED: 'bg-surface-container text-on-surface-variant',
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

  const [queueAppointments, setQueueAppointments] = useState<QueueAppointmentItem[]>(INITIAL_QUEUE_APPOINTMENTS);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'WAITING' | 'BOOKED' | 'IN_PROGRESS'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [walletTxFilter, setWalletTxFilter] = useState<'ALL' | WalletTxKind>('ALL');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    const loadData = async () => {
      try {
        if (section === 'hospital' || section === 'services' || section === 'overview') {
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
  }, [hospitalId, section, selectedPolicyServiceId]);

  const hospitalName = hospital?.name ?? 'Bệnh viện đang quản lý';

  if (section === 'overview') {
    return (
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">Điều phối &amp; Hàng đợi hôm nay</h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Theo dõi lượt khám, check-in và phân bổ hàng đợi tại {hospitalName}.
            </p>
          </div>
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary-soft text-on-primary-soft font-label text-label-md">
              <Building2 size={15} aria-hidden="true" />
              <span>{departments.length} chuyên khoa</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-md">
              <ClipboardList size={15} aria-hidden="true" />
              <span>{services.length} dịch vụ</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Lịch hẹn hôm nay</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-headline text-headline-md text-on-surface tabular-nums">42</span>
              <span className="px-2 py-0.5 rounded-full bg-primary-soft text-on-primary-soft font-label text-label-sm">
                BOOKED: 18
              </span>
            </div>
          </div>

          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Đang chờ hàng đợi</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-headline text-headline-md text-primary tabular-nums">11</span>
              <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                WAITING
              </span>
            </div>
          </div>

          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Đã hoàn thành</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-headline text-headline-md text-on-surface tabular-nums">13</span>
              <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                COMPLETED
              </span>
            </div>
          </div>

          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Ngoại lệ / Vắng mặt</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-headline text-headline-md text-on-surface tabular-nums">2</span>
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
                {queueAppointments
                  .filter((item) => {
                    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
                    const q = searchQuery.trim().toLowerCase();
                    if (!q) return matchesStatus;
                    const haystack =
                      `${item.bookingCode} ${item.patientName} ${item.serviceName} ${item.doctorName}`.toLowerCase();
                    return matchesStatus && haystack.includes(q);
                  })
                  .map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 px-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono text-mono-md tabular-nums ${
                                item.queueNumber ? 'text-primary' : 'text-on-surface-variant'
                              }`}
                            >
                              {item.queueNumber ?? '—'}
                            </span>
                            {item.priority && (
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
                          <span className="text-on-surface-variant">{item.phone}</span>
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
                          <span className="text-on-surface">{item.doctorName}</span>
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {item.timeRange}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-1 rounded-full font-label text-label-sm ${QUEUE_STATUS_BADGE[item.status]}`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {item.status === 'IN_PROGRESS' && (
                          <button
                            type="button"
                            onClick={() =>
                              setQueueAppointments((prev) =>
                                prev.map((row) => (row.id === item.id ? { ...row, status: 'COMPLETED' } : row)),
                              )
                            }
                            className="px-3 py-1.5 rounded-md bg-success-container text-on-success-container font-label text-label-sm hover:opacity-90 cursor-pointer"
                          >
                            Hoàn thành
                          </button>
                        )}
                        {item.status === 'WAITING' && (
                          <button
                            type="button"
                            onClick={() =>
                              setQueueAppointments((prev) =>
                                prev.map((row) => (row.id === item.id ? { ...row, status: 'IN_PROGRESS' } : row)),
                              )
                            }
                            className="px-3 py-1.5 rounded-md bg-primary text-on-primary font-label text-label-sm hover:bg-primary-container cursor-pointer"
                          >
                            Gọi số {item.queueNumber}
                          </button>
                        )}
                        {item.status === 'BOOKED' && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setQueueAppointments((prev) => {
                                  const maxNum = prev.reduce((max, row) => {
                                    const num = row.queueNumber ? Number.parseInt(row.queueNumber.slice(1), 10) : 0;
                                    return Number.isNaN(num) ? max : Math.max(max, num);
                                  }, 0);
                                  const nextQueue = `#${String(maxNum + 1).padStart(2, '0')}`;
                                  return prev.map((row) =>
                                    row.id === item.id ? { ...row, status: 'WAITING', queueNumber: nextQueue } : row,
                                  );
                                })
                              }
                              className="px-2.5 py-1.5 rounded-md bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-sm hover:bg-surface-container cursor-pointer"
                            >
                              Check-in
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setQueueAppointments((prev) =>
                                  prev.map((row) => (row.id === item.id ? { ...row, status: 'NO_SHOW' } : row)),
                                )
                              }
                              className="px-2.5 py-1.5 rounded-md bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 cursor-pointer"
                            >
                              NO_SHOW
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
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
            Cấu hình đầy đủ các quy tắc đặt lịch, check-in, hủy lịch và no-show theo bảng{' '}
            <code className="font-mono text-mono-sm text-on-surface">HospitalPolicy</code> cho {hospitalName}.
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md max-w-4xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-surface-container">
            <div className="flex items-center gap-2 text-primary font-label text-label-md">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                {policy
                  ? policy.serviceId
                    ? 'Đang áp dụng chính sách riêng theo dịch vụ'
                    : 'Đang áp dụng chính sách mặc định của bệnh viện'
                  : 'Chính sách mặc định'}
              </span>
            </div>

            <div className="flex items-center gap-2 min-w-0 sm:w-72">
              <span className="font-label text-label-sm text-on-surface-variant shrink-0">Phạm vi (serviceId):</span>
              <SelectDropdown
                value={selectedPolicyServiceId}
                onChange={setSelectedPolicyServiceId}
                ariaLabel="Phạm vi chính sách"
                className="bg-surface-container-low py-1.5 text-body-sm"
                options={[
                  { value: '', label: 'Mặc định toàn bệnh viện (NULL)' },
                  ...services.map((svc) => ({
                    value: svc.id,
                    label: `${svc.code} — ${svc.name}`,
                  })),
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Đặt trước tối đa (bookingAdvanceDays)</span>
              <input
                type="number"
                min={0}
                value={bookingAdvanceDays}
                onChange={(e) => setBookingAdvanceDays(e.target.value)}
                className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-mono-md text-on-surface"
              />
              <span className="font-body text-body-sm text-on-surface-variant">Đơn vị: ngày (mặc định 30)</span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Check-in sớm (checkinEarlyMin)</span>
              <input
                type="number"
                min={0}
                value={checkinEarlyMin}
                onChange={(e) => setCheckinEarlyMin(e.target.value)}
                className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-mono-md text-on-surface"
              />
              <span className="font-body text-body-sm text-on-surface-variant">Đơn vị: phút (mặc định 30)</span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Check-in trễ tối đa (checkinLateMin)</span>
              <input
                type="number"
                min={0}
                value={checkinLateMin}
                onChange={(e) => setCheckinLateMin(e.target.value)}
                className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-mono-md text-on-surface"
              />
              <span className="font-body text-body-sm text-on-surface-variant">Đơn vị: phút (mặc định 15)</span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Hạn hủy lịch (cancelCutoffMin)</span>
              <input
                type="number"
                min={0}
                value={cancelCutoffMin}
                onChange={(e) => setCancelCutoffMin(e.target.value)}
                className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-mono-md text-on-surface"
              />
              <span className="font-body text-body-sm text-on-surface-variant">Đơn vị: phút (mặc định 120)</span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Đánh dấu vắng mặt (noShowAfterMin)</span>
              <input
                type="number"
                min={0}
                value={noShowAfterMin}
                onChange={(e) => setNoShowAfterMin(e.target.value)}
                className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-mono-md text-on-surface"
              />
              <span className="font-body text-body-sm text-on-surface-variant">Đơn vị: phút sau giờ hẹn (mặc định 30)</span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Tỷ lệ đặt vượt (overbookingLimitPct)</span>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                disabled={!allowOverbooking}
                value={overbookingLimitPct}
                onChange={(e) => setOverbookingLimitPct(e.target.value)}
                className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-mono-md text-on-surface disabled:opacity-50"
              />
              <span className="font-body text-body-sm text-on-surface-variant">Phần trăm vượt sức chứa (0 – 100%)</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-2">
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-outline-variant bg-surface-container-low cursor-pointer">
              <input
                type="checkbox"
                checked={allowOverbooking}
                onChange={(e) => setAllowOverbooking(e.target.checked)}
                className="mt-0.5 rounded border-outline text-primary"
              />
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface">allowOverbooking</span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Cho phép đặt lịch vượt quá sức chứa tiêu chuẩn
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-outline-variant bg-surface-container-low cursor-pointer">
              <input
                type="checkbox"
                checked={preventDuplicateBooking}
                onChange={(e) => setPreventDuplicateBooking(e.target.checked)}
                className="mt-0.5 rounded border-outline text-primary"
              />
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface">preventDuplicateBooking</span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Ngăn bệnh nhân tạo các lịch khám bị trùng lặp
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-outline-variant bg-surface-container-low cursor-pointer">
              <input
                type="checkbox"
                checked={allowSelfCancelAfterCutoff}
                onChange={(e) => setAllowSelfCancelAfterCutoff(e.target.checked)}
                className="mt-0.5 rounded border-outline text-primary"
              />
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface">allowSelfCancelAfterCutoff</span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Cho phép bệnh nhân tự hủy lịch sau thời hạn hủy
                </span>
              </div>
            </label>

            <div className="flex items-start gap-2.5 p-3 rounded-lg border border-outline-variant bg-surface-container-low">
              <input
                type="checkbox"
                checked={priorityPolicyEnabled}
                readOnly
                disabled
                className="mt-0.5 rounded border-outline text-primary"
              />
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface">priorityPolicyEnabled</span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Chính sách ưu tiên tiếp nhận ({priorityPolicyEnabled ? 'Đang bật' : 'Đang tắt'})
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-surface-container gap-2">
            <span className="font-mono text-mono-sm text-on-surface-variant">
              {policy?.id ? `Policy ID: ${policy.id}` : 'Chưa có bản ghi riêng — dùng mặc định'}
            </span>
            <button
              type="button"
              disabled={savingPolicy || loading}
              onClick={handleSavePolicy}
              className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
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
                  {schedules.map((sch) => (
                    <tr key={sch.id} className="font-body text-body-md">
                      <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface">{sch.doctorId}</td>
                      <td className="py-3 pr-4 font-label text-label-md">{sch.shift}</td>
                      <td className="py-3 pr-4 font-mono text-mono-sm">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={14} aria-hidden="true" />
                          {sch.startTime} - {sch.endTime}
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
                  ))}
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
