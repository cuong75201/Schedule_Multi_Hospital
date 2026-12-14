import { CalendarClock, Clock, Lock, LockOpen, Pencil, Plus, Save, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useToast } from '@/context/Toast.context';
import useCallApi from '@/hook/useCallApi';
import type { Doctor } from '@/response/DoctorResponse';
import type { DoctorSchedule } from '@/response/DoctorScheduleResponse';
import type { Department } from '@/response/HospitalDetailResponse';
import type { ReceptionWindow } from '@/response/ReceptionWindowResponse';
import type { Service } from '@/response/ServiceResponse';
import {
  createDoctorSchedule,
  getHospitalDoctors,
  getHospitalSchedules,
  setScheduleLeave,
  updateDoctorSchedule,
} from '@/service/DoctorScheduleService';
import {
  createHospitalReceptionWindow,
  getHospitalReceptionWindows,
  updateHospitalReceptionWindowStatus,
} from '@/service/ReceptionWindowService';
import { getHospitalDepartments, getServiceListByHospital } from '@/service/TenantService';

type ScheduleManagementPanelProps = {
  hospitalId: string;
  timezone: string;
};

const fieldClassName =
  'h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 font-body text-body-md text-on-surface';

const WINDOW_STATUS_META: Record<ReceptionWindow['status'], { label: string; className: string }> = {
  OPEN: { label: 'Đang mở', className: 'bg-success-container text-on-success-container' },
  FULL: { label: 'Đã đầy', className: 'bg-warning-container text-on-warning-container' },
  CLOSED: { label: 'Đã đóng', className: 'bg-surface-container text-on-surface-variant' },
};

function getTodayInTimezone(timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

function toHospitalDateTime(date: string, time: string, timezone: string) {
  const approximateUtcDate = new Date(`${date}T${time}:00Z`);
  const timeZoneOffset = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    timeZoneName: 'longOffset',
  })
    .formatToParts(approximateUtcDate)
    .find((part) => part.type === 'timeZoneName')?.value;
  const offset = timeZoneOffset?.replace('GMT', '') || '+00:00';
  return `${date}T${time}:00${offset === '' ? '+00:00' : offset}`;
}

function getDateInputValue(value: string, timezone: string) {
  const date = new Date(value.split('[')[0]);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function getTimeInputValue(value: string, timezone: string) {
  const date = new Date(value.split('[')[0]);
  if (Number.isNaN(date.getTime())) return value.slice(11, 16);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('hour')}:${part('minute')}`;
}

export default function ScheduleManagementPanel({ hospitalId, timezone }: ScheduleManagementPanelProps) {
  const { showToast } = useToast();
  const { execute } = useCallApi({ showErrorToast: true });
  const executeRef = useRef(execute);

  const [scheduleDate, setScheduleDate] = useState(() => getTodayInTimezone(timezone));
  const [schedules, setSchedules] = useState<DoctorSchedule[]>([]);
  const [windows, setWindows] = useState<ReceptionWindow[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [windowsLoading, setWindowsLoading] = useState(true);

  // Doctor schedule form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<DoctorSchedule | null>(null);
  const [doctorId, setDoctorId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [shift, setShift] = useState<DoctorSchedule['shift']>('MORNING');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('12:00');
  const [saving, setSaving] = useState(false);
  const [leaveScheduleId, setLeaveScheduleId] = useState<string | null>(null);
  const [leaveReason, setLeaveReason] = useState('');
  const [busyScheduleId, setBusyScheduleId] = useState<string | null>(null);

  // Reception window form state
  const [windowFormOpen, setWindowFormOpen] = useState(false);
  const [windowServiceId, setWindowServiceId] = useState('');
  const [windowScheduleId, setWindowScheduleId] = useState('');
  const [windowDoctorId, setWindowDoctorId] = useState('');
  const [windowDepartmentId, setWindowDepartmentId] = useState('');
  const [windowStartTime, setWindowStartTime] = useState('08:00');
  const [windowEndTime, setWindowEndTime] = useState('09:00');
  const [windowCapacity, setWindowCapacity] = useState('10');
  const [windowOverbookingLimit, setWindowOverbookingLimit] = useState('');
  const [savingWindow, setSavingWindow] = useState(false);
  const [busyWindowId, setBusyWindowId] = useState<string | null>(null);

  const doctorMap = new Map(doctors.map((doctor) => [doctor.id, doctor.fullName]));
  const serviceMap = new Map(services.map((service) => [service.id, service]));
  const activeServices = services.filter((service) => service.status === 'ACTIVE');
  const activeSchedules = schedules.filter((schedule) => schedule.status === 'ACTIVE');

  useEffect(() => {
    executeRef.current = execute;
  }, [execute]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      executeRef.current(() => getHospitalDoctors(hospitalId, controller.signal), controller.signal),
      executeRef.current(() => getHospitalDepartments(hospitalId, controller.signal), controller.signal),
      executeRef.current(() => getServiceListByHospital(hospitalId, '0', '200', undefined, controller.signal), controller.signal),
    ]).then(([doctorResponse, departmentResponse, serviceResponse]) => {
      if (controller.signal.aborted) return;
      if (doctorResponse && !('failed' in doctorResponse) && doctorResponse.result) {
        setDoctors(doctorResponse.result);
        setDoctorId((current) => current || doctorResponse.result?.[0]?.id || '');
      }
      if (departmentResponse && !('failed' in departmentResponse) && departmentResponse.result) {
        setDepartments(departmentResponse.result);
      }
      if (serviceResponse && !('failed' in serviceResponse) && serviceResponse.result) {
        setServices(serviceResponse.result);
        const firstActive = serviceResponse.result.find((item) => item.status === 'ACTIVE');
        setWindowServiceId((current) => current || firstActive?.id || '');
      }
    });
    return () => controller.abort();
  }, [hospitalId]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setWindowsLoading(true);

    executeRef.current(
      () => getHospitalSchedules(hospitalId, toHospitalDateTime(scheduleDate, '00:00', timezone), controller.signal),
      controller.signal,
    )
      .then((response) => {
        if (response && !('failed' in response) && response.result) setSchedules(response.result);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    executeRef.current(
      () => getHospitalReceptionWindows(hospitalId, scheduleDate, controller.signal),
      controller.signal,
    )
      .then((response) => {
        if (response && !('failed' in response) && response.result) setWindows(response.result);
      })
      .finally(() => {
        if (!controller.signal.aborted) setWindowsLoading(false);
      });

    return () => controller.abort();
  }, [hospitalId, scheduleDate, timezone]);

  const createSchedule = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!doctorId || !scheduleDate || !startTime || !endTime || startTime >= endTime) {
      showToast('Thông tin chưa hợp lệ', 'Chọn bác sĩ, ngày và khung giờ hợp lệ.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        departmentId: departmentId || null,
        scheduleDate: toHospitalDateTime(scheduleDate, '00:00', timezone),
        shift,
        startTime: toHospitalDateTime(scheduleDate, startTime, timezone),
        endTime: toHospitalDateTime(scheduleDate, endTime, timezone),
      };
      const response = editingSchedule
        ? await execute(() => updateDoctorSchedule(hospitalId, editingSchedule.id, payload))
        : await execute(() => createDoctorSchedule(hospitalId, doctorId, payload));
      if (!response || 'failed' in response || !response.result) return;
      const savedSchedule = response.result;
      setSchedules((previous) =>
        editingSchedule
          ? previous.map((item) => (item.id === savedSchedule.id ? savedSchedule : item))
          : [...previous, savedSchedule],
      );
      setFormOpen(false);
      setEditingSchedule(null);
      showToast('Thành công', editingSchedule ? 'Đã cập nhật ca trực.' : 'Đã tạo ca trực.', 'success');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!windowFormOpen && !formOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (windowFormOpen && !savingWindow) setWindowFormOpen(false);
      if (formOpen && !saving) {
        setFormOpen(false);
        setEditingSchedule(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [windowFormOpen, formOpen, savingWindow, saving]);

  const startCreateSchedule = () => {
    setWindowFormOpen(false);
    setEditingSchedule(null);
    setDoctorId(doctors[0]?.id ?? '');
    setDepartmentId('');
    setShift('MORNING');
    setStartTime('09:00');
    setEndTime('12:00');
    setFormOpen(true);
  };

  const startEditSchedule = (schedule: DoctorSchedule) => {
    setWindowFormOpen(false);
    setEditingSchedule(schedule);
    setDoctorId(schedule.doctorId);
    setDepartmentId(schedule.departmentId ?? '');
    setShift(schedule.shift);
    setScheduleDate(getDateInputValue(schedule.scheduleDate, timezone));
    setStartTime(getTimeInputValue(schedule.startTime, timezone));
    setEndTime(getTimeInputValue(schedule.endTime, timezone));
    setFormOpen(true);
  };

  const startCreateWindow = (fromSchedule?: DoctorSchedule) => {
    setFormOpen(false);
    setEditingSchedule(null);
    setWindowServiceId((current) => current || activeServices[0]?.id || '');
    if (fromSchedule) {
      setWindowScheduleId(fromSchedule.id);
      setWindowDoctorId(fromSchedule.doctorId);
      setWindowDepartmentId(fromSchedule.departmentId ?? '');
      setWindowStartTime(getTimeInputValue(fromSchedule.startTime, timezone));
      setWindowEndTime(getTimeInputValue(fromSchedule.endTime, timezone));
    } else {
      setWindowScheduleId('');
      setWindowDoctorId('');
      setWindowDepartmentId('');
      setWindowStartTime('08:00');
      setWindowEndTime('09:00');
    }
    setWindowCapacity('10');
    setWindowOverbookingLimit('');
    setWindowFormOpen(true);
  };

  const handleSelectWindowSchedule = (selectedId: string) => {
    setWindowScheduleId(selectedId);
    if (!selectedId) return;
    const matched = activeSchedules.find((item) => item.id === selectedId);
    if (!matched) return;
    setWindowDoctorId(matched.doctorId);
    if (matched.departmentId) setWindowDepartmentId(matched.departmentId);
    setWindowStartTime(getTimeInputValue(matched.startTime, timezone));
    setWindowEndTime(getTimeInputValue(matched.endTime, timezone));
  };

  const submitCreateWindow = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedCapacity = Number.parseInt(windowCapacity, 10);
    const parsedOverbooking =
      windowOverbookingLimit.trim() === '' ? null : Number.parseInt(windowOverbookingLimit, 10);

    if (!windowServiceId || !scheduleDate || !windowStartTime || !windowEndTime || windowStartTime >= windowEndTime) {
      showToast('Thông tin chưa hợp lệ', 'Chọn dịch vụ, ngày và khoảng giờ bắt đầu nhỏ hơn giờ kết thúc.', 'warning');
      return;
    }
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      showToast('Sức chứa không hợp lệ', 'Sức chứa phải là số nguyên lớn hơn hoặc bằng 1.', 'warning');
      return;
    }
    if (parsedOverbooking !== null && (!Number.isInteger(parsedOverbooking) || parsedOverbooking < 0)) {
      showToast('Đặt vượt không hợp lệ', 'Giới hạn đặt vượt phải lớn hơn hoặc bằng 0.', 'warning');
      return;
    }

    setSavingWindow(true);
    try {
      const response = await execute(() =>
        createHospitalReceptionWindow(hospitalId, {
          serviceId: windowServiceId,
          departmentId: windowDepartmentId || null,
          doctorId: windowDoctorId || null,
          scheduleId: windowScheduleId || null,
          windowDate: scheduleDate,
          startTime: windowStartTime,
          endTime: windowEndTime,
          capacity: parsedCapacity,
          overbookingLimit: parsedOverbooking,
        }),
      );
      if (!response || 'failed' in response || !response.result) return;
      const created = response.result;
      setWindows((previous) =>
        [...previous, created].sort((a, b) => a.startTime.localeCompare(b.startTime)),
      );
      setWindowFormOpen(false);
      showToast('Thành công', 'Đã tạo khung giờ tiếp nhận mới.', 'success');
    } finally {
      setSavingWindow(false);
    }
  };

  const toggleWindowStatus = async (windowItem: ReceptionWindow) => {
    const nextStatus = windowItem.status === 'CLOSED' ? 'OPEN' : 'CLOSED';
    setBusyWindowId(windowItem.id);
    try {
      const response = await execute(() =>
        updateHospitalReceptionWindowStatus(hospitalId, windowItem.id, nextStatus),
      );
      if (!response || 'failed' in response || !response.result) return;
      const updated = response.result;
      setWindows((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
      showToast(
        'Thành công',
        updated.status === 'CLOSED' ? 'Đã đóng khung giờ tiếp nhận.' : 'Đã mở lại khung giờ tiếp nhận.',
        'success',
      );
    } finally {
      setBusyWindowId(null);
    }
  };

  const markLeave = async (schedule: DoctorSchedule) => {
    const reason = leaveReason.trim();
    if (!reason) {
      showToast('Thiếu lý do', 'Vui lòng nhập lý do nghỉ ca.', 'warning');
      return;
    }
    setBusyScheduleId(schedule.id);
    try {
      const response = await execute(() => setScheduleLeave(hospitalId, schedule.id, reason));
      if (!response || 'failed' in response || !response.result) return;
      const updatedSchedule = response.result;
      setSchedules((previous) =>
        previous.map((item) => (item.id === schedule.id ? updatedSchedule : item)),
      );
      setLeaveScheduleId(null);
      setLeaveReason('');
      showToast('Thành công', 'Đã đánh dấu ca trực nghỉ.', 'success');
    } finally {
      setBusyScheduleId(null);
    }
  };

  const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: timezone,
  });
  const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: timezone,
  });
  const formatDateTime = (value: string, formatter: Intl.DateTimeFormat) => {
    const date = new Date(value.split('[')[0]);
    return Number.isNaN(date.getTime()) ? value : formatter.format(date);
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface">Lịch trực &amp; Khung giờ tiếp nhận</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Tạo khung giờ mở đặt lịch cho bệnh nhân, quản lý ca trực và đánh dấu ca nghỉ của bác sĩ.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-gutter-sm">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Ngày làm việc</span>
            <input
              type="date"
              value={scheduleDate}
              onChange={(event) => setScheduleDate(event.target.value)}
              className={fieldClassName}
            />
          </label>
          <button
            type="button"
            onClick={() => startCreateWindow()}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md cursor-pointer justify-center whitespace-nowrap"
          >
            <Plus size={16} aria-hidden="true" /> Tạo khung giờ
          </button>
          <button
            type="button"
            onClick={startCreateSchedule}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md cursor-pointer hover:bg-surface-container-low justify-center whitespace-nowrap"
          >
            <Plus size={16} aria-hidden="true" /> Thêm ca trực
          </button>
        </div>
      </div>

      {windowFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-window-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !savingWindow) setWindowFormOpen(false);
          }}
        >
          <form
            onSubmit={submitCreateWindow}
            className="w-full max-w-2xl bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg shadow-xl flex flex-col gap-gutter-md my-auto"
          >
            <div className="flex items-start justify-between gap-2 border-b border-surface-container pb-3">
              <div className="flex flex-col gap-0.5">
                <h2 id="create-window-modal-title" className="font-headline text-title-lg text-on-surface">
                  Tạo khung giờ tiếp nhận
                </h2>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Ngày áp dụng: <span className="font-mono">{scheduleDate}</span>
                </span>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                disabled={savingWindow}
                onClick={() => setWindowFormOpen(false)}
                className="inline-flex items-center justify-center rounded-[6px] h-8 w-8 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface cursor-pointer disabled:opacity-50"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Dịch vụ</span>
                <SelectDropdown
                  value={windowServiceId}
                  onChange={setWindowServiceId}
                  ariaLabel="Dịch vụ của khung giờ"
                  placeholder="Chọn dịch vụ"
                  options={activeServices.map((service) => ({
                    value: service.id,
                    label: `${service.code} — ${service.name}`,
                  }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Gắn ca trực (không bắt buộc)</span>
                <SelectDropdown
                  value={windowScheduleId}
                  onChange={handleSelectWindowSchedule}
                  ariaLabel="Ca trực gắn kèm"
                  placeholder="Không gắn ca trực"
                  options={[
                    { value: '', label: 'Không gắn ca trực' },
                    ...activeSchedules.map((schedule) => ({
                      value: schedule.id,
                      label: `${doctorMap.get(schedule.doctorId) ?? 'Bác sĩ'} (${formatDateTime(schedule.startTime, timeFormatter)}–${formatDateTime(schedule.endTime, timeFormatter)})`,
                    })),
                  ]}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Bác sĩ (không bắt buộc)</span>
                <SelectDropdown
                  value={windowDoctorId}
                  onChange={setWindowDoctorId}
                  disabled={Boolean(windowScheduleId)}
                  ariaLabel="Bác sĩ phụ trách khung giờ"
                  placeholder="Không chỉ định bác sĩ"
                  options={[
                    { value: '', label: 'Không chỉ định bác sĩ' },
                    ...doctors
                      .filter((doctor) => doctor.status === 'ACTIVE')
                      .map((doctor) => ({ value: doctor.id, label: doctor.fullName })),
                  ]}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Khoa (mặc định theo dịch vụ)</span>
                <SelectDropdown
                  value={windowDepartmentId}
                  onChange={setWindowDepartmentId}
                  ariaLabel="Khoa của khung giờ"
                  placeholder="Mặc định theo dịch vụ"
                  options={[
                    { value: '', label: 'Mặc định theo dịch vụ' },
                    ...departments
                      .filter((department) => department.status === 'ACTIVE')
                      .map((department) => ({
                        value: department.id,
                        label: `${department.code} — ${department.name}`,
                      })),
                  ]}
                />
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Giờ bắt đầu</span>
                <input
                  required
                  type="time"
                  value={windowStartTime}
                  onChange={(event) => setWindowStartTime(event.target.value)}
                  className={fieldClassName}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Giờ kết thúc</span>
                <input
                  required
                  type="time"
                  value={windowEndTime}
                  onChange={(event) => setWindowEndTime(event.target.value)}
                  className={fieldClassName}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Sức chứa (lượt khám)</span>
                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  value={windowCapacity}
                  onChange={(event) => setWindowCapacity(event.target.value)}
                  className={fieldClassName}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">
                  Giới hạn đặt vượt (để trống = theo chính sách)
                </span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  placeholder="VD: 0 hoặc để trống"
                  value={windowOverbookingLimit}
                  onChange={(event) => setWindowOverbookingLimit(event.target.value)}
                  className={fieldClassName}
                />
              </label>
            </div>
            {activeServices.length === 0 && (
              <p className="font-body text-body-sm text-on-surface-variant">
                Chưa có dịch vụ đang hoạt động tại bệnh viện. Hãy tạo dịch vụ trong tab “Dịch vụ &amp; Bảng giá” trước.
              </p>
            )}
            <div className="flex justify-end gap-gutter-sm border-t border-surface-container pt-3">
              <button
                type="button"
                disabled={savingWindow}
                onClick={() => setWindowFormOpen(false)}
                className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingWindow || activeServices.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap"
              >
                <Save size={16} aria-hidden="true" /> {savingWindow ? 'Đang tạo...' : 'Tạo khung giờ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setFormOpen(false);
              setEditingSchedule(null);
            }
          }}
        >
          <form
            onSubmit={createSchedule}
            className="w-full max-w-2xl bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg shadow-xl flex flex-col gap-gutter-md my-auto"
          >
            <div className="flex items-start justify-between gap-2 border-b border-surface-container pb-3">
              <div className="flex flex-col gap-0.5">
                <h2 id="schedule-modal-title" className="font-headline text-title-lg text-on-surface">
                  {editingSchedule ? 'Sửa ca trực' : 'Thêm ca trực bác sĩ'}
                </h2>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Ngày làm việc: <span className="font-mono">{scheduleDate}</span>
                </span>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                disabled={saving}
                onClick={() => {
                  setFormOpen(false);
                  setEditingSchedule(null);
                }}
                className="inline-flex items-center justify-center rounded-[6px] h-8 w-8 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface cursor-pointer disabled:opacity-50"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Bác sĩ</span>
                <SelectDropdown
                  value={doctorId}
                  onChange={setDoctorId}
                  disabled={Boolean(editingSchedule)}
                  ariaLabel="Bác sĩ trực"
                  placeholder="Chọn bác sĩ"
                  options={doctors
                    .filter((doctor) => doctor.status === 'ACTIVE')
                    .map((doctor) => ({ value: doctor.id, label: doctor.fullName }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Khoa (không bắt buộc)</span>
                <SelectDropdown
                  value={departmentId}
                  onChange={setDepartmentId}
                  ariaLabel="Khoa của ca trực"
                  placeholder="Không gắn khoa"
                  options={[
                    { value: '', label: 'Không gắn khoa' },
                    ...departments
                      .filter((department) => department.status === 'ACTIVE')
                      .map((department) => ({
                        value: department.id,
                        label: `${department.code} — ${department.name}`,
                      })),
                  ]}
                />
              </div>
              <div className="flex flex-col gap-1 md:col-span-2">
                <span className="font-label text-label-md text-on-surface">Ca làm việc</span>
                <SelectDropdown
                  value={shift}
                  onChange={(value) => setShift(value as DoctorSchedule['shift'])}
                  ariaLabel="Ca làm việc"
                  options={[
                    { value: 'MORNING', label: 'Ca sáng' },
                    { value: 'AFTERNOON', label: 'Ca chiều' },
                    { value: 'EVENING', label: 'Ca tối' },
                  ]}
                />
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Bắt đầu</span>
                <input
                  required
                  type="time"
                  value={startTime}
                  onChange={(event) => setStartTime(event.target.value)}
                  className={fieldClassName}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Kết thúc</span>
                <input
                  required
                  type="time"
                  value={endTime}
                  onChange={(event) => setEndTime(event.target.value)}
                  className={fieldClassName}
                />
              </label>
            </div>
            {doctors.length === 0 && (
              <p className="font-body text-body-sm text-on-surface-variant">
                Chưa có bác sĩ tại bệnh viện. Thêm bác sĩ trong tab “Nhân sự &amp; Bác sĩ” trước.
              </p>
            )}
            <div className="flex justify-end gap-gutter-sm border-t border-surface-container pt-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setFormOpen(false);
                  setEditingSchedule(null);
                }}
                className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving || doctors.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap"
              >
                <Save size={16} aria-hidden="true" />{' '}
                {saving ? 'Đang lưu...' : editingSchedule ? 'Lưu thay đổi' : 'Tạo ca trực'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline text-title-md text-on-surface">
            Khung giờ tiếp nhận ({windows.length})
          </h2>
        </div>
        {windowsLoading ? (
          <p className="font-body text-body-md text-on-surface-variant">Đang tải khung giờ tiếp nhận...</p>
        ) : windows.length === 0 ? (
          <div className="flex items-center gap-3 text-on-surface-variant">
            <Clock size={18} className="text-primary shrink-0" aria-hidden="true" />
            <p className="font-body text-body-md">
              Chưa có khung giờ tiếp nhận nào vào ngày {scheduleDate}. Bấm “Tạo khung giờ” để mở đặt lịch.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-md text-center">
                  <th className="py-2.5 px-4 text-center">Khung giờ</th>
                  <th className="py-2.5 px-4 text-center">Dịch vụ</th>
                  <th className="py-2.5 px-4 text-center">Bác sĩ</th>
                  <th className="py-2.5 px-4 text-center">Sức chứa</th>
                  <th className="py-2.5 px-4 text-center">Trạng thái</th>
                  <th className="py-2.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {windows.map((windowItem) => {
                  const matchedService = serviceMap.get(windowItem.serviceId);
                  const statusMeta = WINDOW_STATUS_META[windowItem.status];
                  return (
                    <tr key={windowItem.id} className="font-body text-body-md">
                      <td className="py-3 pr-4 font-mono text-mono-sm">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock size={14} aria-hidden="true" />
                          {formatDateTime(windowItem.startTime, timeFormatter)} –{' '}
                          {formatDateTime(windowItem.endTime, timeFormatter)}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        {matchedService ? `${matchedService.code} — ${matchedService.name}` : windowItem.serviceId}
                      </td>
                      <td className="py-3 pr-4">
                        {windowItem.doctorId ? (
                          <span className="inline-flex items-center gap-1.5">
                            <UserRound size={15} aria-hidden="true" />
                            {doctorMap.get(windowItem.doctorId) ?? windowItem.doctorId}
                          </span>
                        ) : (
                          <span className="text-on-surface-variant">Theo phòng khám</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono text-mono-sm">
                        {windowItem.capacity}
                        {windowItem.overbookingLimit > 0 ? ` (+${windowItem.overbookingLimit})` : ''}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          disabled={busyWindowId === windowItem.id}
                          onClick={() => void toggleWindowStatus(windowItem)}
                          className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] font-label text-label-sm cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap ${
                            windowItem.status === 'CLOSED'
                              ? 'bg-primary-soft text-on-primary-soft'
                              : 'bg-error-container text-on-error-container'
                          }`}
                        >
                          {windowItem.status === 'CLOSED' ? (
                            <>
                              <LockOpen size={14} aria-hidden="true" /> Mở lại
                            </>
                          ) : (
                            <>
                              <Lock size={14} aria-hidden="true" /> Đóng khung
                            </>
                          )}
                        </button>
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
        <h2 className="font-headline text-title-md text-on-surface">Ca trực bác sĩ ({schedules.length})</h2>
        {loading ? (
          <p className="font-body text-body-md text-on-surface-variant">Đang tải lịch trực...</p>
        ) : schedules.length === 0 ? (
          <div className="flex items-center gap-3 text-on-surface-variant">
            <CalendarClock size={18} className="text-primary shrink-0" aria-hidden="true" />
            <p className="font-body text-body-md">Chưa có ca trực nào vào ngày {scheduleDate}.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-md text-center">
                  <th className="py-2.5 px-4 text-center">Bác sĩ</th>
                  <th className="py-2.5 px-4 text-center">Ca trực</th>
                  <th className="py-2.5 px-4 text-center">Khung giờ</th>
                  <th className="py-2.5 px-4 text-center">Trạng thái</th>
                  <th className="py-2.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {schedules.map((schedule) => (
                  <tr key={schedule.id} className="font-body text-body-md">
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-2">
                        <UserRound size={15} aria-hidden="true" />
                        {doctorMap.get(schedule.doctorId) ?? schedule.doctorId}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      {schedule.shift === 'MORNING' ? 'Ca sáng' : schedule.shift === 'AFTERNOON' ? 'Ca chiều' : 'Ca tối'}
                    </td>
                    <td className="py-3 pr-4 font-mono text-mono-sm">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={14} aria-hidden="true" />
                        {formatDateTime(schedule.startTime, timeFormatter)} –{' '}
                        {formatDateTime(schedule.endTime, timeFormatter)} ·{' '}
                        {formatDateTime(schedule.startTime, dateFormatter)}
                      </span>
                    </td>
                    <td className="py-3 pr-4">{schedule.status}</td>
                    <td className="py-3 text-right">
                      {schedule.status === 'ACTIVE' && leaveScheduleId !== schedule.id && (
                        <>
                          <button
                            type="button"
                            onClick={() => startCreateWindow(schedule)}
                            className="inline-flex items-center gap-1 px-2.5 h-8 mr-1 rounded-[6px] bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-sm cursor-pointer hover:bg-surface-container justify-center whitespace-nowrap"
                          >
                            <Plus size={14} aria-hidden="true" /> Tạo khung giờ
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditSchedule(schedule)}
                            className="inline-flex items-center gap-1 px-2.5 h-8 mr-1 rounded-[6px] bg-primary-soft text-on-primary-soft font-label text-label-sm cursor-pointer justify-center whitespace-nowrap"
                          >
                            <Pencil size={14} aria-hidden="true" /> Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => setLeaveScheduleId(schedule.id)}
                            className="inline-flex items-center justify-center px-2.5 h-8 rounded-[6px] bg-error-container text-on-error-container font-label text-label-sm cursor-pointer whitespace-nowrap"
                          >
                            Đánh dấu nghỉ
                          </button>
                        </>
                      )}
                      {leaveScheduleId === schedule.id && (
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void markLeave(schedule);
                          }}
                          className="flex items-center justify-end gap-1.5"
                        >
                          <input
                            required
                            value={leaveReason}
                            onChange={(event) => setLeaveReason(event.target.value)}
                            placeholder="Lý do nghỉ"
                            className={`${fieldClassName} min-w-36`}
                          />
                          <button
                            type="submit"
                            disabled={busyScheduleId === schedule.id}
                            className="inline-flex items-center justify-center px-2.5 h-8 rounded-[6px] bg-primary text-on-primary font-label text-label-sm cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLeaveScheduleId(null);
                              setLeaveReason('');
                            }}
                            className="inline-flex items-center justify-center px-2.5 h-8 rounded-[6px] border border-outline-variant font-label text-label-sm cursor-pointer whitespace-nowrap"
                          >
                            Hủy
                          </button>
                        </form>
                      )}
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
