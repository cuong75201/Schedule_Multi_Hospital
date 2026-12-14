import type { HospitalDispatchItem } from '@/response/AppointmentResponse';

const formatPaymentMethod = (item: HospitalDispatchItem): string => {
  switch (item.paymentMethod) {
    case 'CASH_AT_COUNTER':
      return 'Tiền mặt tại quầy';
    case 'ONLINE_GATEWAY':
      if (item.paymentProvider === 'VNPAY') return 'VNPay (Online)';
      if (item.paymentProvider === 'MOCK') return 'Cổng giả lập (Online)';
      return 'Thanh toán online';
    case 'BANK_TRANSFER':
      return 'Chuyển khoản';
    default:
      return '—';
  }
};

const getPaymentStatusBadge = (item: HospitalDispatchItem): { label: string; className: string } => {
  switch (item.paymentStatus) {
    case 'SUCCESS':
      return { label: 'Đã thanh toán', className: 'bg-success-container text-on-success-container' };
    case 'PENDING':
      return { label: 'Chờ thanh toán', className: 'bg-amber-500/15 text-amber-800' };
    case 'FAILED':
      return { label: 'Thanh toán lỗi', className: 'bg-error-container text-on-error-container' };
    case 'REFUNDED':
      return { label: 'Đã hoàn tiền', className: 'bg-surface-container text-on-surface-variant' };
    default:
      return item.price && item.price > 0
        ? { label: 'Chưa thanh toán', className: 'bg-surface-container text-on-surface-variant' }
        : { label: 'Miễn phí', className: 'bg-surface-container text-on-surface-variant' };
  }
};

export function DispatchPaymentCell({ item }: { item: HospitalDispatchItem }) {
  const badge = getPaymentStatusBadge(item);
  const methodLabel = formatPaymentMethod(item);

  return (
    <div className="flex flex-col items-start gap-1">
      <span className={`px-2 py-0.5 rounded font-label text-label-sm ${badge.className}`}>
        {badge.label}
      </span>
      <span className="text-on-surface-variant text-body-sm">{methodLabel}</span>
    </div>
  );
}
