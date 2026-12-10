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
};

export type OnlinePaymentIntent = {
  payment: Payment;
  payUrl: string;
};
