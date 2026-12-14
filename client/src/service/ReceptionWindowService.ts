import { api } from '@/libs/api';
import type { EffectiveCapacity, ReceptionWindow } from '@/response/ReceptionWindowResponse';

export type CreateReceptionWindowPayload = {
  serviceId: string;
  departmentId: string | null;
  doctorId: string | null;
  scheduleId: string | null;
  windowDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  overbookingLimit: number | null;
};

export const getReceptionWindows = (hospitalId: string, serviceId: string, date: string, signal?: AbortSignal) =>
  api.get<ReceptionWindow[]>(
    `/reception-windows/hospitals/${encodeURIComponent(hospitalId)}/services/${encodeURIComponent(serviceId)}/reception-windows`,
    { params: { date }, signal },
  );

export const getWindowAvailableCapacity = (windowId: string, signal?: AbortSignal) =>
  api.get<EffectiveCapacity>(
    `/reception-windows/${encodeURIComponent(windowId)}/available-capacity`,
    { signal },
  );

export const getHospitalReceptionWindows = (hospitalId: string, date: string, signal?: AbortSignal) =>
  api.get<ReceptionWindow[]>(
    `/hospitals/${encodeURIComponent(hospitalId)}/reception-windows`,
    { params: { date }, signal },
  );

export const createHospitalReceptionWindow = (
  hospitalId: string,
  payload: CreateReceptionWindowPayload,
  signal?: AbortSignal,
) =>
  api.post<ReceptionWindow, CreateReceptionWindowPayload>(
    `/hospitals/${encodeURIComponent(hospitalId)}/reception-windows`,
    payload,
    { signal },
  );

export const updateHospitalReceptionWindowStatus = (
  hospitalId: string,
  windowId: string,
  status: 'OPEN' | 'CLOSED',
  signal?: AbortSignal,
) =>
  api.patch<ReceptionWindow, { status: 'OPEN' | 'CLOSED' }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/reception-windows/${encodeURIComponent(windowId)}/status`,
    { status },
    { signal },
  );
