export type WindowStatus = 'OPEN' | 'CLOSED' | 'FULL';

export type ReceptionWindow = {
  id: string;
  hospitalId: string;
  departmentId: string | null;
  serviceId: string;
  doctorId: string | null;
  scheduleId: string | null;
  windowDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  overbookingLimit: number;
  status: WindowStatus;
  createdAt: string | null;
  updatedAt: string | null;
};

export type HospitalReceptionWindow = {
  id: string;
  hospitalId: string;
  departmentId: string | null;
  departmentName: string | null;
  serviceId: string;
  serviceCode: string;
  serviceName: string;
  doctorId: string | null;
  doctorName: string | null;
  scheduleId: string | null;
  windowDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  overbookingLimit: number;
  bookedCount: number;
  available: number;
  status: WindowStatus;
  createdAt: string | null;
  updatedAt: string | null;
};

export type ReceptionWindowDraft = {
  hospitalId: string;
  departmentId: string | null;
  serviceId: string;
  doctorId: string | null;
  scheduleId: string;
  windowDate: string;
  startTime: string;
  endTime: string;
  suggestedCapacity: number;
  suggestedOverbookingLimit: number;
};

export type EffectiveCapacity = {
  windowId: string;
  capacity: number;
  overbookingLimit: number;
  bookedCount: number;
  available: number;
};
