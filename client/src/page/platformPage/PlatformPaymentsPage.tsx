import { useState } from 'react';
import { Badge, TableShell, currency, formatDateTime, inputClass, smallButton, useLoad } from '@/components/platform/common';
import type { PaymentRow } from '@/response/PlatformAdminResponse';
import { getPlatformHospitals, getPlatformPayments } from '@/service/PlatformAdminService';

const tone: Record<PaymentRow['status'], 'ok' | 'warn' | 'bad' | 'muted'> = { SUCCESS: 'ok', PENDING: 'warn', FAILED: 'bad', REFUNDED: 'muted' };
const text: Record<PaymentRow['status'], string> = { SUCCESS: 'Thành công', PENDING: 'Chờ thanh toán', FAILED: 'Thất bại', REFUNDED: 'Đã hoàn tiền' };

export default function PlatformPaymentsPage() {
  const [hospitalId, setHospitalId] = useState('');
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const hospitals = useLoad((s) => getPlatformHospitals(s), 'hospitals');
  const { data, failed } = useLoad(
    (s) => getPlatformPayments({ hospitalId: hospitalId || undefined, channel: channel || undefined, status: status || undefined, page, size: 20 }, s),
    `p:${hospitalId}:${channel}:${status}:${page}`,
  );
  const reset = (fn: () => void) => { fn(); setPage(0); };
  const rows = data?.items ?? [];

  return (
    <section className="flex flex-col gap-gutter-lg">
      <h1 className="font-headline text-headline-md text-on-surface">Thanh toán của bệnh nhân</h1>
      <div className="flex flex-wrap gap-gutter-sm">
        <select aria-label="Bệnh viện" className={inputClass} value={hospitalId} onChange={(e) => reset(() => setHospitalId(e.currentTarget.value))}>
          <option value="">Tất cả bệnh viện</option>
          {(hospitals.data ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
        <select aria-label="Kênh" className={inputClass} value={channel} onChange={(e) => reset(() => setChannel(e.currentTarget.value))}>
          <option value="">Mọi kênh</option>
          <option value="ONLINE">Online</option>
          <option value="COUNTER">Tại quầy</option>
        </select>
        <select aria-label="Trạng thái" className={inputClass} value={status} onChange={(e) => reset(() => setStatus(e.currentTarget.value))}>
          <option value="">Mọi trạng thái</option>
          {(Object.keys(text) as PaymentRow['status'][]).map((s) => <option key={s} value={s}>{text[s]}</option>)}
        </select>
      </div>
      {failed && <p role="alert" className="text-on-error-container">Không tải được danh sách.</p>}

      <TableShell
        headers={[{ label: 'Thời gian' }, { label: 'Mã lịch' }, { label: 'Bệnh nhân' }, { label: 'Bệnh viện' }, { label: 'Kênh' }, { label: 'Số tiền', right: true }, { label: 'Trạng thái' }]}
        loading={data === null && !failed}
        empty={rows.length === 0}
        colSpan={7}
      >
        {rows.map((p) => (
          <tr key={p.id}>
            <td className="px-4 py-3 font-mono">{formatDateTime(p.paidAt ?? p.createdAt)}</td>
            <td className="px-4 py-3 font-mono">{p.bookingCode ? p.bookingCode.slice(0, 8) : '—'}</td>
            <td className="px-4 py-3">{p.patientName}</td>
            <td className="px-4 py-3">{p.hospitalName}</td>
            <td className="px-4 py-3">{p.channel === 'ONLINE' ? 'Online' : 'Tại quầy'}</td>
            <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(p.amount)}</td>
            <td className="px-4 py-3"><Badge text={text[p.status]} tone={tone[p.status]} /></td>
          </tr>
        ))}
      </TableShell>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-end gap-gutter-sm font-body text-body-sm">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className={smallButton}>Trước</button>
          <span>Trang {data.page + 1}/{data.totalPages} · {data.totalElements} giao dịch</span>
          <button type="button" disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)} className={smallButton}>Sau</button>
        </div>
      )}
    </section>
  );
}
