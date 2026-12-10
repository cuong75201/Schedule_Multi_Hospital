import { CalendarClock, Clock, Pencil, Plus, Save, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useToast } from '@/context/Toast.context';
import useCallApi from '@/hook/useCallApi';
import type { Department } from '@/response/HospitalDetailResponse';
import type { Doctor } from '@/response/DoctorResponse';
import type { DoctorSchedule } from '@/response/DoctorScheduleResponse';
import {
  createDoctorSchedule,
  getHospitalDoctors,
  getHospitalSchedules,
  setScheduleLeave,
  updateDoctorSchedule,
} from '@/service/DoctorScheduleService';
import { getHospitalDepartments } from '@/service/TenantService';

type ScheduleManagementPanelProps = {
  hospitalId: string;
  timezone: string;
};

const fieldClassName =
  'rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body text-body-md text-on-surface';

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
  const date = new Date(value);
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
  const date = new Date(value);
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
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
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
  const doctorMap = new Map(doctors.map((doctor) => [doctor.id, doctor.fullName]));

  useEffect(() => {
    executeRef.current = execute;
  }, [execute]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      executeRef.current(() => getHospitalDoctors(hospitalId, controller.signal), controller.signal),
      executeRef.current(() => getHospitalDepartments(hospitalId, controller.signal), controller.signal),
    ]).then(([doctorResponse, departmentResponse]) => {
      if (controller.signal.aborted) return;
      if (doctorResponse && !('failed' in doctorResponse) && doctorResponse.result) {
        setDoctors(doctorResponse.result);
        setDoctorId((current) => current || doctorResponse.result?.[0]?.id || '');
      }
      if (departmentResponse && !('failed' in departmentResponse) && departmentResponse.result) {
        setDepartments(departmentResponse.result);
      }
    });
    return () => controller.abort();
  }, [hospitalId]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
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

  const startCreateSchedule = () => {
    setEditingSchedule(null);
    setDoctorId(doctors[0]?.id ?? '');
    setDepartmentId('');
    setShift('MORNING');
    setStartTime('09:00');
    setEndTime('12:00');
    setFormOpen(true);
  };

  const startEditSchedule = (schedule: DoctorSchedule) => {
    setEditingSchedule(schedule);
    setDoctorId(schedule.doctorId);
    setDepartmentId(schedule.departmentId ?? '');
    setShift(schedule.shift);
    setScheduleDate(getDateInputValue(schedule.scheduleDate, timezone));
    setStartTime(getTimeInputValue(schedule.startTime, timezone));
    setEndTime(getTimeInputValue(schedule.endTime, timezone));
    setFormOpen(true);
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
            Xem lịch theo ngày, tạo ca trực và đánh dấu ca nghỉ cho bác sĩ.
          </p>
        </div>
        <div className="flex items-end gap-gutter-sm">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Ngày làm việc</span>
            <input type="date" value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} className={fieldClassName} />
          </label>
          <button type="button" onClick={startCreateSchedule} className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md cursor-pointer">
            <Plus size={16} aria-hidden="true" /> Thêm ca
          </button>
        </div>
      </div>

      {formOpen && (
        <form onSubmit={createSchedule} className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-headline text-title-md text-on-surface">{editingSchedule ? 'Sửa ca trực' : 'Tạo ca trực'}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Bác sĩ</span>
              <SelectDropdown
                value={doctorId}
                onChange={setDoctorId}
                disabled={Boolean(editingSchedule)}
                ariaLabel="Bác sĩ trực"
                placeholder="Chọn bác sĩ"
                options={doctors.filter((doctor) => doctor.status === 'ACTIVE').map((doctor) => ({ value: doctor.id, label: doctor.fullName }))}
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
                  ...departments.filter((department) => department.status === 'ACTIVE').map((department) => ({
                    value: department.id,
                    label: `${department.code} — ${department.name}`,
                  })),
                ]}
              />
            </div>
            <div className="flex flex-col gap-1">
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
              <input required type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} className={fieldClassName} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Kết thúc</span>
              <input required type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} className={fieldClassName} />
            </label>
          </div>
          {doctors.length === 0 && (
            <p className="font-body text-body-sm text-on-surface-variant">
              Chưa có bác sĩ tại bệnh viện. Thêm bác sĩ trong tab “Nhân sự &amp; Bác sĩ” trước.
            </p>
          )}
          <div className="flex justify-end gap-gutter-sm">
            <button type="button" onClick={() => { setFormOpen(false); setEditingSchedule(null); }} className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer">Hủy</button>
            <button type="submit" disabled={saving || doctors.length === 0} className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-primary text-on-primary font-label text-label-md cursor-pointer disabled:opacity-50">
              <Save size={16} aria-hidden="true" /> {saving ? 'Đang lưu...' : editingSchedule ? 'Lưu thay đổi' : 'Tạo ca trực'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg">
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
                <tr className="border-b border-outline-variant text-on-surface-variant font-label text-label-md">
                  <th className="py-2.5 pr-4">Bác sĩ</th>
                  <th className="py-2.5 pr-4">Ca trực</th>
                  <th className="py-2.5 pr-4">Khung giờ</th>
                  <th className="py-2.5 pr-4">Trạng thái</th>
                  <th className="py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {schedules.map((schedule) => (
                  <tr key={schedule.id} className="font-body text-body-md">
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-2"><UserRound size={15} aria-hidden="true" />{doctorMap.get(schedule.doctorId) ?? schedule.doctorId}</span>
                    </td>
                    <td className="py-3 pr-4">{schedule.shift === 'MORNING' ? 'Ca sáng' : schedule.shift === 'AFTERNOON' ? 'Ca chiều' : 'Ca tối'}</td>
                    <td className="py-3 pr-4 font-mono text-mono-sm">
                      <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden="true" />
                        {formatDateTime(schedule.startTime, timeFormatter)} – {formatDateTime(schedule.endTime, timeFormatter)} · {formatDateTime(schedule.startTime, dateFormatter)}
                      </span>
                    </td>
                    <td className="py-3 pr-4">{schedule.status}</td>
                    <td className="py-3 text-right">
                      {schedule.status === 'ACTIVE' && leaveScheduleId !== schedule.id && (
                        <button type="button" onClick={() => startEditSchedule(schedule)} className="inline-flex items-center gap-1 px-2.5 py-1.5 mr-1 rounded-md bg-primary-soft text-on-primary-soft font-label text-label-sm cursor-pointer">
                          <Pencil size={14} aria-hidden="true" /> Sửa
                        </button>
                      )}
                      {schedule.status === 'ACTIVE' && leaveScheduleId !== schedule.id && (
                        <button type="button" onClick={() => setLeaveScheduleId(schedule.id)} className="px-2.5 py-1.5 rounded-md bg-error-container text-on-error-container font-label text-label-sm cursor-pointer">
                          Đánh dấu nghỉ
                        </button>
                      )}
                      {leaveScheduleId === schedule.id && (
                        <form onSubmit={(event) => { event.preventDefault(); void markLeave(schedule); }} className="flex items-center justify-end gap-1.5">
                          <input required value={leaveReason} onChange={(event) => setLeaveReason(event.target.value)} placeholder="Lý do nghỉ" className={`${fieldClassName} min-w-36`} />
                          <button type="submit" disabled={busyScheduleId === schedule.id} className="px-2.5 py-1.5 rounded-md bg-primary text-on-primary font-label text-label-sm cursor-pointer disabled:opacity-50">Lưu</button>
                          <button type="button" onClick={() => { setLeaveScheduleId(null); setLeaveReason(''); }} className="px-2.5 py-1.5 rounded-md border border-outline-variant font-label text-label-sm cursor-pointer">Hủy</button>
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
