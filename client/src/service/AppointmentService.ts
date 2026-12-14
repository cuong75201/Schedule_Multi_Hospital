import { api } from '@/libs/api';
import type {
  Appointment,
  AppointmentStatus,
  CheckIn,
  HospitalDispatchItem,
} from '@/response/AppointmentResponse';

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

export const getHospitalAppointments = (hospitalId: string, signal?: AbortSignal) =>
  api.get<HospitalDispatchItem[]>(`/hospitals/${encodeURIComponent(hospitalId)}/appointments`, { signal });

export const staffCheckInAppointment = (hospitalId: string, appointmentId: string, note?: string, signal?: AbortSignal) =>
  api.post<CheckIn, { note?: string }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}/check-in`,
    note ? { note } : undefined,
    { signal },
  );

export type LateArrivalAction = 'KEEP' | 'MOVE_TO_END' | 'CANCEL';

export const handleLateArrival = (
  hospitalId: string,
  appointmentId: string,
  action: LateArrivalAction,
  signal?: AbortSignal,
) =>
  api.post<void, { action: LateArrivalAction }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}/late-arrival`,
    { action },
    { signal },
  );

export const transitionAppointmentStatus = (
  hospitalId: string,
  appointmentId: string,
  toStatus: AppointmentStatus,
  note?: string,
  signal?: AbortSignal,
) =>
  api.patch<Appointment, { toStatus: AppointmentStatus; note?: string }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}/status`,
    { toStatus, note },
    { signal },
  );

export type QueueEntryResult = {
  id: string;
  appointmentId: string;
  hospitalId: string;
  queueDate: string;
  queuePosition: number | null;
  status: string;
};

export const callNextQueue = (hospitalId: string, queueDate: string, signal?: AbortSignal) =>
  api.post<QueueEntryResult, { queueDate: string }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/queue/call-next`,
    { queueDate },
    { signal },
  );

export const callQueueByPosition = (hospitalId: string, queueDate: string, position: number, signal?: AbortSignal) =>
  api.post<unknown, { queueDate: string; position: number }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/queue/call-by-position`,
    { queueDate, position },
    { signal },
  );

export const completeQueueEntry = (hospitalId: string, queueEntryId: string, signal?: AbortSignal) =>
  api.post<unknown, undefined>(
    `/hospitals/${encodeURIComponent(hospitalId)}/queue/${encodeURIComponent(queueEntryId)}/complete`,
    undefined,
    { signal },
  );

export const skipQueueEntry = (hospitalId: string, queueEntryId: string, signal?: AbortSignal) =>
  api.post<QueueEntryResult, undefined>(
    `/hospitals/${encodeURIComponent(hospitalId)}/queue/${encodeURIComponent(queueEntryId)}/skip`,
    undefined,
    { signal },
  );

export const restoreQueueEntry = (hospitalId: string, queueEntryId: string, signal?: AbortSignal) =>
  api.post<QueueEntryResult, undefined>(
    `/hospitals/${encodeURIComponent(hospitalId)}/queue/${encodeURIComponent(queueEntryId)}/restore`,
    undefined,
    { signal },
  );

export const cancelAppointmentByStaff = (
  hospitalId: string,
  appointmentId: string,
  reason: string,
  signal?: AbortSignal,
) =>
  api.post<Appointment, { reason: string }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}/cancel`,
    { reason },
    { signal },
  );

export type AppointmentStatusHistoryItem = {
  id: string;
  appointmentId: string;
  fromStatus: AppointmentStatus | null;
  toStatus: AppointmentStatus;
  changedBy: string;
  changedAt: string;
  note: string | null;
};

export const getHospitalAppointmentHistory = (
  hospitalId: string,
  appointmentId: string,
  signal?: AbortSignal,
) =>
  api.get<AppointmentStatusHistoryItem[]>(
    `/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}/history`,
    { signal },
  );

export const setAppointmentPriority = (
  hospitalId: string,
  appointmentId: string,
  priority: boolean,
  reason?: string,
  signal?: AbortSignal,
) =>
  api.patch<void, { priority: boolean; reason?: string }>(
    `/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}/priority`,
    { priority, reason },
    { signal },
  );
