import type { HospitalCode } from './demoHospitals';
import type { ServiceCode } from './demoServices';

interface DemoDoctor {
  id: string;
  name: string;
}

// Chỉ các cặp bệnh viện–dịch vụ có cấu hình ở đây mới cho chọn bác sĩ.
export const demoDoctorOptions: Partial<Record<HospitalCode, Partial<Record<ServiceCode, readonly DemoDoctor[]>>>> = {
  BV03: {
    KHAM_TIM: [
      { id: 'demo-tim-a', name: 'Bác sĩ tim mạch A' },
      { id: 'demo-tim-b', name: 'Bác sĩ tim mạch B' },
    ],
  },
};
