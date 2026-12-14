import { Eye, Pencil, Plus, Save } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/context/Toast.context';
import useCallApi from '@/hook/useCallApi';
import type { Department } from '@/response/HospitalDetailResponse';
import { createDepartment, updateDepartment } from '@/service/TenantService';

type DepartmentManagementPanelProps = {
  hospitalId: string;
  departments: Department[];
  loading: boolean;
  onDepartmentsChange: (departments: Department[]) => void;
};

const fieldClassName =
  'h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 font-body text-body-md text-on-surface';

export default function DepartmentManagementPanel({
  hospitalId,
  departments,
  loading,
  onDepartmentsChange,
}: DepartmentManagementPanelProps) {
  const { showToast } = useToast();
  const { execute } = useCallApi({ showErrorToast: true });
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [viewing, setViewing] = useState<Department | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setFormOpen(false);
    setEditing(null);
    setCode('');
    setName('');
  };

  const startCreate = () => {
    setViewing(null);
    setEditing(null);
    setCode('');
    setName('');
    setFormOpen(true);
  };

  const startEdit = (department: Department) => {
    setViewing(null);
    setEditing(department);
    setCode(department.code);
    setName(department.name);
    setFormOpen(true);
  };

  const saveDepartment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = { code: code.trim(), name: name.trim() };
    if (!payload.code || !payload.name) return;

    setSaving(true);
    try {
      const response = editing
        ? await execute(() => updateDepartment(hospitalId, editing.id, payload))
        : await execute(() => createDepartment(hospitalId, payload));
      if (!response || 'failed' in response || !response.result) return;

      const saved = response.result;
      onDepartmentsChange(
        editing
          ? departments.map((department) => (department.id === saved.id ? saved : department))
          : [...departments, saved],
      );
      showToast('Thành công', editing ? 'Đã cập nhật thông tin khoa.' : 'Đã tạo khoa mới.', 'success');
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
        <h2 className="font-headline text-title-lg text-on-surface">Danh sách chuyên khoa ({departments.length})</h2>
        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer self-start justify-center whitespace-nowrap"
        >
          <Plus size={16} aria-hidden="true" />
          <span>Thêm chuyên khoa</span>
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={saveDepartment}
          className="rounded-[8px] border border-outline-variant bg-surface-container-low p-gutter-md flex flex-col gap-gutter-sm"
        >
          <h3 className="font-label text-label-md text-on-surface">
            {editing ? `Sửa khoa ${editing.code}` : 'Thêm chuyên khoa'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Mã khoa</span>
              <input
                type="text"
                required
                maxLength={255}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                className={fieldClassName}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Tên chuyên khoa</span>
              <input
                type="text"
                required
                maxLength={255}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={fieldClassName}
              />
            </label>
          </div>
          <div className="flex items-center justify-end gap-gutter-sm">
            <button type="button" onClick={resetForm} className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer whitespace-nowrap">
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap"
            >
              <Save size={16} aria-hidden="true" />
              {saving ? 'Đang lưu...' : 'Lưu khoa'}
            </button>
          </div>
        </form>
      )}

      {viewing && (
        <div className="rounded-[8px] border border-outline-variant bg-surface-container-low p-gutter-md flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-label text-label-md text-on-surface">Thông tin khoa</h3>
            <button type="button" onClick={() => setViewing(null)} className="inline-flex items-center justify-center font-label text-label-sm text-primary cursor-pointer whitespace-nowrap">
              Đóng
            </button>
          </div>
          <p className="font-body text-body-md text-on-surface">Mã khoa: {viewing.code}</p>
          <p className="font-body text-body-md text-on-surface">Tên khoa: {viewing.name}</p>
          <p className="font-body text-body-md text-on-surface">Trạng thái: {viewing.status}</p>
        </div>
      )}

      {loading ? (
        <p className="font-body text-body-md text-on-surface-variant">Đang tải danh sách chuyên khoa...</p>
      ) : departments.length === 0 ? (
        <p className="font-body text-body-md text-on-surface-variant">Chưa có chuyên khoa nào được khai báo.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-md text-center">
                <th className="py-2.5 px-4 text-center">Mã khoa</th>
                <th className="py-2.5 px-4 text-center">Tên chuyên khoa</th>
                <th className="py-2.5 px-4 text-center">Trạng thái</th>
                <th className="py-2.5 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {departments.map((department) => (
                <tr key={department.id} className="font-body text-body-md">
                  <td className="py-3 pr-4 font-mono text-mono-sm text-primary">{department.code}</td>
                  <td className="py-3 pr-4 text-on-surface font-medium">{department.name}</td>
                  <td className="py-3 pr-4">
                    <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${department.status === 'ACTIVE' ? 'bg-success-container text-on-success-container' : 'bg-surface-container text-on-surface-variant'}`}>
                      {department.status}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button type="button" onClick={() => setViewing(department)} className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-label text-label-sm cursor-pointer justify-center whitespace-nowrap">
                        <Eye size={14} aria-hidden="true" /> Xem
                      </button>
                      <button type="button" onClick={() => startEdit(department)} className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft font-label text-label-sm cursor-pointer justify-center whitespace-nowrap">
                        <Pencil size={14} aria-hidden="true" /> Sửa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
