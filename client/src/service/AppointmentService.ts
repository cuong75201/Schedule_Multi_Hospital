import { api } from '@/libs/api';
import type { Appointment, CheckIn } from '@/response/AppointmentResponse';

export const getMyAppointments = (signal?: AbortSignal) =>
  api.get<Appointment[]>('/appointments', { signal });

export const getMyAppointment = (appointmentId: string, signal?: AbortSignal) =>
  api.get<Appointment>(`/appointments/${encodeURIComponent(appointmentId)}`, { signal });

export const createBooking = (windowId: string, signal?: AbortSignal) =>
  api.post<Appointment, { windowId: string }>('/appointments', { windowId }, { signal });

export const selfCheckInAppointment = (appointmentId: string, note?: string, signal?: AbortSignal) =>
  api.post<CheckIn, { note?: string }>(
    `/appointments/${encodeURIComponent(appointmentId)}/check-in`,
    note ? { note } : undefined,
    { signal },
  );

export const cancelMyAppointment = (appointmentId: string, reason?: string, signal?: AbortSignal) =>
  api.post<Appointment, { reason?: string }>(
    `/appointments/${encodeURIComponent(appointmentId)}/cancel`,
    reason ? { reason } : undefined,
    { signal },
  );

export const rescheduleMyAppointment = (appointmentId: string, newWindowId: string, signal?: AbortSignal) =>
  api.post<Appointment, { newWindowId: string }>(
    `/appointments/${encodeURIComponent(appointmentId)}/reschedule`,
    { newWindowId },
    { signal },
  );
