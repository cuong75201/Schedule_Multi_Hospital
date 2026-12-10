import { api } from '@/libs/api';
import type { OnlinePaymentIntent, Payment } from '@/response/PaymentResponse';

export const createOnlinePayment = (appointmentId: string, signal?: AbortSignal) =>
  api.post<OnlinePaymentIntent>(`/appointments/${encodeURIComponent(appointmentId)}/payments/online`, undefined, {
    signal,
  });

export const getAppointmentPayment = (appointmentId: string, signal?: AbortSignal) =>
  api.get<Payment | null>(`/appointments/${encodeURIComponent(appointmentId)}/payment`, { signal });

export const confirmMockPayment = (paymentId: string, success: boolean, signal?: AbortSignal) =>
  api.post<Payment, { success: boolean }>(`/payments/${encodeURIComponent(paymentId)}/mock-confirm`, { success }, {
    signal,
  });

export const createCounterPayment = (hospitalId: string, appointmentId: string, signal?: AbortSignal) =>
  api.post<Payment>(
    `/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}/counter-payment`,
    undefined,
    { signal },
  );
