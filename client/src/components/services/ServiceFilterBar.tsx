import { Search } from 'lucide-react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import type { Hospital } from '@/response/HospitalResponse';

export interface DepartmentOption {
  code: string;
  name: string;
}

interface ServiceFilterBarProps {
  query: string;
  hospitalId: string;
  deptCode: string;
  hospitals: Hospital[];
  departments: DepartmentOption[];
  onQueryChange: (value: string) => void;
  onHospitalChange: (hospitalId: string) => void;
  onDeptChange: (deptCode: string) => void;
}

export function ServiceFilterBar({
  query,
  hospitalId,
  deptCode,
  hospitals,
  departments,
  onQueryChange,
  onHospitalChange,
  onDeptChange,
}: ServiceFilterBarProps) {
  return (
    <div className="flex flex-col gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md">
      <div className="grid grid-cols-1 items-center gap-gutter-md md:grid-cols-12">
        <label className="relative flex items-center md:col-span-5">
          <span className="sr-only">Tìm dịch vụ hoặc bệnh viện</span>
          <Search
            size={20}
            className="pointer-events-none absolute left-3 text-on-surface-variant"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            maxLength={120}
            onChange={(event) => onQueryChange(event.currentTarget.value)}
            placeholder="Tìm tên dịch vụ, mã dịch vụ hoặc bệnh viện…"
            className="min-h-11 w-full rounded-md border border-outline-variant bg-surface-container-lowest pr-gutter-md pl-10 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
          />
        </label>

        <div className="flex items-center gap-gutter-sm md:col-span-3">
          <span className="shrink-0 font-label text-label-md text-on-surface-variant">
            Bệnh viện:
          </span>
          <SelectDropdown
            value={hospitalId}
            onChange={onHospitalChange}
            ariaLabel="Lọc theo bệnh viện"
            className="min-h-11 px-gutter-sm"
            options={[
              { value: 'ALL', label: `Tất cả (${hospitals.length})` },
              ...hospitals.map((hospital) => ({
                value: hospital.id,
                label: `${hospital.name} (${hospital.code})`,
              })),
            ]}
          />
        </div>

        <div className="flex items-center gap-gutter-sm md:col-span-4">
          <span className="shrink-0 font-label text-label-md text-on-surface-variant">
            Chuyên khoa:
          </span>
          <SelectDropdown
            value={deptCode}
            onChange={onDeptChange}
            ariaLabel="Lọc theo chuyên khoa"
            className="min-h-11 px-gutter-sm"
            options={[
              { value: 'ALL', label: `Tất cả (${departments.length})` },
              ...departments.map((dept) => ({
                value: dept.code,
                label: `${dept.name} (${dept.code})`,
              })),
            ]}
          />
        </div>
      </div>
    </div>
  );
}
