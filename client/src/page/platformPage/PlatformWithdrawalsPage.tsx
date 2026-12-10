import { useState } from 'react';
import { Badge, Notice, TableShell, currency, formatDateTime, inputClass, smallButton, useAction, useLoad } from '@/components/platform/common';
import type { WithdrawalStatus } from '@/response/PlatformAdminResponse';
import { approveWithdrawal, getPlatformWithdrawals, markWithdrawalPaid, rejectWithdrawal } from '@/service/PlatformAdminService';

const tone: Record<WithdrawalStatus, 'ok' | 'warn' | 'bad' | 'muted'> = { PENDING: 'warn', APPROVED: 'ok', REJECTED: 'bad', PAID: 'muted' };
const text: Record<WithdrawalStatus, string> = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', PAID: 'Đã chuyển khoản' };

export default function PlatformWithdrawalsPage() {
  const [status, setStatus] = useState('');
  const { data, failed, reload } = useLoad((s) => getPlatformWithdrawals(status || undefined, s), `w:${status}`);
  const { run, loading, message } = useAction(reload);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const reject = async (id: string) => {
    if (!reason.trim()) return;
    if (await run(() => rejectWithdrawal(id, reason.trim()), 'Đã từ chối và hoàn tiền về ví bệnh viện.')) {
      setRejecting(null);
      setReason('');
    }
  };

  const rows = data ?? [];

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <h1 className="font-headline text-headline-md text-on-surface">Yêu cầu rút tiền</h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Số tiền được giữ khỏi ví ngay khi bệnh viện tạo yêu cầu. Từ chối sẽ hoàn lại ví; sau khi duyệt, chuyển khoản
            rồi đánh dấu "Đã chuyển khoản".
          </p>
        </div>
        <select aria-label="Lọc trạng thái" className={inputClass} value={status} onChange={(e) => setStatus(e.currentTarget.value)}>
          <option value="">Tất cả trạng thái</option>
          {(Object.keys(text) as WithdrawalStatus[]).map((s) => <option key={s} value={s}>{text[s]}</option>)}
        </select>
      </div>
      {failed && <p role="alert" className="text-on-error-container">Không tải được danh sách.</p>}
      <Notice message={message} />

      <TableShell
        headers={[{ label: 'Thời gian' }, { label: 'Bệnh viện' }, { label: 'Số tiền', right: true }, { label: 'Tài khoản nhận' }, { label: 'Trạng thái' }, { label: 'Thao tác', right: true }]}
        loading={data === null && !failed}
        empty={rows.length === 0}
        colSpan={6}
      >
        {rows.map((w) => (
          <tr key={w.id}>
            <td className="px-4 py-3 font-mono">{formatDateTime(w.requestedAt)}</td>
            <td className="px-4 py-3">{w.hospitalName}<div className="text-on-surface-variant">bởi {w.requestedBy ?? '—'}</div></td>
            <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(w.amount)}</td>
            <td className="px-4 py-3">{w.bankName} · <span className="font-mono">{w.bankAccountNo}</span><div className="text-on-surface-variant">{w.accountHolder}</div></td>
            <td className="px-4 py-3">
              <Badge text={text[w.status]} tone={tone[w.status]} />
              {w.rejectionReason && <div className="text-on-surface-variant">Lý do: {w.rejectionReason}</div>}
            </td>
            <td className="px-4 py-3 text-right">
              {rejecting === w.id ? (
                <div className="inline-flex flex-wrap justify-end gap-1.5">
                  <input className={inputClass} placeholder="Lý do từ chối" value={reason} onChange={(e) => setReason(e.currentTarget.value)} />
                  <button type="button" disabled={loading || !reason.trim()} onClick={() => void reject(w.id)} className={smallButton}>Xác nhận</button>
                  <button type="button" onClick={() => setRejecting(null)} className={smallButton}>Hủy</button>
                </div>
              ) : (
                <div className="inline-flex gap-1.5">
                  {w.status === 'PENDING' && <button type="button" disabled={loading} onClick={() => void run(() => approveWithdrawal(w.id), 'Đã duyệt yêu cầu rút tiền.')} className={smallButton}>Duyệt</button>}
                  {w.status === 'APPROVED' && <button type="button" disabled={loading} onClick={() => void run(() => markWithdrawalPaid(w.id), 'Đã đánh dấu đã chuyển khoản.')} className={smallButton}>Đã chuyển khoản</button>}
                  {(w.status === 'PENDING' || w.status === 'APPROVED') && <button type="button" disabled={loading} onClick={() => { setRejecting(w.id); setReason(''); }} className={smallButton}>Từ chối</button>}
                </div>
              )}
            </td>
          </tr>
        ))}
      </TableShell>
    </section>
  );
}
