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
  status: 'OPEN' | 'CLOSED' | 'FULL';
  createdAt: string;
  updatedAt: string;
};

export type EffectiveCapacity = {
  windowId: string;
  capacity: number;
  overbookingLimit: number;
  bookedCount: number;
  available: number;
};
