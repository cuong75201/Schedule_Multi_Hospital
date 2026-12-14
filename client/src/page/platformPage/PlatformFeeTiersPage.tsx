import { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Calendar,
  Layers,
  Percent,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import { Notice, currency, formatDateTime, useAction, useLoad } from '@/components/platform/common';
import { getFeeTiers, replaceFeeTiers } from '@/service/PlatformAdminService';

type Row = { max: string; rate: string };

export default function PlatformFeeTiersPage() {
  const { data, failed, reload } = useLoad((s) => getFeeTiers(s), 'tiers');
  const { run, loading, message, setMessage } = useAction(reload);
  const [rows, setRows] = useState<Row[]>([{ max: '', rate: '5' }]);
  const [sampleRevenue, setSampleRevenue] = useState('100000000');

  useEffect(() => {
    if (data && data.length > 0) {
      setRows(
        data.map((t) => ({
          max: t.maxRevenue === null ? '' : String(t.maxRevenue),
          rate: String(t.feeRatePct),
        })),
      );
    }
  }, [data]);

  // Mốc dưới của mỗi bậc luôn bằng mốc trên của bậc trước (bậc đầu từ 0) nên không thể hở hay chồng.
  const mins = rows.map((_, i) => (i === 0 ? 0 : Number(rows[i - 1].max)));

  const update = (i: number, patch: Partial<Row>) =>
    setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const save = async () => {
    const last = rows.length - 1;
    const invalid = rows.some((r, i) => r.rate === '' || (i < last && r.max === ''));
    if (invalid) {
      setMessage({
        ok: false,
        text: 'Nhập đủ mốc doanh thu và tỷ lệ phí cho mọi bậc (bậc cuối để trống mốc trên).',
      });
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

  const rates = rows.map((r) => Number(r.rate)).filter((n) => Number.isFinite(n));
  const minRate = rates.length > 0 ? Math.min(...rates) : 0;
  const maxRate = rates.length > 0 ? Math.max(...rates) : 0;

  const preview = useMemo(() => {
    const rev = Math.max(0, Number(sampleRevenue) || 0);
    let matchedIndex = rows.length - 1;
    for (let i = 0; i < rows.length; i++) {
      const min = mins[i] ?? 0;
      const max = i === rows.length - 1 ? Infinity : Number(rows[i].max || Infinity);
      if (rev >= min && rev <= max) {
        matchedIndex = i;
        break;
      }
    }
    const rate = Number(rows[matchedIndex]?.rate || 0);
    return {
      tierIndex: matchedIndex + 1,
      rate,
      fee: Math.round((rev * rate) / 100),
    };
  }, [rows, mins, sampleRevenue]);

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface">Cấu hình phí nền tảng</h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Phí tháng của mỗi bệnh viện = tổng doanh thu tháng (online + tại quầy) × tỷ lệ của bậc chứa doanh thu đó. Các bậc phải nối tiếp từ 0, bậc cuối không giới hạn trên.
          </p>
        </div>

        <button
          type="button"
          onClick={reload}
          className="inline-flex items-center justify-center gap-2 px-3.5 h-9 rounded-[6px] bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container transition-colors self-start sm:self-auto shrink-0 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="w-4 h-4 text-on-surface-variant" />
          <span>Làm mới</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Số bậc phí</span>
            <span className="w-8 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <span className="font-headline text-headline-md text-on-surface tabular-nums">{rows.length}</span>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Tỷ lệ thấp nhất</span>
            <span className="w-8 h-8 rounded-[6px] bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <span className="font-mono text-headline-md text-success tabular-nums">{minRate}%</span>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Tỷ lệ cao nhất</span>
            <span className="w-8 h-8 rounded-[6px] bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
              <Percent className="w-4 h-4" />
            </span>
          </div>
          <span className="font-mono text-headline-md text-primary tabular-nums">{maxRate}%</span>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Áp dụng từ</span>
            <span className="w-8 h-8 rounded-[6px] bg-surface-container text-on-surface-variant flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </span>
          </div>
          <span className="font-mono text-body-md text-on-surface">
            {data && data.length > 0 ? formatDateTime(data[0].effectiveFrom) : 'Chưa lưu'}
          </span>
        </div>
      </div>

      {failed && (
        <div role="alert" className="px-4 py-3 rounded-[8px] bg-error-container text-on-error-container font-body text-body-sm">
          Không tải được bảng bậc phí.
        </div>
      )}
      <Notice message={message} />

      {/* Tiers Editor Card */}
      <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant overflow-hidden flex flex-col">
        <div className="p-gutter-md border-b border-surface-container flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-title-md text-on-surface">Bảng bậc phí theo doanh thu tháng</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Mốc dưới tự động nối tiếp theo mốc trên của bậc liền trước.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setRows([
                ...rows.map((r, i) =>
                  i === rows.length - 1
                    ? { ...r, max: r.max || String((mins[i] || 0) + 1000000) }
                    : r,
                ),
                { max: '', rate: '3' },
              ])
            }
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-low hover:bg-surface-container font-label text-label-sm text-on-surface transition-colors cursor-pointer justify-center whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm bậc</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left font-body text-body-md">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                <th scope="col" className="px-4 py-3 w-24 text-center">Bậc</th>
                <th scope="col" className="px-4 py-3 text-center">Doanh thu từ</th>
                <th scope="col" className="px-4 py-3 text-center">Đến (VND)</th>
                <th scope="col" className="px-4 py-3 text-center">Tỷ lệ phí (%)</th>
                <th scope="col" className="px-4 py-3 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {rows.map((row, i) => (
                <tr key={i} className="hover:bg-surface-container-low/60">
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-primary-soft text-on-primary-soft font-label text-label-sm">
                      Bậc {i + 1}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-on-surface whitespace-nowrap">
                    {Number.isFinite(mins[i]) ? currency.format(mins[i]) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {i === rows.length - 1 ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] bg-surface-container-low font-body text-body-sm text-on-surface-variant">
                        Trở lên (không giới hạn)
                      </span>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        aria-label={`Mốc trên bậc ${i + 1}`}
                        placeholder="Nhập mốc trên (VND)"
                        value={row.max}
                        onChange={(e) => update(i, { max: e.currentTarget.value })}
                        className="h-10 w-48 px-3 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-mono text-mono-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        aria-label={`Tỷ lệ phí bậc ${i + 1}`}
                        value={row.rate}
                        onChange={(e) => update(i, { rate: e.currentTarget.value })}
                        className="h-10 w-24 px-3 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-mono text-mono-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      <span className="font-label text-label-md text-on-surface-variant">%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={rows.length === 1}
                      onClick={() => setRows(rows.filter((_, idx) => idx !== i))}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] border border-outline-variant bg-surface-container-lowest text-error hover:bg-error-container/50 font-label text-label-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors justify-center whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa bậc</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-gutter-md border-t border-surface-container bg-surface-container-low/40 flex flex-wrap items-center justify-between gap-gutter-md">
          <span className="font-body text-body-sm text-on-surface-variant">
            Lưu bảng mới sẽ thay thế các bậc hiện hành; các hóa đơn đã phát hành trước đó không bị thay đổi.
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => void save()}
            className="inline-flex items-center gap-2 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors disabled:opacity-50 cursor-pointer justify-center whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>Lưu bảng phí</span>
          </button>
        </div>
      </div>

      {/* Live Fee Calculator Card */}
      <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-[8px] bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5" />
          </span>
          <div>
            <h3 className="font-headline text-title-md text-on-surface">Ước tính nhanh phí tháng</h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Nhập thử tổng doanh thu tháng của một bệnh viện để kiểm tra bậc áp dụng.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-md">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Doanh thu giả định (VND)</span>
            <input
              type="number"
              min={0}
              step={1000000}
              value={sampleRevenue}
              onChange={(e) => setSampleRevenue(e.currentTarget.value)}
              className="h-10 w-48 px-3 rounded-[6px] border border-outline-variant bg-surface-container-low font-mono text-mono-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </label>
          <div className="rounded-[8px] bg-surface-container-low border border-outline-variant px-4 py-2 flex items-center gap-4">
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-on-surface-variant">Áp dụng</span>
              <span className="font-mono text-label-md text-on-surface">
                Bậc {preview.tierIndex} ({preview.rate}%)
              </span>
            </div>
            <div className="h-7 w-px bg-outline-variant" />
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-on-surface-variant">Phí phải thu</span>
              <span className="font-mono text-title-md text-primary tabular-nums">
                {currency.format(preview.fee)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
