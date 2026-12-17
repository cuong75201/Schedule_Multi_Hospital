export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';

export type Payment = {
  id: string;
  status: PaymentStatus;
  channel: 'ONLINE' | 'COUNTER';
  method: string;
  hospitalId: string;
  patientId: string;
  appointmentId: string | null;
  amount: number;
  gatewayTxnId: string | null;
  paidAt: string | null;
  provider: 'VNPAY' | 'SEPAY' | 'MOCK' | null;
};

export type OnlinePaymentIntent = {
  payment: Payment;
  payUrl: string | null;
  qrCodeUrl?: string | null;
};

export type VnpayResult = {
  rspCode: string;
  message: string;
  payment: Payment | null;
};
