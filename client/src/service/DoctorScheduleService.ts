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
