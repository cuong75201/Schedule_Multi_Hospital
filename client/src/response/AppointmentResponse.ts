export type AppointmentStatus =
  | 'BOOKED'
  | 'CHECKED_IN'
  | 'WAITING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW'
  | 'RESCHEDULED';

export type Appointment = {
  id: string;
  bookingCode: string;
  hospitalId: string;
  patientId: string;
  serviceId: string;
  windowId: string;
  doctorId: string | null;
  windowDate: string;
  status: AppointmentStatus;
  supersededById: string | null;
  parentAppointmentId: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  bookedAt: string;
  checkedInAt: string | null;
};

export type CheckIn = {
  id: string;
  appointmentId: string;
  hospitalId: string;
  checkedInById: string | null;
  method: 'SELF' | 'STAFF' | 'KIOSK';
  checkedInAt: string;
  isLate: boolean;
  note: string | null;
};

export type QueueStatus = 'WAITING' | 'CALLED' | 'SKIPPED' | 'DONE';

export type HospitalDispatchItem = {
  appointmentId: string;
  bookingCode: string;
  status: AppointmentStatus;
  priorityFlag: boolean;
  patientName: string;
  patientPhone: string;
  serviceName: string;
  departmentName: string;
  doctorName: string | null;
  windowDate: string;
  startTime: string;
  endTime: string;
  queueEntryId: string | null;
  queuePosition: number | null;
  queueStatus: QueueStatus | null;
  paymentStatus: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED' | null;
  paymentMethod: 'ONLINE_GATEWAY' | 'CASH_AT_COUNTER' | 'BANK_TRANSFER' | null;
  paymentChannel: 'ONLINE' | 'COUNTER' | null;
  paymentProvider: string | null;
  price: number | null;
};
