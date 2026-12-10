import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Payment, PaymentStatus } from '@/response/PaymentResponse';
import useCallApi from '@/hook/useCallApi';
import { createOnlinePayment, getAppointmentPayment, goToPayUrl } from '@/service/PaymentService';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

const statusLabel: Record<PaymentStatus, { text: string; className: string }> = {
  PENDING: { text: 'Chờ thanh toán', className: 'bg-warning-container text-on-warning-container' },
  SUCCESS: { text: 'Đã thanh toán', className: 'bg-success-container text-on-success-container' },
  FAILED: { text: 'Thanh toán thất bại', className: 'bg-error-container text-on-error-container' },
  REFUNDED: { text: 'Đã hoàn tiền', className: 'bg-surface-container text-on-surface-variant' },
};

interface Props {
  appointmentId: string;
  /** Lịch còn hiệu lực (chưa hủy / vắng mặt / đổi lịch) mới cho thanh toán. */
  payable: boolean;
  hasPrice: boolean;
}

export function AppointmentPayment({ appointmentId, payable, hasPrice }: Props) {
  const navigate = useNavigate();
  const { execute, loading } = useCallApi({ showErrorToast: false });
  const [payment, setPayment] = useState<Payment | null | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void execute(() => getAppointmentPayment(appointmentId, controller.signal), controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setPayment(res && !('failed' in res) ? (res.result ?? null) : null);
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentId]);

  if (payment === undefined) return null;

  const badge = payment ? statusLabel[payment.status] : null;
  const canPay = payable && hasPrice && (!payment || payment.status === 'FAILED' || payment.status === 'REFUNDED');

  const pay = async () => {
    setError('');
    const res = await execute(() => createOnlinePayment(appointmentId));
    if (!res || 'failed' in res || !res.result) {
      setError(res?.message ?? 'Không thể khởi tạo thanh toán.');
      return;
    }
    goToPayUrl(res.result.payUrl, navigate);
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-gutter-sm">
        {badge && (
          <span className={`rounded-full px-2.5 py-0.5 font-label text-label-md ${badge.className}`}>
            {badge.text}
            {payment ? ` · ${payment.channel === 'COUNTER' ? 'Tại quầy' : 'Online'} · ${currency.format(payment.amount)}` : ''}
          </span>
        )}
        {payment?.status === 'PENDING' && payable && (
          <button
            type="button"
            // VNPay: tạo lại URL (cùng mã giao dịch) vì URL cũ có hạn; mock thì mở lại trang giả lập.
            onClick={() => (payment.provider === 'MOCK' ? void navigate(`/payment/mock-gateway?paymentId=${payment.id}`) : void pay())}
            className="font-label text-label-md text-primary hover:underline"
          >
            Tiếp tục thanh toán
          </button>
        )}
        {canPay && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void pay()}
            className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-1.5 font-label text-label-md text-primary hover:bg-surface-container disabled:opacity-60"
          >
            Thanh toán online
          </button>
        )}
      </div>
      {error && <p role="alert" className="font-body text-body-sm text-on-error-container">{error}</p>}
    </div>
  );
}
