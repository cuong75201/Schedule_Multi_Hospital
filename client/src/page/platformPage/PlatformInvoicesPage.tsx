import { useState } from 'react';
import { Badge, Notice, TableShell, currency, formatDateTime, inputClass, primaryButton, smallButton, useAction, useLoad } from '@/components/platform/common';
import type { InvoiceStatus } from '@/response/PlatformAdminResponse';
import { generateInvoice, getPlatformHospitals, getPlatformInvoices, markInvoiceOverdue, payInvoiceFromWallet } from '@/service/PlatformAdminService';

const tone: Record<InvoiceStatus, 'ok' | 'warn' | 'bad' | 'muted'> = { DRAFT: 'muted', ISSUED: 'warn', PAID: 'ok', OVERDUE: 'bad', VOID: 'muted' };
const text: Record<InvoiceStatus, string> = { DRAFT: 'Nháp', ISSUED: 'Chờ thu', PAID: 'Đã thu', OVERDUE: 'Quá hạn', VOID: 'Hủy' };

function previousMonth() {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function PlatformInvoicesPage() {
  const invoices = useLoad((s) => getPlatformInvoices(undefined, s), 'invoices');
  const hospitals = useLoad((s) => getPlatformHospitals(s), 'hospitals');
  const { run, loading, message } = useAction(invoices.reload);
  const [hospitalId, setHospitalId] = useState('');
  const [period, setPeriod] = useState(previousMonth());

  const create = () => {
    const [year, month] = period.split('-').map(Number);
    if (!hospitalId || !year || !month) return;
    void run(() => generateInvoice({ hospitalId, year, month }), 'Đã tạo hóa đơn.');
  };

  const rows = invoices.data ?? [];

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-md text-on-surface">Hóa đơn phí tháng</h1>
        <p className="font-body text-body-sm text-on-surface-variant">
          Tạo hóa đơn từ doanh thu thanh toán thành công trong tháng và bậc phí đang áp dụng. Phí được trừ từ ví bệnh viện;
          nếu ví không đủ, hóa đơn giữ trạng thái chờ thu (ghi nợ) và có thể thu lại khi ví đủ số dư.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-gutter-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md">
        <label className="flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Bệnh viện</span>
          <select className={inputClass} value={hospitalId} onChange={(e) => setHospitalId(e.currentTarget.value)}>
            <option value="">Chọn bệnh viện…</option>
            {(hospitals.data ?? []).map((h) => (
              <option key={h.id} value={h.id}>{h.name} ({h.code})</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">Tháng</span>
          <input className={inputClass} type="month" value={period} onChange={(e) => setPeriod(e.currentTarget.value)} />
        </label>
        <button type="button" disabled={loading || !hospitalId} onClick={create} className={primaryButton}>Tạo hóa đơn</button>
      </div>

      <Notice message={message} />

      <TableShell
        headers={[{ label: 'Kỳ' }, { label: 'Bệnh viện' }, { label: 'Doanh thu', right: true }, { label: 'Tỷ lệ', right: true }, { label: 'Phí', right: true }, { label: 'Trạng thái' }, { label: 'Hạn' }, { label: 'Thao tác', right: true }]}
        loading={invoices.data === null && !invoices.failed}
        empty={rows.length === 0}
        colSpan={8}
      >
        {rows.map((i) => (
          <tr key={i.id}>
            <td className="px-4 py-3 font-mono">{String(i.periodMonth).padStart(2, '0')}/{i.periodYear}</td>
            <td className="px-4 py-3">{i.hospitalName}</td>
            <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(i.totalRevenue)}</td>
            <td className="px-4 py-3 text-right font-mono">{i.feeRatePct}%</td>
            <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(i.feeAmount)}</td>
            <td className="px-4 py-3">
              <Badge text={text[i.status]} tone={tone[i.status]} />
              {i.debtAmount > 0 && <span className="ml-2 font-mono text-on-error-container">nợ {currency.format(i.debtAmount)}</span>}
            </td>
            <td className="px-4 py-3 font-mono">{formatDateTime(i.dueDate)}</td>
            <td className="px-4 py-3 text-right">
              <div className="inline-flex gap-1.5">
                {(i.status === 'ISSUED' || i.status === 'OVERDUE') && (
                  <button type="button" disabled={loading} onClick={() => void run(() => payInvoiceFromWallet(i.id), 'Đã trừ phí từ ví bệnh viện.')} className={smallButton}>Trừ từ ví</button>
                )}
                {i.status === 'ISSUED' && i.dueDate && new Date(i.dueDate.split('[')[0]) < new Date() && (
                  <button type="button" disabled={loading} onClick={() => void run(() => markInvoiceOverdue(i.id), 'Đã đánh dấu quá hạn.')} className={smallButton}>Đánh dấu quá hạn</button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </TableShell>
    </section>
  );
}
