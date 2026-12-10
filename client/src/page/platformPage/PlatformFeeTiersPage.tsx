import { useEffect, useState } from 'react';
import { Notice, currency, formatDateTime, inputClass, primaryButton, smallButton, useAction, useLoad } from '@/components/platform/common';
import { getFeeTiers, replaceFeeTiers } from '@/service/PlatformAdminService';

type Row = { max: string; rate: string };

export default function PlatformFeeTiersPage() {
  const { data, failed, reload } = useLoad((s) => getFeeTiers(s), 'tiers');
  const { run, loading, message, setMessage } = useAction(reload);
  const [rows, setRows] = useState<Row[]>([{ max: '', rate: '5' }]);

  useEffect(() => {
    if (data && data.length > 0) {
      setRows(data.map((t) => ({ max: t.maxRevenue === null ? '' : String(t.maxRevenue), rate: String(t.feeRatePct) })));
    }
  }, [data]);

  // Mốc dưới của mỗi bậc luôn bằng mốc trên của bậc trước (bậc đầu từ 0) nên không thể hở hay chồng.
  const mins = rows.map((_, i) => (i === 0 ? 0 : Number(rows[i - 1].max)));

  const update = (i: number, patch: Partial<Row>) => setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const save = async () => {
    const last = rows.length - 1;
    const invalid = rows.some((r, i) => r.rate === '' || (i < last && r.max === ''));
    if (invalid) {
      setMessage({ ok: false, text: 'Nhập đủ mốc doanh thu và tỷ lệ phí cho mọi bậc (bậc cuối để trống mốc trên).' });
      return;
    }
    await run(
      () =>
        replaceFeeTiers(
          rows.map((r, i) => ({
            minRevenue: mins[i],
            maxRevenue: i === last ? null : Number(r.max),
            feeRatePct: Number(r.rate),
          })),
        ),
      'Đã lưu bảng bậc phí mới. Bậc cũ được giữ lại trong lịch sử.',
    );
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-md text-on-surface">Cấu hình phí nền tảng</h1>
        <p className="font-body text-body-sm text-on-surface-variant">
          Phí tháng của mỗi bệnh viện = tổng doanh thu tháng (online + tại quầy) × tỷ lệ của bậc chứa doanh thu đó.
          Các bậc phải nối tiếp từ 0, bậc cuối không giới hạn trên.
        </p>
      </div>
      {failed && <p role="alert" className="text-on-error-container">Không tải được bảng bậc phí.</p>}
      <Notice message={message} />

      <div className="flex flex-col gap-gutter-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md">
        {rows.map((row, i) => (
          <div key={i} className="grid grid-cols-1 items-center gap-gutter-sm md:grid-cols-[1fr_1fr_1fr_auto]">
            <span className="font-mono text-mono-sm text-on-surface-variant">
              Từ {Number.isFinite(mins[i]) ? currency.format(mins[i]) : '…'}
            </span>
            {i === rows.length - 1 ? (
              <span className="font-body text-body-sm text-on-surface-variant">Trở lên (không giới hạn)</span>
            ) : (
              <input className={inputClass} type="number" min={0} aria-label={`Mốc trên bậc ${i + 1}`} placeholder="Đến (VND)" value={row.max} onChange={(e) => update(i, { max: e.currentTarget.value })} />
            )}
            <label className="flex items-center gap-2">
              <input className={`${inputClass} w-24`} type="number" min={0} max={100} step="0.01" aria-label={`Tỷ lệ phí bậc ${i + 1}`} value={row.rate} onChange={(e) => update(i, { rate: e.currentTarget.value })} />
              <span className="font-body text-body-sm">%</span>
            </label>
            <button type="button" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, idx) => idx !== i))} className={smallButton}>
              Xóa bậc
            </button>
          </div>
        ))}
        <div className="flex gap-gutter-sm">
          <button type="button" onClick={() => setRows([...rows.map((r, i) => (i === rows.length - 1 ? { ...r, max: r.max || String((mins[i] || 0) + 1000000) } : r)), { max: '', rate: '3' }])} className={smallButton}>
            Thêm bậc
          </button>
          <button type="button" disabled={loading} onClick={() => void save()} className={primaryButton}>
            Lưu bảng phí
          </button>
        </div>
      </div>

      {data && data.length > 0 && (
        <p className="font-body text-body-sm text-on-surface-variant">
          Đang áp dụng từ {formatDateTime(data[0].effectiveFrom)}.
        </p>
      )}
    </section>
  );
}
