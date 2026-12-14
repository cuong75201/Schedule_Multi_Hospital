import { Pencil, Plus, RotateCcw, Save, Stethoscope, UserRound, UserX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/Auth.context';
import { useToast } from '@/context/Toast.context';
import useCallApi from '@/hook/useCallApi';
import type { Doctor } from '@/response/DoctorResponse';
import type { HospitalStaff } from '@/response/HospitalStaffResponse';
import {
  activateHospitalStaff,
  createHospitalStaffAccount,
  deactivateHospitalStaff,
  getHospitalStaffByRole,
  updateHospitalStaff,
} from '@/service/HospitalStaffService';
import {
  activateHospitalDoctor,
  createHospitalDoctor,
  deactivateHospitalDoctor,
  getHospitalDoctors,
  updateHospitalDoctor,
} from '@/service/DoctorScheduleService';

type StaffManagementPanelProps = {
  hospitalId: string;
  hospitalName: string;
};

type StaffFormMode = 'create' | 'edit';

const fieldClassName =
  'h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 font-body text-body-md text-on-surface';

const STAFF_ROLES: HospitalStaff['role'][] = ['ADMIN', 'STAFF'];

export default function StaffManagementPanel({ hospitalId, hospitalName }: StaffManagementPanelProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { execute } = useCallApi({ showErrorToast: true });
  const executeRef = useRef(execute);
  const [staff, setStaff] = useState<HospitalStaff[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [staffFormOpen, setStaffFormOpen] = useState(false);
  const [staffFormMode, setStaffFormMode] = useState<StaffFormMode>('create');
  const [editingStaff, setEditingStaff] = useState<HospitalStaff | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffUsername, setStaffUsername] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffConfirmPassword, setStaffConfirmPassword] = useState('');
  const [doctorFormOpen, setDoctorFormOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [doctorName, setDoctorName] = useState('');
  const [doctorLicense, setDoctorLicense] = useState('');
  const [doctorPhone, setDoctorPhone] = useState('');
  const [doctorEmail, setDoctorEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyStaffId, setBusyStaffId] = useState<string | null>(null);
  const [busyDoctorId, setBusyDoctorId] = useState<string | null>(null);

  useEffect(() => {
    executeRef.current = execute;
  }, [execute]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void Promise.all([
      Promise.all(
        STAFF_ROLES.map((role) =>
          executeRef.current(
            () => getHospitalStaffByRole(hospitalId, role, controller.signal),
            controller.signal,
          ),
        ),
      ),
      executeRef.current(() => getHospitalDoctors(hospitalId, controller.signal, true), controller.signal),
    ])
      .then(([staffResults, doctorResult]) => {
        if (controller.signal.aborted) return;
        const loadedStaff = staffResults.flatMap((result) =>
          result && !('failed' in result) && result.result ? result.result : [],
        );
        setStaff(loadedStaff);
        if (doctorResult && !('failed' in doctorResult) && doctorResult.result) {
          setDoctors(doctorResult.result);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [hospitalId]);

  const resetStaffForm = () => {
    setStaffFormOpen(false);
    setEditingStaff(null);
    setStaffName('');
    setStaffUsername('');
    setStaffPhone('');
    setStaffEmail('');
    setStaffPassword('');
    setStaffConfirmPassword('');
  };

  const startCreateStaff = () => {
    setStaffFormMode('create');
    setEditingStaff(null);
    setStaffName('');
    setStaffUsername('');
    setStaffPhone('');
    setStaffEmail('');
    setStaffPassword('');
    setStaffConfirmPassword('');
    setStaffFormOpen(true);
  };

  const startEditStaff = (item: HospitalStaff) => {
    setStaffFormMode('edit');
    setEditingStaff(item);
    setStaffName(item.fullName);
    setStaffUsername('');
    setStaffPhone('');
    setStaffEmail('');
    setStaffPassword('');
    setStaffConfirmPassword('');
    setStaffFormOpen(true);
  };

  const saveStaff = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fullName = staffName.trim();
    if (!fullName) return;
    const username = staffUsername.trim();
    const phone = staffPhone.replace(/\s+/g, '');
    const email = staffEmail.trim();
    if (staffFormMode === 'create' && staffPassword !== staffConfirmPassword) {
      showToast('Không thể tạo tài khoản', 'Mật khẩu xác nhận không khớp.', 'error');
      return;
    }

    setSaving(true);
    try {
      const response =
        staffFormMode === 'edit' && editingStaff
          ? await execute(() =>
              updateHospitalStaff(hospitalId, editingStaff.id, { fullName }),
            )
          : await execute(() =>
              createHospitalStaffAccount(hospitalId, {
                fullName,
                username,
                password: staffPassword,
                confirmPassword: staffConfirmPassword,
                patientInfo: { phone, email },
              }),
            );
      if (!response || 'failed' in response || !response.result) return;
      const saved = response.result;
      setStaff((previous) =>
        editingStaff
          ? previous.map((item) => (item.id === saved.id ? saved : item))
          : [...previous, saved],
      );
      showToast(
        'Thành công',
        editingStaff
          ? 'Đã cập nhật nhân sự.'
          : `Đã tạo tài khoản STAFF và liên kết. ID tài khoản: ${saved.userAccountId}`,
        'success',
      );
      resetStaffForm();
    } finally {
      setSaving(false);
    }
  };

  const disableStaff = async (item: HospitalStaff) => {
    setBusyStaffId(item.id);
    try {
      const response = await execute(() => deactivateHospitalStaff(hospitalId, item.id));
      if (!response || 'failed' in response) return;
      setStaff((previous) =>
        previous.map((staffItem) =>
          staffItem.id === item.id ? { ...staffItem, status: 'INACTIVE' } : staffItem,
        ),
      );
      showToast('Thành công', `Đã ngừng kích hoạt ${item.fullName}.`, 'success');
    } finally {
      setBusyStaffId(null);
    }
  };

  const enableStaff = async (item: HospitalStaff) => {
    setBusyStaffId(item.id);
    try {
      const response = await execute(() => activateHospitalStaff(hospitalId, item.id));
      if (!response || 'failed' in response) return;
      setStaff((previous) =>
        previous.map((staffItem) =>
          staffItem.id === item.id ? { ...staffItem, status: 'ACTIVE' } : staffItem,
        ),
      );
      showToast('Đã khôi phục', `Đã khôi phục nhân sự ${item.fullName}.`, 'success');
    } finally {
      setBusyStaffId(null);
    }
  };

  const saveDoctor = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fullName = doctorName.trim();
    if (!fullName) return;
    setSaving(true);
    try {
      const payload = {
          fullName,
          licenseNo: doctorLicense.trim() || null,
          phone: doctorPhone.trim() || null,
          email: doctorEmail.trim() || null,
      };
      const response = editingDoctor
        ? await execute(() => updateHospitalDoctor(hospitalId, editingDoctor.id, payload))
        : await execute(() => createHospitalDoctor(hospitalId, payload));
      if (!response || 'failed' in response || !response.result) return;
      const savedDoctor = response.result;
      setDoctors((previous) =>
        editingDoctor
          ? previous.map((doctor) => (doctor.id === savedDoctor.id ? savedDoctor : doctor))
          : [...previous, savedDoctor],
      );
      setDoctorName('');
      setDoctorLicense('');
      setDoctorPhone('');
      setDoctorEmail('');
      setDoctorFormOpen(false);
      setEditingDoctor(null);
      showToast(
        'Thành công',
        editingDoctor ? `Đã cập nhật hồ sơ ${savedDoctor.fullName}.` : `Đã tạo hồ sơ bác sĩ ${savedDoctor.fullName}.`,
        'success',
      );
    } finally {
      setSaving(false);
    }
  };

  const startEditDoctor = (doctor: Doctor) => {
    setEditingDoctor(doctor);
    setDoctorName(doctor.fullName);
    setDoctorLicense(doctor.licenseNo ?? '');
    setDoctorPhone(doctor.phone ?? '');
    setDoctorEmail(doctor.email ?? '');
    setDoctorFormOpen(true);
  };

  const deactivateDoctor = async (doctor: Doctor) => {
    setBusyDoctorId(doctor.id);
    try {
      const response = await execute(() => deactivateHospitalDoctor(hospitalId, doctor.id));
      if (!response || 'failed' in response) return;
      setDoctors((previous) =>
        previous.map((item) =>
          item.id === doctor.id ? { ...item, status: 'INACTIVE' } : item,
        ),
      );
      showToast('Thành công', `Đã ngừng phân công ${doctor.fullName} tại bệnh viện.`, 'success');
    } finally {
      setBusyDoctorId(null);
    }
  };

  const enableDoctor = async (doctor: Doctor) => {
    setBusyDoctorId(doctor.id);
    try {
      const response = await execute(() => activateHospitalDoctor(hospitalId, doctor.id));
      if (!response || 'failed' in response) return;
      setDoctors((previous) =>
        previous.map((item) =>
          item.id === doctor.id ? { ...item, status: 'ACTIVE' } : item,
        ),
      );
      showToast('Đã khôi phục', `Đã khôi phục phân công ${doctor.fullName}.`, 'success');
    } finally {
      setBusyDoctorId(null);
    }
  };

  const startCreateDoctor = () => {
    setEditingDoctor(null);
    setDoctorName('');
    setDoctorLicense('');
    setDoctorPhone('');
    setDoctorEmail('');
    setDoctorFormOpen(true);
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-md text-on-surface">Nhân sự &amp; Bác sĩ</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Tại {hospitalName}: nhân sự dùng để gán quyền ADMIN/STAFF cho tài khoản đã có; bác sĩ là hồ sơ riêng dùng cho phân công và lập lịch khám.
        </p>
      </div>

      <section className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-lg text-on-surface">Nhân sự bệnh viện</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Danh sách nhân sự và thao tác thêm/sửa cùng nằm tại đây. Khi thêm mới, hệ thống tạo tài khoản đăng nhập, gán vai trò STAFF và tự liên kết với bệnh viện.
            </p>
          </div>
          <button type="button" onClick={startCreateStaff} className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md cursor-pointer self-start justify-center whitespace-nowrap">
            <Plus size={16} aria-hidden="true" /> Thêm nhân sự
          </button>
        </div>

        {staffFormOpen && (
          <form onSubmit={saveStaff} className="rounded-[8px] border border-outline-variant bg-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
            <h3 className="font-label text-label-md text-on-surface">{staffFormMode === 'edit' ? 'Sửa thông tin nhân sự' : 'Thêm nhân sự'}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Họ tên</span>
                <input required maxLength={255} value={staffName} onChange={(event) => setStaffName(event.target.value)} className={fieldClassName} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Vai trò</span>
                <input
                  value={editingStaff?.role === 'ADMIN' ? 'Quản trị (ADMIN)' : 'Nhân viên (STAFF)'}
                  readOnly
                  className={fieldClassName}
                />
              </label>
              {staffFormMode === 'create' && (
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Username</span>
                  <input required value={staffUsername} onChange={(event) => setStaffUsername(event.target.value)} className={fieldClassName} />
                </label>
              )}
              {staffFormMode === 'create' && (
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Số điện thoại</span>
                  <input required type="tel" pattern="(?:0|\+84)[1-9][0-9]{8,9}" value={staffPhone} onChange={(event) => setStaffPhone(event.target.value)} className={fieldClassName} />
                </label>
              )}
              {staffFormMode === 'create' && (
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Email</span>
                  <input required type="email" value={staffEmail} onChange={(event) => setStaffEmail(event.target.value)} className={fieldClassName} />
                </label>
              )}
              {staffFormMode === 'create' && (
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Mật khẩu ban đầu</span>
                  <input required minLength={6} maxLength={20} type="password" value={staffPassword} onChange={(event) => setStaffPassword(event.target.value)} className={fieldClassName} />
                </label>
              )}
              {staffFormMode === 'create' && (
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Xác nhận mật khẩu</span>
                  <input required minLength={6} maxLength={20} type="password" value={staffConfirmPassword} onChange={(event) => setStaffConfirmPassword(event.target.value)} className={fieldClassName} />
                </label>
              )}
            </div>
            <div className="flex items-center justify-end gap-gutter-sm">
              <button type="button" onClick={resetStaffForm} className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer whitespace-nowrap">Hủy</button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap">
                <Save size={16} aria-hidden="true" /> {saving ? 'Đang lưu...' : staffFormMode === 'edit' ? 'Lưu thay đổi' : 'Tạo tài khoản STAFF'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="font-body text-body-md text-on-surface-variant">Đang tải nhân sự...</p>
        ) : staff.length === 0 ? (
          <p className="font-body text-body-md text-on-surface-variant">Chưa có nhân sự nào được gán cho bệnh viện.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-md text-center">
                  <th className="py-2.5 px-4 text-center">Họ tên</th>
                  <th className="py-2.5 px-4 text-center">Vai trò</th>
                  <th className="py-2.5 px-4 text-center">Tài khoản</th>
                  <th className="py-2.5 px-4 text-center">Trạng thái</th>
                  <th className="py-2.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {staff.map((item) => (
                  <tr key={item.id} className="font-body text-body-md">
                    <td className="py-3 pr-4 font-medium text-on-surface">{item.fullName}</td>
                    <td className="py-3 pr-4">{item.role}</td>
                    <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface-variant">{item.userAccountId ?? 'Chưa liên kết'}</td>
                    <td className="py-3 pr-4">{item.status}</td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => startEditStaff(item)} className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft font-label text-label-sm cursor-pointer justify-center whitespace-nowrap">
                          <Pencil size={14} aria-hidden="true" /> Sửa
                        </button>
                        {item.status === 'ACTIVE' ? (
                          <button
                            type="button"
                            disabled={
                              busyStaffId === item.id ||
                              (item.role === 'ADMIN' && item.userAccountId === user?.accountId)
                            }
                            title={
                              item.role === 'ADMIN' && item.userAccountId === user?.accountId
                                ? 'Không thể tự ngừng quyền ADMIN của tài khoản đang đăng nhập.'
                                : undefined
                            }
                            onClick={() => void disableStaff(item)}
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-error-container text-on-error-container font-label text-label-sm cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap"
                          >
                            <UserX size={14} aria-hidden="true" /> Ngừng
                          </button>
                        ) : item.status === 'INACTIVE' ? (
                          <button
                            type="button"
                            disabled={busyStaffId === item.id}
                            onClick={() => void enableStaff(item)}
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft font-label text-label-sm cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap"
                          >
                            <RotateCcw size={14} aria-hidden="true" /> Khôi phục
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-lg text-on-surface">Bác sĩ</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Hồ sơ bác sĩ độc lập với tài khoản đăng nhập; tạo mới sẽ tạo hồ sơ và gắn bác sĩ vào bệnh viện để quản lý lịch khám.
            </p>
          </div>
          <button type="button" onClick={startCreateDoctor} className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md cursor-pointer self-start justify-center whitespace-nowrap">
            <Stethoscope size={16} aria-hidden="true" /> Thêm bác sĩ
          </button>
        </div>

        {doctorFormOpen && (
          <form onSubmit={saveDoctor} className="rounded-[8px] border border-outline-variant bg-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
            <h3 className="font-label text-label-md text-on-surface">{editingDoctor ? 'Sửa hồ sơ bác sĩ' : 'Thêm bác sĩ'}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Họ tên</span>
                <input required maxLength={255} value={doctorName} onChange={(event) => setDoctorName(event.target.value)} className={fieldClassName} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Số giấy phép</span>
                <input maxLength={255} value={doctorLicense} onChange={(event) => setDoctorLicense(event.target.value)} className={fieldClassName} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Số điện thoại</span>
                <input maxLength={20} value={doctorPhone} onChange={(event) => setDoctorPhone(event.target.value)} className={fieldClassName} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Email</span>
                <input type="email" maxLength={255} value={doctorEmail} onChange={(event) => setDoctorEmail(event.target.value)} className={fieldClassName} />
              </label>
            </div>
            <div className="flex justify-end gap-gutter-sm">
              <button type="button" onClick={() => { setDoctorFormOpen(false); setEditingDoctor(null); }} className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer whitespace-nowrap">Hủy</button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap">
                <Save size={16} aria-hidden="true" /> {saving ? 'Đang lưu...' : editingDoctor ? 'Lưu thay đổi' : 'Lưu bác sĩ'}
              </button>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Hồ sơ bác sĩ dùng chung giữa các bệnh viện; thay đổi thông tin cơ bản sẽ cập nhật hồ sơ dùng chung.
            </p>
          </form>
        )}

        {loading ? (
          <p className="font-body text-body-md text-on-surface-variant">Đang tải bác sĩ...</p>
        ) : doctors.length === 0 ? (
          <p className="font-body text-body-md text-on-surface-variant">Chưa có bác sĩ nào được gắn với cơ sở này.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-md text-center">
                  <th className="py-2.5 px-4 text-center">Bác sĩ</th>
                  <th className="py-2.5 px-4 text-center">Số giấy phép</th>
                  <th className="py-2.5 px-4 text-center">Liên hệ</th>
                  <th className="py-2.5 px-4 text-center">Trạng thái</th>
                  <th className="py-2.5 px-4 text-center">Mã hồ sơ</th>
                  <th className="py-2.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {doctors.map((doctor) => (
                  <tr key={doctor.id} className="font-body text-body-md">
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-2"><UserRound size={15} aria-hidden="true" />{doctor.fullName}</span>
                    </td>
                    <td className="py-3 pr-4">{doctor.licenseNo ?? '—'}</td>
                    <td className="py-3 pr-4">{doctor.phone ?? doctor.email ?? '—'}</td>
                    <td className="py-3 pr-4">{doctor.status}</td>
                    <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface-variant">{doctor.id}</td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => startEditDoctor(doctor)} className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft font-label text-label-sm cursor-pointer justify-center whitespace-nowrap">
                          <Pencil size={14} aria-hidden="true" /> Sửa
                        </button>
                        {doctor.status === 'ACTIVE' ? (
                          <button
                            type="button"
                            disabled={busyDoctorId === doctor.id}
                            onClick={() => void deactivateDoctor(doctor)}
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-error-container text-on-error-container font-label text-label-sm cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap"
                          >
                            <UserX size={14} aria-hidden="true" /> Ngừng
                          </button>
                        ) : doctor.status === 'INACTIVE' ? (
                          <button
                            type="button"
                            disabled={busyDoctorId === doctor.id}
                            onClick={() => void enableDoctor(doctor)}
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft font-label text-label-sm cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap"
                          >
                            <RotateCcw size={14} aria-hidden="true" /> Khôi phục
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

    </section>
  );
}
