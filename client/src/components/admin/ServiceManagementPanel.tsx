import { Eye, Pencil, Plus, Save } from 'lucide-react';
import { useState } from 'react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useToast } from '@/context/Toast.context';
import useCallApi from '@/hook/useCallApi';
import type { Department } from '@/response/HospitalDetailResponse';
import type { Service } from '@/response/ServiceResponse';
import { createService, updateService, type CreateServicePayload } from '@/service/TenantService';

type ServiceManagementPanelProps = {
  hospitalId: string;
  departments: Department[];
  services: Service[];
  loading: boolean;
  onServicesChange: (services: Service[]) => void;
};

const fieldClassName =
  'h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 font-body text-body-md text-on-surface';

const formatPrice = (value: number | null) =>
  value == null ? 'Liên hệ' : `${new Intl.NumberFormat('vi-VN').format(value)} đ`;

export default function ServiceManagementPanel({
  hospitalId,
  departments,
  services,
  loading,
  onServicesChange,
}: ServiceManagementPanelProps) {
  const { showToast } = useToast();
  const { execute } = useCallApi({ showErrorToast: true });
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [viewing, setViewing] = useState<Service | null>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [durationMin, setDurationMin] = useState('');
  const [price, setPrice] = useState('');
  const [requiresDoctorSelection, setRequiresDoctorSelection] = useState(false);
  const [saving, setSaving] = useState(false);
  const departmentMap = new Map(departments.map((department) => [department.id, department]));

  const resetForm = () => {
    setFormOpen(false);
    setEditing(null);
    setDepartmentId('');
    setCode('');
    setName('');
    setDurationMin('');
    setPrice('');
    setRequiresDoctorSelection(false);
  };

  const startCreate = () => {
    setViewing(null);
    setEditing(null);
    setDepartmentId('');
    setCode('');
    setName('');
    setDurationMin('');
    setPrice('');
    setRequiresDoctorSelection(false);
    setFormOpen(true);
  };

  const startEdit = (service: Service) => {
    setViewing(null);
    setEditing(service);
    setDepartmentId(service.departmentId ?? '');
    setCode(service.code);
    setName(service.name);
    setDurationMin(service.durationMin == null ? '' : String(service.durationMin));
    setPrice(service.price == null ? '' : String(service.price));
    setRequiresDoctorSelection(service.requiresDoctorSelection);
    setFormOpen(true);
  };

  const saveService = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload: CreateServicePayload = {
      departmentId: departmentId || null,
      code: code.trim(),
      name: name.trim(),
      durationMin: durationMin ? Number.parseInt(durationMin, 10) : null,
      price: price ? Number.parseInt(price, 10) : null,
      requiresDoctorSelection,
    };
    if (!payload.code || !payload.name) return;

    setSaving(true);
    try {
      const response = editing
        ? await execute(() => updateService(hospitalId, editing.id, payload))
        : await execute(() => createService(hospitalId, payload));
      if (!response || 'failed' in response || !response.result) return;

      const saved = response.result;
      onServicesChange(
        editing
          ? services.map((service) => (service.id === saved.id ? saved : service))
          : [...services, saved],
      );
      showToast('Thành công', editing ? 'Đã cập nhật dịch vụ.' : 'Đã thêm dịch vụ.', 'success');
      resetForm();
    } finally {
      setSaving(false);
    }
  };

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
          onClick={startCreate}
          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer self-start justify-center whitespace-nowrap"
        >
          <Plus size={16} aria-hidden="true" />
          <span>Thêm dịch vụ</span>
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={saveService}
          className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-gutter-md"
        >
          <h2 className="font-headline text-title-md text-on-surface">
            {editing ? `Sửa dịch vụ ${editing.code}` : 'Thêm dịch vụ'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Mã dịch vụ</span>
              <input required maxLength={255} value={code} onChange={(event) => setCode(event.target.value)} className={fieldClassName} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Tên dịch vụ</span>
              <input required maxLength={255} value={name} onChange={(event) => setName(event.target.value)} className={fieldClassName} />
            </label>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Chuyên khoa</span>
              <SelectDropdown
                value={departmentId}
                onChange={setDepartmentId}
                ariaLabel="Chuyên khoa dịch vụ"
                placeholder="Dịch vụ chung"
                options={[
                  { value: '', label: 'Dịch vụ chung' },
                  ...departments.map((department) => ({
                    value: department.id,
                    label: `${department.code} — ${department.name}`,
                    disabled: department.status !== 'ACTIVE',
                  })),
                ]}
              />
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Thời lượng (phút)</span>
              <input type="number" min={1} value={durationMin} onChange={(event) => setDurationMin(event.target.value)} className={fieldClassName} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Đơn giá (đ)</span>
              <input type="number" min={0} step={1} value={price} onChange={(event) => setPrice(event.target.value)} className={fieldClassName} />
            </label>
            <label className="flex items-center gap-2 self-end rounded-[6px] border border-outline-variant bg-surface-container-low px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={requiresDoctorSelection}
                onChange={(event) => setRequiresDoctorSelection(event.target.checked)}
              />
              <span className="font-label text-label-md text-on-surface">Bắt buộc chọn bác sĩ</span>
            </label>
          </div>
          <div className="flex items-center justify-end gap-gutter-sm border-t border-surface-container pt-gutter-sm">
            <button type="button" onClick={resetForm} className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-label text-label-md cursor-pointer whitespace-nowrap">
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md cursor-pointer disabled:opacity-50 justify-center whitespace-nowrap"
            >
              <Save size={16} aria-hidden="true" />
              {saving ? 'Đang lưu...' : 'Lưu dịch vụ'}
            </button>
          </div>
          {departments.length === 0 && (
            <p className="font-body text-body-sm text-on-surface-variant">
              Chưa có khoa; dịch vụ vẫn có thể được tạo như dịch vụ chung.
            </p>
          )}
        </form>
      )}

      {viewing && (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-title-md text-on-surface">Chi tiết dịch vụ</h2>
            <button type="button" onClick={() => setViewing(null)} className="inline-flex items-center justify-center font-label text-label-sm text-primary cursor-pointer whitespace-nowrap">
              Đóng
            </button>
          </div>
          <p className="font-body text-body-md text-on-surface">Mã: {viewing.code} · {viewing.name}</p>
          <p className="font-body text-body-md text-on-surface">
            Chuyên khoa: {viewing.departmentId ? departmentMap.get(viewing.departmentId)?.name ?? '—' : 'Chung'}
          </p>
          <p className="font-body text-body-md text-on-surface">
            Thời lượng: {viewing.durationMin == null ? '—' : `${viewing.durationMin} phút`} · Đơn giá: {formatPrice(viewing.price)}
          </p>
          <p className="font-body text-body-md text-on-surface">
            Bác sĩ: {viewing.requiresDoctorSelection ? 'Bắt buộc chọn' : 'Tự động'} · Trạng thái: {viewing.status}
          </p>
        </div>
      )}

      <div className="bg-surface-container-lowest border border-outline-variant rounded-[8px] p-gutter-lg">
        {loading ? (
          <p className="font-body text-body-md text-on-surface-variant">Đang tải danh sách dịch vụ...</p>
        ) : services.length === 0 ? (
          <div className="flex flex-col gap-2">
            <p className="font-body text-body-md text-on-surface-variant">Bệnh viện chưa có dịch vụ nào.</p>
            {departments.length === 0 && (
              <p className="font-body text-body-sm text-on-surface-variant">Hãy tạo chuyên khoa trước khi thêm dịch vụ.</p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-md text-center">
                  <th className="py-2.5 px-4 text-center">Mã</th>
                  <th className="py-2.5 px-4 text-center">Tên dịch vụ</th>
                  <th className="py-2.5 px-4 text-center">Chuyên khoa</th>
                  <th className="py-2.5 px-4 text-center">Thời lượng</th>
                  <th className="py-2.5 px-4 text-center">Đơn giá</th>
                  <th className="py-2.5 px-4 text-center">Chọn bác sĩ</th>
                  <th className="py-2.5 px-4 text-center">Trạng thái</th>
                  <th className="py-2.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {services.map((service) => (
                  <tr key={service.id} className="font-body text-body-md">
                    <td className="py-3 pr-4 font-mono text-mono-sm text-primary">{service.code}</td>
                    <td className="py-3 pr-4 font-medium text-on-surface">{service.name}</td>
                    <td className="py-3 pr-4 text-on-surface-variant">
                      {service.departmentId ? departmentMap.get(service.departmentId)?.name ?? '—' : 'Chung'}
                    </td>
                    <td className="py-3 pr-4 font-mono text-mono-sm">
                      {service.durationMin == null ? '—' : `${service.durationMin} phút`}
                    </td>
                    <td className="py-3 pr-4 font-mono text-mono-sm">{formatPrice(service.price)}</td>
                    <td className="py-3 pr-4">{service.requiresDoctorSelection ? 'Bắt buộc' : 'Tự động'}</td>
                    <td className="py-3 pr-4">
                      <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${service.status === 'ACTIVE' ? 'bg-success-container text-on-success-container' : 'bg-surface-container text-on-surface-variant'}`}>
                        {service.status}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => setViewing(service)} className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-label text-label-sm cursor-pointer justify-center whitespace-nowrap">
                          <Eye size={14} aria-hidden="true" /> Xem
                        </button>
                        <button type="button" onClick={() => startEdit(service)} className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft font-label text-label-sm cursor-pointer justify-center whitespace-nowrap">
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
    </section>
  );
}
