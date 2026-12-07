import { api } from '@/libs/api';
import type { DoctorSchedule } from '@/response/DoctorScheduleResponse';

/** `date` là thời điểm ISO có múi giờ, ví dụ `2026-12-07T00:00:00+07:00`. */
export const getHospitalSchedules = (hospitalId: string, date: string, signal?: AbortSignal) =>
  api.get<DoctorSchedule[]>(`/hospitals/${encodeURIComponent(hospitalId)}/schedules`, { params: { date }, signal });

export const getDoctorServiceAvailability = (hospitalId: string, doctorId: string, serviceId: string, signal?: AbortSignal) =>
  api.get<boolean>(
    `/hospitals/${encodeURIComponent(hospitalId)}/doctors/${encodeURIComponent(doctorId)}/availability`,
    { params: { serviceId }, signal },
  );
