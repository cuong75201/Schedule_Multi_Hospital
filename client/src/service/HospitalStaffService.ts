import { api } from '@/libs/api';
import type { HospitalStaff } from '@/response/HospitalStaffResponse';
import type { RegisterPayload } from '@/service/AuthService';

export type UpdateHospitalStaffPayload = {
  fullName: string;
};

export const getHospitalStaffByRole = (
  hospitalId: string,
  role: HospitalStaff['role'],
  signal?: AbortSignal,
) =>
  api.get<HospitalStaff[]>(
    `/hospitals/${encodeURIComponent(hospitalId)}/staff`,
    { params: { role }, signal },
  );

export const createHospitalStaffAccount = (
  hospitalId: string,
  payload: RegisterPayload,
  signal?: AbortSignal,
) =>
  api.post<HospitalStaff, RegisterPayload>(
    `/hospitals/${encodeURIComponent(hospitalId)}/staff/accounts`,
    payload,
    { signal },
  );

export const updateHospitalStaff = (
  hospitalId: string,
  staffId: string,
  payload: UpdateHospitalStaffPayload,
  signal?: AbortSignal,
) =>
  api.patch<HospitalStaff>(
    `/hospitals/${encodeURIComponent(hospitalId)}/staff/${encodeURIComponent(staffId)}`,
    payload,
    { signal },
  );

export const deactivateHospitalStaff = (
  hospitalId: string,
  staffId: string,
  signal?: AbortSignal,
) =>
  api.patch<void>(
    `/hospitals/${encodeURIComponent(hospitalId)}/staff/${encodeURIComponent(staffId)}/deactivate`,
    undefined,
    { signal },
  );

export const activateHospitalStaff = (
  hospitalId: string,
  staffId: string,
  signal?: AbortSignal,
) =>
  api.patch<void>(
    `/hospitals/${encodeURIComponent(hospitalId)}/staff/${encodeURIComponent(staffId)}/activate`,
    undefined,
    { signal },
  );
