import { api } from '@/libs/api';
import type {
  EffectiveCapacity,
  HospitalReceptionWindow,
  ReceptionWindow,
  ReceptionWindowDraft,
} from '@/response/ReceptionWindowResponse';

export type CreateReceptionWindowPayload = {
  serviceId: string;
  scheduleId?: string | null;
  windowDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  overbookingLimit?: number | null;
};

export type BatchCreateReceptionWindowsPayload = {
  scheduleId: string;
  serviceId: string;
  slotDurationMin: number;
  capacityPerSlot: number;
  overbookingLimitPerSlot?: number | null;
};

export type UpdateWindowCapacityPayload = {
  capacity: number;
  overbookingLimit: number;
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

export const getHospitalReceptionWindows = (
  hospitalId: string,
  date: string,
  serviceId?: string,
  signal?: AbortSignal,
) =>
  api.get<HospitalReceptionWindow[]>(
    `/hospitals/${encodeURIComponent(hospitalId)}/reception-windows`,
    { params: { date, serviceId: serviceId || undefined }, signal },
  );

export const getReceptionWindowDraft = (
  hospitalId: string,
  scheduleId: string,
  serviceId: string,
  signal?: AbortSignal,
) =>
  api.get<ReceptionWindowDraft>(
    `/hospitals/${encodeURIComponent(hospitalId)}/reception-windows/draft`,
    { params: { scheduleId, serviceId }, signal },
  );

export const createHospitalReceptionWindow = (
  hospitalId: string,
  payload: CreateReceptionWindowPayload,
  signal?: AbortSignal,
) =>
  api.post<HospitalReceptionWindow, CreateReceptionWindowPayload>(
    `/hospitals/${encodeURIComponent(hospitalId)}/reception-windows`,
    payload,
    { signal },
  );

export const batchCreateReceptionWindowsFromSchedule = (
  hospitalId: string,
  payload: BatchCreateReceptionWindowsPayload,
  signal?: AbortSignal,
) =>
  api.post<HospitalReceptionWindow[], BatchCreateReceptionWindowsPayload>(
    `/hospitals/${encodeURIComponent(hospitalId)}/reception-windows/batch`,
    payload,
    { signal },
  );

export const updateReceptionWindowCapacity = (
  hospitalId: string,
  windowId: string,
  payload: UpdateWindowCapacityPayload,
  signal?: AbortSignal,
) =>
  api.patch<HospitalReceptionWindow, UpdateWindowCapacityPayload>(
    `/hospitals/${encodeURIComponent(hospitalId)}/reception-windows/${encodeURIComponent(windowId)}/capacity`,
    payload,
    { signal },
  );

export const closeReceptionWindow = (
  hospitalId: string,
  windowId: string,
  reason: string,
  signal?: AbortSignal,
) =>
  api.patch<HospitalReceptionWindow, { reason: string }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/reception-windows/${encodeURIComponent(windowId)}/close`,
    { reason },
    { signal },
  );

export const reopenReceptionWindow = (
  hospitalId: string,
  windowId: string,
  signal?: AbortSignal,
) =>
  api.patch<HospitalReceptionWindow>(
    `/hospitals/${encodeURIComponent(hospitalId)}/reception-windows/${encodeURIComponent(windowId)}/reopen`,
    undefined,
    { signal },
  );
