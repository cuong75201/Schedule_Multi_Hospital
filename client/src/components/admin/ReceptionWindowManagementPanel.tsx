import {
  CalendarPlus,
  Clock,
  Layers,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Save,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useToast } from '@/context/Toast.context';
import useCallApi from '@/hook/useCallApi';
import type { Doctor } from '@/response/DoctorResponse';
import type { DoctorSchedule } from '@/response/DoctorScheduleResponse';
import type { HospitalReceptionWindow, WindowStatus } from '@/response/ReceptionWindowResponse';
import type { Service } from '@/response/ServiceResponse';
import {
  batchCreateReceptionWindowsFromSchedule,
  closeReceptionWindow,
  createHospitalReceptionWindow,
  getReceptionWindowDraft,
  reopenReceptionWindow,
  updateReceptionWindowCapacity,
} from '@/service/ReceptionWindowService';

type ReceptionWindowManagementPanelProps = {
  hospitalId: string;
  timezone: string;
  scheduleDate: string;
  schedules: DoctorSchedule[];
  doctors: Doctor[];
  services: Service[];
  windows: HospitalReceptionWindow[];
  loading: boolean;
  preselectedScheduleRequest?: { scheduleId: string; mode: 'single' | 'batch'; nonce: number } | null;
  onWindowsChanged: () => void;
};

type FormMode = 'single' | 'batch' | null;

const fieldClassName =
  'rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none';

const WINDOW_STATUS_BADGE: Record<WindowStatus, string> = {
  OPEN: 'bg-success-container text-on-success-container',
  FULL: 'bg-warning-container text-on-warning-container',
  CLOSED: 'bg-error-container text-on-error-container',
};

const SHIFT_SHORT_LABEL: Record<DoctorSchedule['shift'], string> = {
  MORNING: 'Sáng',
  AFTERNOON: 'Chiều',
  EVENING: 'Tối',
};

function formatClockInTimezone(iso: string, timezone: string): string {
  const parsed = new Date(iso.split('[')[0]);
  if (Number.isNaN(parsed.getTime())) return iso.slice(11, 16);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(parsed);
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hh}:${mm}`;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function formatMinutes(total: number): string {
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export default function ReceptionWindowManagementPanel({
  hospitalId,
  timezone,
  scheduleDate,
  schedules,
  doctors,
  services,
  windows,
  loading,
  preselectedScheduleRequest,
  onWindowsChanged,
}: ReceptionWindowManagementPanelProps) {
  const { showToast } = useToast();
  const { execute } = useCallApi({ showErrorToast: true });
  const { execute: executeSilent } = useCallApi({ showErrorToast: false });
  const executeSilentRef = useRef(executeSilent);
  executeSilentRef.current = executeSilent;

  const activeServices = useMemo(() => services.filter((svc) => svc.status === 'ACTIVE'), [services]);
  const activeSchedules = useMemo(() => schedules.filter((sch) => sch.status === 'ACTIVE'), [schedules]);
  const doctorMap = useMemo(() => new Map(doctors.map((d) => [d.id, d.fullName])), [doctors]);

  // Filters
  const [filterServiceId, setFilterServiceId] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | WindowStatus>('ALL');

  // Create form state
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:00');
  const [capacity, setCapacity] = useState('10');
  const [usePolicyOverbooking, setUsePolicyOverbooking] = useState(true);
  const [customOverbookingLimit, setCustomOverbookingLimit] = useState('0');
  const [draftHint, setDraftHint] = useState<string | null>(null);
  const [draftWarning, setDraftWarning] = useState<string | null>(null);
  const [savingCreate, setSavingCreate] = useState(false);

  // Batch state
  const [slotDurationMin, setSlotDurationMin] = useState('30');
  const [capacityPerSlot, setCapacityPerSlot] = useState('5');

  // Edit capacity modal
  const [editTarget, setEditTarget] = useState<HospitalReceptionWindow | null>(null);
  const [editCapacity, setEditCapacity] = useState('10');
  const [editOverbooking, setEditOverbooking] = useState('0');
  const [savingEdit, setSavingEdit] = useState(false);

  // Close window modal
  const [closeTarget, setCloseTarget] = useState<HospitalReceptionWindow | null>(null);
  const [closeReason, setCloseReason] = useState('');
  const [savingClose, setSavingClose] = useState(false);

  const [busyWindowId, setBusyWindowId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedServiceId && activeServices.length > 0) {
      setSelectedServiceId(activeServices[0].id);
    }
  }, [activeServices, selectedServiceId]);

  useEffect(() => {
    if (!preselectedScheduleRequest) return;
    setFormMode(preselectedScheduleRequest.mode);
    setSelectedScheduleId(preselectedScheduleRequest.scheduleId);
    setSelectedServiceId((prev) => prev || activeServices[0]?.id || '');
    panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [preselectedScheduleRequest, activeServices]);

  // Keep selected schedule valid when scheduleDate changes
  useEffect(() => {
    if (selectedScheduleId && !activeSchedules.some((s) => s.id === selectedScheduleId)) {
      setSelectedScheduleId(formMode === 'batch' ? (activeSchedules[0]?.id ?? '') : '');
    } else if (formMode === 'batch' && !selectedScheduleId && activeSchedules.length > 0) {
      setSelectedScheduleId(activeSchedules[0].id);
    }
  }, [activeSchedules, formMode, selectedScheduleId]);

  // Auto-suggest slot duration from service durationMin in batch mode
  useEffect(() => {
    if (formMode !== 'batch' || !selectedServiceId) return;
    const svc = activeServices.find((s) => s.id === selectedServiceId);
    if (svc?.durationMin && svc.durationMin >= 5) {
      setSlotDurationMin(String(svc.durationMin));
    }
  }, [formMode, selectedServiceId, activeServices]);

  // Fetch draft suggestion when both schedule & service are selected in single mode
  useEffect(() => {
    if (formMode !== 'single' || !selectedScheduleId || !selectedServiceId) {
      setDraftHint(null);
      setDraftWarning(null);
      return;
    }

    const controller = new AbortController();
    executeSilentRef
      .current(
        () => getReceptionWindowDraft(hospitalId, selectedScheduleId, selectedServiceId, controller.signal),
        controller.signal,
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res && !('failed' in res) && res.result) {
          const draft = res.result;
          setStartTime(formatClockInTimezone(draft.startTime, timezone));
          setEndTime(formatClockInTimezone(draft.endTime, timezone));
          setCapacity(String(draft.suggestedCapacity));
          setCustomOverbookingLimit(String(draft.suggestedOverbookingLimit));
          setDraftWarning(null);
          setDraftHint(
            `Gợi ý từ ca trực: ${formatClockInTimezone(draft.startTime, timezone)}–${formatClockInTimezone(draft.endTime, timezone)}, sức chứa ${draft.suggestedCapacity} chỗ (đặt vượt ${draft.suggestedOverbookingLimit}).`,
          );
        } else {
          setDraftHint(null);
          const schedule = activeSchedules.find((s) => s.id === selectedScheduleId);
          if (schedule) {
            setStartTime(formatClockInTimezone(schedule.startTime, timezone));
            setEndTime(formatClockInTimezone(schedule.endTime, timezone));
          }
          const svc = activeServices.find((s) => s.id === selectedServiceId);
          if (svc?.requiresDoctorSelection) {
            setDraftWarning(
              'Bác sĩ của ca trực này có thể chưa được phân công cho dịch vụ đã chọn. Hãy gán dịch vụ ở tab Nhân sự & Bác sĩ hoặc bỏ chọn ca trực.',
            );
          } else {
            setDraftWarning(null);
          }
        }
      });

    return () => controller.abort();
  }, [hospitalId, formMode, selectedScheduleId, selectedServiceId, timezone, activeSchedules, activeServices]);

  const batchPreviewSlots = useMemo(() => {
    if (formMode !== 'batch' || !selectedScheduleId) return [];
    const schedule = activeSchedules.find((s) => s.id === selectedScheduleId);
    if (!schedule) return [];

    const dur = Number.parseInt(slotDurationMin, 10);
    if (!Number.isFinite(dur) || dur < 5) return [];

    const startMin = parseMinutes(formatClockInTimezone(schedule.startTime, timezone));
    const endMin = parseMinutes(formatClockInTimezone(schedule.endTime, timezone));
    const total = endMin - startMin;
    if (total <= 0) return [];

    if (dur >= total) {
      return [{ start: formatMinutes(startMin), end: formatMinutes(endMin) }];
    }

    const slots: { start: string; end: string }[] = [];
    let cursor = startMin;
    while (cursor + dur <= endMin) {
      slots.push({ start: formatMinutes(cursor), end: formatMinutes(cursor + dur) });
      cursor += dur;
    }
    return slots;
  }, [formMode, selectedScheduleId, activeSchedules, slotDurationMin, timezone]);

  const openForm = (mode: 'single' | 'batch') => {
    setFormMode(mode);
    setDraftHint(null);
    setDraftWarning(null);
    if (!selectedServiceId && activeServices.length > 0) {
      setSelectedServiceId(activeServices[0].id);
    }
    if (mode === 'batch') {
      setSelectedScheduleId((prev) =>
        prev && activeSchedules.some((s) => s.id === prev) ? prev : (activeSchedules[0]?.id ?? ''),
      );
    }
  };

  const handleSubmitSingle = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cap = Number.parseInt(capacity, 10);
    const overbook = Number.parseInt(customOverbookingLimit, 10);
    if (!selectedServiceId || !startTime || !endTime || startTime >= endTime || !Number.isFinite(cap) || cap < 1) {
      showToast('Thông tin chưa hợp lệ', 'Kiểm tra dịch vụ, khung giờ bắt đầu/kết thúc và sức chứa (>= 1).', 'warning');
      return;
    }

    setSavingCreate(true);
    try {
      const res = await execute(() =>
        createHospitalReceptionWindow(hospitalId, {
          serviceId: selectedServiceId,
          scheduleId: selectedScheduleId || null,
          windowDate: scheduleDate,
          startTime,
          endTime,
          capacity: cap,
          overbookingLimit: usePolicyOverbooking ? null : Math.max(0, Number.isFinite(overbook) ? overbook : 0),
        }),
      );
      if (!res || 'failed' in res || !res.result) return;
      showToast('Thành công', 'Đã mở khung tiếp nhận mới.', 'success');
      setFormMode(null);
      onWindowsChanged();
    } finally {
      setSavingCreate(false);
    }
  };

  const handleSubmitBatch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const dur = Number.parseInt(slotDurationMin, 10);
    const cap = Number.parseInt(capacityPerSlot, 10);
    const overbook = Number.parseInt(customOverbookingLimit, 10);
    if (
      !selectedScheduleId ||
      !selectedServiceId ||
      !Number.isFinite(dur) ||
      dur < 5 ||
      !Number.isFinite(cap) ||
      cap < 1
    ) {
      showToast('Thông tin chưa hợp lệ', 'Chọn ca trực, dịch vụ, thời lượng (>= 5 phút) và sức chứa (>= 1).', 'warning');
      return;
    }

    setSavingCreate(true);
    try {
      const res = await execute(() =>
        batchCreateReceptionWindowsFromSchedule(hospitalId, {
          scheduleId: selectedScheduleId,
          serviceId: selectedServiceId,
          slotDurationMin: dur,
          capacityPerSlot: cap,
          overbookingLimitPerSlot: usePolicyOverbooking ? null : Math.max(0, Number.isFinite(overbook) ? overbook : 0),
        }),
      );
      if (!res || 'failed' in res || !res.result) return;
      showToast('Thành công', `Đã tạo ${res.result.length} khung tiếp nhận từ ca trực.`, 'success');
      setFormMode(null);
      onWindowsChanged();
    } finally {
      setSavingCreate(false);
    }
  };

  const handleSaveCapacity = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editTarget) return;
    const cap = Number.parseInt(editCapacity, 10);
    const overbook = Number.parseInt(editOverbooking, 10);
    if (!Number.isFinite(cap) || cap < 1 || !Number.isFinite(overbook) || overbook < 0) {
      showToast('Giá trị chưa hợp lệ', 'Sức chứa phải >= 1 và đặt vượt >= 0.', 'warning');
      return;
    }
    if (cap + overbook < editTarget.bookedCount) {
      showToast(
        'Vượt số đã đặt',
        `Tổng sức chứa (${cap + overbook}) không được nhỏ hơn số lượt đã đặt (${editTarget.bookedCount}).`,
        'warning',
      );
      return;
    }

    setSavingEdit(true);
    try {
      const res = await execute(() =>
        updateReceptionWindowCapacity(hospitalId, editTarget.id, {
          capacity: cap,
          overbookingLimit: overbook,
        }),
      );
      if (!res || 'failed' in res || !res.result) return;
      showToast('Thành công', 'Đã cập nhật sức chứa khung tiếp nhận.', 'success');
      setEditTarget(null);
      onWindowsChanged();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmClose = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!closeTarget) return;
    const reason = closeReason.trim();
    if (!reason) {
      showToast('Thiếu lý do', 'Vui lòng nhập lý do đóng khung tiếp nhận.', 'warning');
      return;
    }

    setSavingClose(true);
    try {
      const res = await execute(() => closeReceptionWindow(hospitalId, closeTarget.id, reason));
      if (!res || 'failed' in res || !res.result) return;
      showToast('Đã đóng khung', 'Khung tiếp nhận đã chuyển sang CLOSED (lịch đã đặt vẫn được giữ).', 'success');
      setCloseTarget(null);
      setCloseReason('');
      onWindowsChanged();
    } finally {
      setSavingClose(false);
    }
  };

  const handleReopen = async (win: HospitalReceptionWindow) => {
    setBusyWindowId(win.id);
    try {
      const res = await execute(() => reopenReceptionWindow(hospitalId, win.id));
      if (!res || 'failed' in res || !res.result) return;
      showToast('Đã mở lại', `Khung giờ đã chuyển về trạng thái ${res.result.status}.`, 'success');
      onWindowsChanged();
    } finally {
      setBusyWindowId(null);
    }
  };

  const filteredWindows = windows.filter((win) => {
    if (filterServiceId && win.serviceId !== filterServiceId) return false;
    if (filterStatus !== 'ALL' && win.status !== filterStatus) return false;
    return true;
  });

  const selectedSingleService = activeServices.find((s) => s.id === selectedServiceId);
  const selectedBatchSchedule = activeSchedules.find((s) => s.id === selectedScheduleId);

  return (
    <div
      ref={panelRef}
      className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-title-lg text-on-surface">Khung tiếp nhận bệnh nhân</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Mở khung giờ đặt lịch cho ngày {scheduleDate} theo ca trực bác sĩ hoặc phân bổ theo khoa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            disabled={activeSchedules.length === 0 || activeServices.length === 0}
            onClick={() => openForm('batch')}
            title={
              activeSchedules.length === 0
                ? 'Cần có ít nhất 1 ca trực ACTIVE trong ngày để chia khung tự động'
                : 'Tạo nhiều khung liên tiếp từ một ca trực bác sĩ'
            }
            className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-primary-soft text-on-primary-soft font-label text-label-md hover:opacity-90 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Layers size={16} aria-hidden="true" />
            <span>Chia khung từ ca trực</span>
          </button>
          <button
            type="button"
            disabled={activeServices.length === 0}
            onClick={() => openForm('single')}
            className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Mở khung tiếp nhận</span>
          </button>
        </div>
      </div>

      {formMode !== null && (
        <div className="rounded-xl border border-primary/30 bg-surface-container-low p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm border-b border-outline-variant pb-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-container border border-outline-variant self-start">
              <button
                type="button"
                onClick={() => openForm('single')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-label-sm transition-colors cursor-pointer ${
                  formMode === 'single'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <CalendarPlus size={14} aria-hidden="true" />
                <span>Tạo 1 khung</span>
              </button>
              <button
                type="button"
                disabled={activeSchedules.length === 0}
                onClick={() => openForm('batch')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-label-sm transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  formMode === 'batch'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Layers size={14} aria-hidden="true" />
                <span>Chia tự động từ ca trực</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setFormMode(null)}
              className="self-end sm:self-auto p-1.5 rounded-md text-on-surface-variant hover:bg-surface-container cursor-pointer"
              aria-label="Đóng biểu mẫu"
            >
              <X size={18} />
            </button>
          </div>

          {formMode === 'single' ? (
            <form onSubmit={handleSubmitSingle} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Dịch vụ tiếp nhận</span>
                  <SelectDropdown
                    value={selectedServiceId}
                    onChange={setSelectedServiceId}
                    ariaLabel="Chọn dịch vụ tiếp nhận"
                    placeholder="Chọn dịch vụ"
                    options={activeServices.map((svc) => ({
                      value: svc.id,
                      label: `${svc.code} — ${svc.name}`,
                    }))}
                  />
                  {selectedSingleService && (
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {selectedSingleService.requiresDoctorSelection
                        ? 'Dịch vụ yêu cầu chọn bác sĩ (nên gắn ca trực).'
                        : 'Dịch vụ không bắt buộc chọn bác sĩ.'}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1 lg:col-span-2">
                  <span className="font-label text-label-md text-on-surface">Ca trực bác sĩ (tùy chọn)</span>
                  <SelectDropdown
                    value={selectedScheduleId}
                    onChange={setSelectedScheduleId}
                    ariaLabel="Chọn ca trực bác sĩ"
                    options={[
                      { value: '', label: 'Không gắn ca trực (Phân bổ theo khoa)' },
                      ...activeSchedules.map((sch) => ({
                        value: sch.id,
                        label: `${doctorMap.get(sch.doctorId) ?? sch.doctorId} · Ca ${SHIFT_SHORT_LABEL[sch.shift] ?? sch.shift} (${formatClockInTimezone(sch.startTime, timezone)}–${formatClockInTimezone(sch.endTime, timezone)})`,
                      })),
                    ]}
                  />
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Giờ bắt đầu</span>
                  <input
                    required
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className={fieldClassName}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Giờ kết thúc</span>
                  <input
                    required
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className={fieldClassName}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Sức chứa tiêu chuẩn</span>
                  <input
                    required
                    type="number"
                    min={1}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    className={fieldClassName}
                  />
                </label>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm rounded-lg border border-outline-variant bg-surface-container-lowest p-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePolicyOverbooking}
                    onChange={(e) => setUsePolicyOverbooking(e.target.checked)}
                    className="rounded border-outline text-primary"
                  />
                  <span className="font-body text-body-sm text-on-surface">
                    Tự động tính hạn mức đặt vượt (overbooking) theo Chính sách bệnh viện
                  </span>
                </label>

                {!usePolicyOverbooking && (
                  <label className="flex items-center gap-2">
                    <span className="font-label text-label-sm text-on-surface-variant shrink-0">Đặt vượt tối đa:</span>
                    <input
                      type="number"
                      min={0}
                      value={customOverbookingLimit}
                      onChange={(e) => setCustomOverbookingLimit(e.target.value)}
                      className={`${fieldClassName} w-24 py-1`}
                    />
                  </label>
                )}
              </div>

              {draftHint && (
                <div className="flex items-center gap-2 rounded-md bg-primary-soft/60 px-3 py-2 text-on-primary-soft font-body text-body-sm">
                  <Sparkles size={15} className="shrink-0" aria-hidden="true" />
                  <span>{draftHint}</span>
                </div>
              )}

              {draftWarning && (
                <div className="rounded-md bg-warning-container px-3 py-2 text-on-warning-container font-body text-body-sm">
                  {draftWarning}
                </div>
              )}

              <div className="flex justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setFormMode(null)}
                  className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingCreate}
                  className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container cursor-pointer disabled:opacity-50"
                >
                  <Save size={16} aria-hidden="true" />
                  <span>{savingCreate ? 'Đang tạo...' : 'Tạo khung tiếp nhận'}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmitBatch} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Ca trực nguồn</span>
                  <SelectDropdown
                    value={selectedScheduleId}
                    onChange={setSelectedScheduleId}
                    ariaLabel="Chọn ca trực để chia khung"
                    options={activeSchedules.map((sch) => ({
                      value: sch.id,
                      label: `${doctorMap.get(sch.doctorId) ?? sch.doctorId} · Ca ${SHIFT_SHORT_LABEL[sch.shift] ?? sch.shift} (${formatClockInTimezone(sch.startTime, timezone)}–${formatClockInTimezone(sch.endTime, timezone)})`,
                    }))}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Dịch vụ áp dụng</span>
                  <SelectDropdown
                    value={selectedServiceId}
                    onChange={setSelectedServiceId}
                    ariaLabel="Chọn dịch vụ chia khung"
                    options={activeServices.map((svc) => ({
                      value: svc.id,
                      label: `${svc.code} — ${svc.name}${svc.durationMin ? ` (${svc.durationMin}p)` : ''}`,
                    }))}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Thời lượng mỗi khung (phút)</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      required
                      type="number"
                      min={5}
                      max={480}
                      value={slotDurationMin}
                      onChange={(e) => setSlotDurationMin(e.target.value)}
                      className={`${fieldClassName} w-28`}
                    />
                    {[15, 20, 30, 45, 60].map((min) => (
                      <button
                        key={min}
                        type="button"
                        onClick={() => setSlotDurationMin(String(min))}
                        className={`px-2.5 py-1.5 rounded-md border font-label text-label-sm cursor-pointer ${
                          slotDurationMin === String(min)
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:bg-surface-container'
                        }`}
                      >
                        {min}p
                      </button>
                    ))}
                    {selectedBatchSchedule && (
                      <button
                        type="button"
                        onClick={() => {
                          const total =
                            parseMinutes(formatClockInTimezone(selectedBatchSchedule.endTime, timezone)) -
                            parseMinutes(formatClockInTimezone(selectedBatchSchedule.startTime, timezone));
                          if (total >= 5) setSlotDurationMin(String(total));
                        }}
                        className="px-2.5 py-1.5 rounded-md border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-sm hover:bg-surface-container cursor-pointer"
                      >
                        Cả ca
                      </button>
                    )}
                  </div>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Sức chứa mỗi khung</span>
                  <input
                    required
                    type="number"
                    min={1}
                    value={capacityPerSlot}
                    onChange={(e) => setCapacityPerSlot(e.target.value)}
                    className={fieldClassName}
                  />
                </label>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm rounded-lg border border-outline-variant bg-surface-container-lowest p-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePolicyOverbooking}
                    onChange={(e) => setUsePolicyOverbooking(e.target.checked)}
                    className="rounded border-outline text-primary"
                  />
                  <span className="font-body text-body-sm text-on-surface">
                    Áp dụng hạn mức đặt vượt tự động theo Chính sách bệnh viện
                  </span>
                </label>

                {!usePolicyOverbooking && (
                  <label className="flex items-center gap-2">
                    <span className="font-label text-label-sm text-on-surface-variant shrink-0">Đặt vượt / khung:</span>
                    <input
                      type="number"
                      min={0}
                      value={customOverbookingLimit}
                      onChange={(e) => setCustomOverbookingLimit(e.target.value)}
                      className={`${fieldClassName} w-24 py-1`}
                    />
                  </label>
                )}
              </div>

              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-md text-on-surface">
                    Xem trước khung giờ sẽ tạo ({batchPreviewSlots.length} khung)
                  </span>
                  <span className="font-mono text-mono-sm text-primary">
                    Tổng sức chứa: {batchPreviewSlots.length * Math.max(0, Number.parseInt(capacityPerSlot, 10) || 0)}{' '}
                    chỗ
                  </span>
                </div>
                {batchPreviewSlots.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Không tạo được khung giờ hợp lệ với thời lượng hiện tại.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {batchPreviewSlots.map((slot) => (
                      <span
                        key={`${slot.start}-${slot.end}`}
                        className="px-2.5 py-1 rounded-md bg-primary-soft text-on-primary-soft font-mono text-mono-sm tabular-nums"
                      >
                        {slot.start} – {slot.end}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setFormMode(null)}
                  className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingCreate || batchPreviewSlots.length === 0}
                  className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container cursor-pointer disabled:opacity-50"
                >
                  <Layers size={16} aria-hidden="true" />
                  <span>{savingCreate ? 'Đang tạo...' : `Tạo ${batchPreviewSlots.length} khung tiếp nhận`}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm pt-1">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc trạng thái khung">
          {(
            [
              { key: 'ALL', label: `Tất cả (${windows.length})` },
              { key: 'OPEN', label: 'OPEN' },
              { key: 'FULL', label: 'FULL' },
              { key: 'CLOSED', label: 'CLOSED' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilterStatus(chip.key)}
              className={`px-3 py-1 rounded-full font-label text-label-sm transition-colors cursor-pointer ${
                filterStatus === chip.key
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="sm:w-72">
          <SelectDropdown
            value={filterServiceId}
            onChange={setFilterServiceId}
            ariaLabel="Lọc theo dịch vụ"
            className="py-1.5 text-body-sm"
            options={[
              { value: '', label: 'Tất cả dịch vụ' },
              ...services.map((svc) => ({ value: svc.id, label: `${svc.code} — ${svc.name}` })),
            ]}
          />
        </div>
      </div>

      {loading && windows.length === 0 ? (
        <p className="font-body text-body-md text-on-surface-variant py-2">Đang tải khung tiếp nhận...</p>
      ) : filteredWindows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-outline-variant bg-surface-container-low p-gutter-lg flex flex-col items-center text-center gap-2">
          <CalendarPlus size={22} className="text-primary" aria-hidden="true" />
          <p className="font-label text-label-md text-on-surface">
            Chưa có khung tiếp nhận nào cho ngày {scheduleDate}.
          </p>
          <p className="font-body text-body-sm text-on-surface-variant max-w-md">
            Nhấn &ldquo;Mở khung tiếp nhận&rdquo; để tạo khung giờ đặt lịch cho dịch vụ, hoặc chọn &ldquo;Chia khung từ
            ca trực&rdquo; để tự động tách ca làm việc thành nhiều khung giờ.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant text-on-surface-variant font-label text-label-sm">
                <th className="py-2.5 pr-4">Khung giờ</th>
                <th className="py-2.5 pr-4">Dịch vụ &amp; Khoa</th>
                <th className="py-2.5 pr-4">Bác sĩ phụ trách</th>
                <th className="py-2.5 pr-4">Tải tiếp nhận</th>
                <th className="py-2.5 pr-4">Trạng thái</th>
                <th className="py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container font-body text-body-sm">
              {filteredWindows.map((win) => {
                const totalMax = win.capacity + win.overbookingLimit;
                const ratio = totalMax > 0 ? Math.min(100, Math.round((win.bookedCount / totalMax) * 100)) : 0;
                const barTone =
                  ratio >= 100 ? 'bg-error' : ratio >= 80 ? 'bg-warning' : 'bg-primary';
                const busy = busyWindowId === win.id;

                return (
                  <tr key={win.id}>
                    <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface tabular-nums whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={14} className="text-primary" aria-hidden="true" />
                        {formatClockInTimezone(win.startTime, timezone)} –{' '}
                        {formatClockInTimezone(win.endTime, timezone)}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-col">
                        <span className="font-label text-label-md text-on-surface">
                          {win.serviceCode} — {win.serviceName}
                        </span>
                        <span className="text-on-surface-variant">{win.departmentName ?? 'Khoa chung'}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      {win.doctorName ? (
                        <span className="inline-flex items-center gap-1.5 text-on-surface">
                          <UserRound size={14} className="text-on-surface-variant" aria-hidden="true" />
                          {win.doctorName}
                        </span>
                      ) : (
                        <span className="text-on-surface-variant">Phân bổ theo khoa</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 min-w-44">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2 font-mono text-mono-sm tabular-nums">
                          <span className="text-on-surface">
                            {win.bookedCount}/{win.capacity}
                            {win.overbookingLimit > 0 ? ` (+${win.overbookingLimit})` : ''}
                          </span>
                          <span className="text-on-surface-variant">Còn {win.available}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                          <div className={`h-full rounded-full ${barTone}`} style={{ width: `${ratio}%` }} />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${WINDOW_STATUS_BADGE[win.status]}`}
                      >
                        {win.status}
                      </span>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditTarget(win);
                            setEditCapacity(String(win.capacity));
                            setEditOverbooking(String(win.overbookingLimit));
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-primary-soft text-on-primary-soft font-label text-label-sm hover:opacity-90 cursor-pointer disabled:opacity-50"
                        >
                          <Pencil size={13} aria-hidden="true" />
                          <span>Sửa chỗ</span>
                        </button>
                        {win.status === 'CLOSED' ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReopen(win)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-success-container text-on-success-container font-label text-label-sm hover:opacity-90 cursor-pointer disabled:opacity-50"
                          >
                            <LockOpen size={13} aria-hidden="true" />
                            <span>Mở lại</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setCloseTarget(win);
                              setCloseReason('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 cursor-pointer disabled:opacity-50"
                          >
                            <Lock size={13} aria-hidden="true" />
                            <span>Đóng khung</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSaveCapacity}
            className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg w-full max-w-md flex flex-col gap-gutter-md shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-title-md text-on-surface">Điều chỉnh sức chứa khung giờ</h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1 rounded-md text-on-surface-variant hover:bg-surface-container"
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              {editTarget.serviceCode} — {editTarget.serviceName} ·{' '}
              <span className="font-mono">
                {formatClockInTimezone(editTarget.startTime, timezone)} –{' '}
                {formatClockInTimezone(editTarget.endTime, timezone)}
              </span>
              . Hiện đã đặt: <strong className="text-on-surface">{editTarget.bookedCount}</strong> lượt.
            </p>
            <div className="grid grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Sức chứa</span>
                <input
                  required
                  type="number"
                  min={1}
                  value={editCapacity}
                  onChange={(e) => setEditCapacity(e.target.value)}
                  className={fieldClassName}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Đặt vượt tối đa</span>
                <input
                  required
                  type="number"
                  min={0}
                  value={editOverbooking}
                  onChange={(e) => setEditOverbooking(e.target.value)}
                  className={fieldClassName}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                {savingEdit ? 'Đang lưu...' : 'Lưu sức chứa'}
              </button>
            </div>
          </form>
        </div>
      )}

      {closeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleConfirmClose}
            className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg w-full max-w-md flex flex-col gap-gutter-md shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-title-md text-on-surface">Đóng khung tiếp nhận</h3>
              <button
                type="button"
                onClick={() => setCloseTarget(null)}
                className="p-1 rounded-md text-on-surface-variant hover:bg-surface-container"
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Khung giờ{' '}
              <span className="font-mono text-on-surface">
                {formatClockInTimezone(closeTarget.startTime, timezone)} –{' '}
                {formatClockInTimezone(closeTarget.endTime, timezone)}
              </span>{' '}
              ({closeTarget.serviceName}) sẽ ngừng nhận đặt mới. Các lịch đã đặt ({closeTarget.bookedCount}) vẫn được giữ
              nguyên.
            </p>
            <textarea
              required
              rows={3}
              maxLength={255}
              value={closeReason}
              onChange={(e) => setCloseReason(e.currentTarget.value)}
              placeholder="VD: Bảo trì thiết bị / Tạm ngưng tiếp nhận khung này..."
              className="w-full rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseTarget(null)}
                className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingClose}
                className="px-gutter-md py-2 rounded-md bg-error text-on-error font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                {savingClose ? 'Đang đóng...' : 'Xác nhận đóng'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
