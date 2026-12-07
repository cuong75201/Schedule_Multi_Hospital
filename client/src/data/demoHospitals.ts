export const demoHospitals = [
  { code: 'BV01', name: 'Bệnh viện Đa khoa An Sinh', address: '128 Nguyễn Thị Minh Khai, Q.3, TP.HCM', hours: '12 chuyên khoa · 07:30 – 17:00', phone: '028 3822 1001' },
  { code: 'BV02', name: 'Bệnh viện Quốc tế Minh Đức', address: '450 Lê Văn Việt, TP. Thủ Đức, TP.HCM', hours: '8 chuyên khoa · 07:30 – 17:00', phone: '028 3896 2002' },
  { code: 'BV03', name: 'Bệnh viện Tim mạch Tâm An', address: '82 Sư Vạn Hạnh, Q.10, TP.HCM', hours: '6 chuyên khoa · 07:00 – 19:00', phone: '028 3865 3003' },
] as const;

export type HospitalCode = (typeof demoHospitals)[number]['code'];
