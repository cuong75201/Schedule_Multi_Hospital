import { api } from '@/libs/api';
import type { OnlinePaymentIntent, Payment, VnpayResult } from '@/response/PaymentResponse';

/** provider bỏ trống: server chọn VNPay nếu đã cấu hình, ngược lại cổng giả lập. */
export const createOnlinePayment = (appointmentId: string, provider = 'VNPAY', signal?: AbortSignal) =>
  api.post<OnlinePaymentIntent>(`/appointments/${encodeURIComponent(appointmentId)}/payments/online`, undefined, {
    params: { provider },
    signal,
  });

/** VNPay trả về URL tuyệt đối (rời khỏi app); cổng giả lập trả về đường dẫn nội bộ. */
export const goToPayUrl = (payUrl: string, navigate: (to: string, options?: { replace?: boolean }) => unknown) => {
  if (/^https?:\/\//i.test(payUrl)) {
    window.location.assign(payUrl);
  } else {
    void navigate(payUrl, { replace: true });
  }
};

/** Chuyển nguyên các tham số vnp_* trên URL trả về lên server để xác thực chữ ký và ghi nhận kết quả. */
export const submitVnpayReturn = (params: Record<string, string>, signal?: AbortSignal) =>
  api.post<VnpayResult, Record<string, string>>('/payments/vnpay/return', params, { signal });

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
