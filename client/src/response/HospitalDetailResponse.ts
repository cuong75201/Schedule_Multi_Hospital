export type Department = {
  id: string;
  hospitalId: string;
  code: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
};

export type HospitalPolicy = {
  id: string;
  hospitalId: string;
  serviceId: string | null;
  bookingAdvanceDays: number;
  allowOverbooking: boolean;
  overbookingLimitPct: number;
  preventDuplicateBooking: boolean;
  checkinEarlyMin: number;
  checkinLateMin: number;
  cancelCutoffMin: number;
  allowSelfCancelAfterCutoff: boolean;
  noShowAfterMin: number;
  priorityPolicyEnabled: boolean;
  createdAt: string;
};

export type UpsertHospitalPolicyPayload = {
  serviceId: string | null;
  bookingAdvanceDays: number;
  allowOverbooking: boolean;
  overbookingLimitPct: number;
  preventDuplicateBooking: boolean;
  checkinEarlyMin: number;
  checkinLateMin: number;
  cancelCutoffMin: number;
  allowSelfCancelAfterCutoff: boolean;
  noShowAfterMin: number;
};
