import { X } from 'lucide-react';
import { Badge, currency, formatDateTime, smallButton } from '@/components/platform/common';
import type { Invoice, InvoiceStatus } from '@/response/PlatformAdminResponse';

const statusTone: Record<InvoiceStatus, 'ok' | 'warn' | 'bad' | 'muted'> = {
  DRAFT: 'muted',
  ISSUED: 'warn',
  PAID: 'ok',
  OVERDUE: 'bad',
  VOID: 'muted',
};

const statusText: Record<InvoiceStatus, string> = {
  DRAFT: 'Nháp',
  ISSUED: 'Chờ thu',
  PAID: 'Đã thu',
  OVERDUE: 'Quá hạn',
  VOID: 'Hủy',
};

interface InvoiceDetailModalProps {
  invoice: Invoice | null;
  onClose: () => void;
}

export default function InvoiceDetailModal({ invoice, onClose }: InvoiceDetailModalProps) {
  if (!invoice) return null;

  const periodLabel = `${String(invoice.periodMonth).padStart(2, '0')}/${invoice.periodYear}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-detail-title"
    >
      <div className="flex w-full max-w-lg flex-col gap-gutter-md rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-lg shadow-xl">
        <div className="flex items-start justify-between gap-2 border-b border-surface-container pb-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <h2 id="invoice-detail-title" className="font-headline text-title-lg text-on-surface">
                Chi tiết hóa đơn kỳ {periodLabel}
              </h2>
              <Badge text={statusText[invoice.status]} tone={statusTone[invoice.status]} />
            </div>
            <span className="font-body text-body-sm text-on-surface-variant">
              {invoice.hospitalName} (<span className="font-mono">{invoice.hospitalCode}</span>)
            </span>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-[6px] h-8 w-8 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface whitespace-nowrap"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-gutter-sm font-body text-body-sm">
          <div className="rounded-[8px] border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant">Doanh thu trong kỳ</span>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Doanh thu Online (VNPay)</span>
              <span className="font-mono tabular-nums text-on-surface">{currency.format(invoice.onlineRevenue)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Doanh thu Tại quầy</span>
              <span className="font-mono tabular-nums text-on-surface">{currency.format(invoice.counterRevenue)}</span>
            </div>
            <div className="flex justify-between border-t border-surface-container pt-1.5 font-label text-label-md">
              <span className="text-on-surface">Tổng doanh thu tính phí</span>
              <span className="font-mono tabular-nums text-primary">{currency.format(invoice.totalRevenue)}</span>
            </div>
          </div>

          <div className="rounded-[8px] border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant">Bậc phí áp dụng</span>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Mã bậc phí (FeeTier)</span>
              <span className="font-mono text-primary">{invoice.feeTierCode ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Tỷ lệ phí</span>
              <span className="font-mono tabular-nums text-on-surface">{invoice.feeRatePct}%</span>
            </div>
            <div className="flex justify-between border-t border-surface-container pt-1.5 font-label text-label-md">
              <span className="text-on-surface">Số tiền phí</span>
              <span className="font-mono tabular-nums text-on-surface">{currency.format(invoice.feeAmount)}</span>
            </div>
            {invoice.debtAmount > 0 && (
              <div className="flex justify-between text-error">
                <span>Còn nợ</span>
                <span className="font-mono tabular-nums">{currency.format(invoice.debtAmount)}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 px-1 text-body-sm">
            <div className="flex flex-col">
              <span className="text-on-surface-variant">Ngày tạo</span>
              <span className="font-mono text-mono-sm text-on-surface">{formatDateTime(invoice.createdAt)}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-on-surface-variant">Hạn thanh toán</span>
              <span className="font-mono text-mono-sm text-on-surface">{formatDateTime(invoice.dueDate)}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-on-surface-variant">Ngày thanh toán</span>
              <span className="font-mono text-mono-sm text-on-surface">{formatDateTime(invoice.paidAt)}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-on-surface-variant">Hình thức</span>
              <span className="text-on-surface">{invoice.paidFromWallet ? 'Trừ từ ví bệnh viện' : '—'}</span>
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-surface-container pt-3">
          <button type="button" onClick={onClose} className={smallButton}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
