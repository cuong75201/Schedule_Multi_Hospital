export type DoctorSchedule = {
  id: string;
  doctorId: string;
  hospitalId: string;
  departmentId: string | null;
  scheduleDate: string;
  shift: 'MORNING' | 'AFTERNOON' | 'EVENING';
  startTime: string;
  endTime: string;
  status: 'ACTIVE' | 'LEAVE';
};
