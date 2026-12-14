import { useState, type SubmitEventHandler } from 'react';
import InvoiceDetailModal from '@/components/platform/InvoiceDetailModal';
import {
  Badge,
  Notice,
  TableShell,
  currency,
  formatDateTime,
  inputClass,
  primaryButton,
  smallButton,
  useAction,
  useLoad,
} from '@/components/platform/common';
import type { Invoice, InvoiceStatus, WithdrawalStatus } from '@/response/PlatformAdminResponse';
import {
  getHospitalInvoices,
  getHospitalWallet,
  getHospitalWalletTransactions,
  getHospitalWithdrawals,
  requestWithdrawal,
} from '@/service/HospitalFinanceService';

const txText: Record<string, string> = {
  CREDIT_PAYMENT: 'Thu thanh toán online',
  REFUND: 'Hoàn tiền bệnh nhân',
  WITHDRAWAL: 'Rút tiền',
  MONTHLY_FEE: 'Phí nền tảng',
  ADJUSTMENT: 'Điều chỉnh',
};
const wText: Record<WithdrawalStatus, string> = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', PAID: 'Đã chuyển khoản' };
const wTone: Record<WithdrawalStatus, 'ok' | 'warn' | 'bad' | 'muted'> = { PENDING: 'warn', APPROVED: 'ok', REJECTED: 'bad', PAID: 'muted' };
const iText: Record<InvoiceStatus, string> = { DRAFT: 'Nháp', ISSUED: 'Chờ thu', PAID: 'Đã thu', OVERDUE: 'Quá hạn', VOID: 'Hủy' };
const iTone: Record<InvoiceStatus, 'ok' | 'warn' | 'bad' | 'muted'> = { DRAFT: 'muted', ISSUED: 'warn', PAID: 'ok', OVERDUE: 'bad', VOID: 'muted' };

export default function HospitalFinancePanel({ hospitalId, role }: { hospitalId: string; role: 'ADMIN' | 'STAFF' }) {
  if (role !== 'ADMIN') {
    return (
      <section className="flex flex-col gap-gutter-sm">
        <h1 className="font-headline text-headline-md text-on-surface">Tài chính &amp; Ví</h1>
        <p role="status" className="font-body text-body-md text-on-surface-variant">
          Chỉ tài khoản Admin của bệnh viện mới xem được ví, rút tiền và hóa đơn phí.
        </p>
      </section>
    );
  }
  return <AdminFinance hospitalId={hospitalId} />;
}

function AdminFinance({ hospitalId }: { hospitalId: string }) {
  const [txType, setTxType] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const wallet = useLoad((s) => getHospitalWallet(hospitalId, s), `wallet:${hospitalId}`);
  const txs = useLoad((s) => getHospitalWalletTransactions(hospitalId, txType || undefined, s), `tx:${hospitalId}:${txType}`);
  const withdrawals = useLoad((s) => getHospitalWithdrawals(hospitalId, s), `wd:${hospitalId}`);
  const invoices = useLoad((s) => getHospitalInvoices(hospitalId, s), `inv:${hospitalId}`);
  const refreshAll = () => {
    wallet.reload();
    txs.reload();
    withdrawals.reload();
  };
  const { run, loading, message } = useAction(refreshAll);
  const [form, setForm] = useState({ amount: '', bankName: '', bankAccountNo: '', accountHolder: '' });

  const submit: SubmitEventHandler<HTMLFormElement> = async (e) => {
    e.preventDefault();
    const ok = await run(
      () => requestWithdrawal(hospitalId, { ...form, amount: Number(form.amount) }),
      'Đã gửi yêu cầu rút tiền. Số tiền được giữ khỏi ví cho đến khi được xử lý.',
    );
    if (ok) setForm({ amount: '', bankName: '', bankAccountNo: '', accountHolder: '' });
  };
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.currentTarget.value });

  const w = wallet.data;
  const locked = w?.status !== undefined && w.status !== 'ACTIVE';

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-md text-on-surface">Tài chính &amp; Ví bệnh viện</h1>
        <p className="font-body text-body-sm text-on-surface-variant">
          Số dư là tiền thanh toán online của bệnh nhân do nền tảng giữ hộ, sau khi trừ hoàn tiền, phí và rút tiền.
          Thu tiền mặt tại quầy không đi qua ví.
        </p>
      </div>
      <Notice message={message} />
      {wallet.failed && <p role="alert" className="text-on-error-container">Không tải được thông tin ví.</p>}

      <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-3">
        <div className="flex flex-col gap-1 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
          <span className="font-label text-label-sm text-on-surface-variant">Số dư ví</span>
          <span className="font-mono text-headline-md text-primary tabular-nums">{w ? currency.format(w.balance) : '—'}</span>
          {locked && <Badge text="Đang bị khóa rút tiền" tone="bad" />}
        </div>
        <form onSubmit={submit} className="grid grid-cols-1 gap-gutter-sm rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md md:col-span-2 md:grid-cols-2">
          <h2 className="font-headline text-title-md text-on-surface md:col-span-2">Tạo yêu cầu rút tiền</h2>
          <input className={inputClass} required type="number" min={1} step="1" placeholder="Số tiền (VND)" value={form.amount} onChange={set('amount')} />
          <input className={inputClass} required placeholder="Ngân hàng" value={form.bankName} onChange={set('bankName')} />
          <input className={inputClass} required placeholder="Số tài khoản" value={form.bankAccountNo} onChange={set('bankAccountNo')} />
          <input className={inputClass} required placeholder="Chủ tài khoản" value={form.accountHolder} onChange={set('accountHolder')} />
          <button type="submit" disabled={loading || locked} className={`${primaryButton} md:col-span-2`}>Gửi yêu cầu rút tiền</button>
        </form>
      </div>

      <div className="flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-title-md text-on-surface">Yêu cầu rút tiền</h2>
        <TableShell headers={[{ label: 'Thời gian' }, { label: 'Số tiền', right: true }, { label: 'Tài khoản nhận' }, { label: 'Trạng thái' }]} loading={withdrawals.data === null && !withdrawals.failed} empty={(withdrawals.data ?? []).length === 0} colSpan={4}>
          {(withdrawals.data ?? []).map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-3 font-mono">{formatDateTime(r.requestedAt)}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(r.amount)}</td>
              <td className="px-4 py-3">{r.bankName} · <span className="font-mono">{r.bankAccountNo}</span> · {r.accountHolder}</td>
              <td className="px-4 py-3"><Badge text={wText[r.status]} tone={wTone[r.status]} />{r.rejectionReason && <div className="text-on-surface-variant">Lý do: {r.rejectionReason}</div>}</td>
            </tr>
          ))}
        </TableShell>
      </div>

      <div className="flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-title-md text-on-surface">Lịch sử biến động ví</h2>
          <select aria-label="Lọc loại giao dịch" className={inputClass} value={txType} onChange={(e) => setTxType(e.currentTarget.value)}>
            <option value="">Tất cả loại</option>
            {Object.entries(txText).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <TableShell headers={[{ label: 'Thời gian' }, { label: 'Loại' }, { label: 'Số tiền', right: true }, { label: 'Số dư sau', right: true }, { label: 'Ghi chú' }]} loading={txs.data === null && !txs.failed} empty={(txs.data ?? []).length === 0} colSpan={5}>
          {(txs.data ?? []).map((t) => (
            <tr key={t.id}>
              <td className="px-4 py-3 font-mono">{formatDateTime(t.createdAt)}</td>
              <td className="px-4 py-3">{txText[t.type] ?? t.type}</td>
              <td className={`px-4 py-3 text-right font-mono tabular-nums ${t.amount < 0 ? 'text-error' : 'text-success'}`}>{currency.format(t.amount)}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(t.balanceAfter)}</td>
              <td className="px-4 py-3 text-on-surface-variant">{t.description ?? ''}</td>
            </tr>
          ))}
        </TableShell>
      </div>

      <div className="flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-title-md text-on-surface">Hóa đơn phí nền tảng</h2>
        <TableShell headers={[{ label: 'Kỳ' }, { label: 'Doanh thu', right: true }, { label: 'Tỷ lệ', right: true }, { label: 'Phí', right: true }, { label: 'Trạng thái' }, { label: 'Hạn' }, { label: 'Thao tác', right: true }]} loading={invoices.data === null && !invoices.failed} empty={(invoices.data ?? []).length === 0} colSpan={7}>
          {(invoices.data ?? []).map((i) => (
            <tr key={i.id}>
              <td className="px-4 py-3 font-mono">{String(i.periodMonth).padStart(2, '0')}/{i.periodYear}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(i.totalRevenue)}</td>
              <td className="px-4 py-3 text-right font-mono">{i.feeRatePct}%</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(i.feeAmount)}</td>
              <td className="px-4 py-3"><Badge text={iText[i.status]} tone={iTone[i.status]} />{i.debtAmount > 0 && <span className="ml-2 font-mono text-on-error-container">nợ {currency.format(i.debtAmount)}</span>}</td>
              <td className="px-4 py-3 font-mono">{formatDateTime(i.dueDate)}</td>
              <td className="px-4 py-3 text-right">
                <button type="button" onClick={() => setSelectedInvoice(i)} className={smallButton}>Chi tiết</button>
              </td>
            </tr>
          ))}
        </TableShell>
      </div>

      <InvoiceDetailModal invoice={selectedInvoice} onClose={() => setSelectedInvoice(null)} />
    </section>
  );
}
