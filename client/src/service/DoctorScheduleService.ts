import { api } from "@/libs/api";
import type { Doctor, DoctorHospital, DoctorService } from "@/response/DoctorResponse";
import type { DoctorSchedule } from "@/response/DoctorScheduleResponse";

export type CreateDoctorPayload = {
  fullName: string;
  licenseNo?: string | null;
  phone?: string | null;
  email?: string | null;
};

export type CreateDoctorSchedulePayload = {
  departmentId?: string | null;
  scheduleDate: string;
  shift: DoctorSchedule["shift"];
  startTime: string;
  endTime: string;
};

export const createDoctor = (payload: CreateDoctorPayload, signal?: AbortSignal) =>
  api.post<Doctor, CreateDoctorPayload>("/doctors", payload, { signal });

export const getHospitalDoctors = (
  hospitalId: string,
  signal?: AbortSignal,
  includeInactive = false,
) =>
  api.get<Doctor[]>(`/hospitals/${encodeURIComponent(hospitalId)}/doctors`, {
    params: includeInactive ? { includeInactive: true } : undefined,
    signal,
  });

export const createHospitalDoctor = (
  hospitalId: string,
  payload: CreateDoctorPayload,
  signal?: AbortSignal,
) =>
  api.post<Doctor, CreateDoctorPayload>(
    `/hospitals/${encodeURIComponent(hospitalId)}/doctors`,
    payload,
    { signal },
  );

export const updateHospitalDoctor = (
  hospitalId: string,
  doctorId: string,
  payload: CreateDoctorPayload,
  signal?: AbortSignal,
) =>
  api.patch<Doctor>(
    `/hospitals/${encodeURIComponent(hospitalId)}/doctors/${encodeURIComponent(doctorId)}`,
    payload,
    { signal },
  );

export const deactivateHospitalDoctor = (
  hospitalId: string,
  doctorId: string,
  signal?: AbortSignal,
) =>
  api.patch<void>(
    `/hospitals/${encodeURIComponent(hospitalId)}/doctors/${encodeURIComponent(doctorId)}/deactivate`,
    undefined,
    { signal },
  );

export const activateHospitalDoctor = (
  hospitalId: string,
  doctorId: string,
  signal?: AbortSignal,
) =>
  api.patch<void>(
    `/hospitals/${encodeURIComponent(hospitalId)}/doctors/${encodeURIComponent(doctorId)}/activate`,
    undefined,
    { signal },
  );

export const attachDoctorToHospital = (
  hospitalId: string,
  doctorId: string,
  signal?: AbortSignal,
) =>
  api.post<DoctorHospital>(
    `/hospitals/${encodeURIComponent(hospitalId)}/doctors/${encodeURIComponent(doctorId)}`,
    undefined,
    { signal },
  );

export const assignDoctorServices = (
  hospitalId: string,
  doctorId: string,
  serviceIds: string[],
  signal?: AbortSignal,
) =>
  api.put<DoctorService[], { serviceIds: string[] }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/doctors/${encodeURIComponent(doctorId)}/services`,
    { serviceIds },
    { signal },
  );

export const createDoctorSchedule = (
  hospitalId: string,
  doctorId: string,
  payload: CreateDoctorSchedulePayload,
  signal?: AbortSignal,
) =>
  api.post<DoctorSchedule, CreateDoctorSchedulePayload>(
    `/hospitals/${encodeURIComponent(hospitalId)}/doctors/${encodeURIComponent(doctorId)}/schedules`,
    payload,
    { signal },
  );

export const updateDoctorSchedule = (
  hospitalId: string,
  scheduleId: string,
  payload: CreateDoctorSchedulePayload,
  signal?: AbortSignal,
) =>
  api.put<DoctorSchedule, CreateDoctorSchedulePayload>(
    `/hospitals/${encodeURIComponent(hospitalId)}/schedules/${encodeURIComponent(scheduleId)}`,
    payload,
    { signal },
  );

/** `date` là thời điểm ISO có múi giờ, ví dụ `2026-12-07T00:00:00+07:00`. */
export const getHospitalSchedules = (
  hospitalId: string,
  date: string,
  signal?: AbortSignal,
) =>
  api.get<DoctorSchedule[]>(
    `/hospitals/${encodeURIComponent(hospitalId)}/schedules`,
    { params: { date }, signal },
  );

export const setScheduleLeave = (
  hospitalId: string,
  scheduleId: string,
  reason: string,
  signal?: AbortSignal,
) =>
  api.patch<DoctorSchedule, { reason: string }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/schedules/${encodeURIComponent(scheduleId)}/leave`,
    { reason },
    { signal },
  );

export const getDoctorServiceAvailability = (
  hospitalId: string,
  doctorId: string,
  serviceId: string,
  signal?: AbortSignal,
) =>
  api.get<boolean>(
    `/hospitals/${encodeURIComponent(hospitalId)}/doctors/${encodeURIComponent(doctorId)}/availability`,
    { params: { serviceId }, signal },
  );
