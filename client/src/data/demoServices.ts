import { demoHospitals } from './demoHospitals';

export const demoServices = [
  { code: 'KHAM_NOI', dept: 'NOI', deptLabel: 'Khoa Nội', name: 'Khám nội tổng quát', durationMin: 30, priceFormatted: '200.000đ', description: 'Thăm khám lâm sàng tổng quát, đo huyết áp và tư vấn chỉ định xét nghiệm.', capacityText: 'Còn 4/10 chỗ', low: false },
  { code: 'KHAM_TIM', dept: 'TIM', deptLabel: 'Tim mạch', name: 'Khám Tim mạch', durationMin: 30, priceFormatted: '350.000đ', description: 'Đánh giá nhịp tim, huyết áp chuyên sâu và theo dõi bệnh lý mạch vành.', capacityText: 'Còn 2/8 chỗ', low: true },
  { code: 'KHAM_NHI', dept: 'NHI', deptLabel: 'Khoa Nhi', name: 'Khám Nhi tổng quát', durationMin: 20, priceFormatted: '250.000đ', description: 'Khám hô hấp, dinh dưỡng và theo dõi phát triển định kỳ cho trẻ em.', capacityText: 'Còn 6/12 chỗ', low: false },
  { code: 'TAI_KHAM_NT', dept: 'NOI', deptLabel: 'Khoa Nội', name: 'Tái khám Nội tiết', durationMin: 20, priceFormatted: '180.000đ', description: 'Đọc kết quả đường huyết, tuyến giáp và điều chỉnh đơn thuốc định kỳ.', capacityText: 'Còn 5/10 chỗ', low: false },
] as const;

export type ServiceCode = (typeof demoServices)[number]['code'];

export const hospitalsByService = {
  KHAM_NOI: demoHospitals[0],
  KHAM_TIM: demoHospitals[2],
  KHAM_NHI: demoHospitals[1],
  TAI_KHAM_NT: demoHospitals[0],
} satisfies Record<ServiceCode, (typeof demoHospitals)[number]>;
