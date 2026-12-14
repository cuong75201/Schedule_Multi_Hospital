import {
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  ReceiptText,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import useCallApi from '@/hook/useCallApi';
import type {
  HospitalSummary,
  Invoice,
  PaymentRow,
  PlatformStats,
  Withdrawal,
} from '@/response/PlatformAdminResponse';
import {
  getPlatformHospitals,
  getPlatformInvoices,
  getPlatformPayments,
  getPlatformStats,
  getPlatformWithdrawals,
} from '@/service/PlatformAdminService';

type PeriodKey = '7d' | '30d' | 'all';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

const compactCurrency = (value: number) => {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace('.', ',')}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.', ',')}M`;
  return currency.format(value);
};

const HOSPITAL_STATUS_BADGE: Record<HospitalSummary['status'], string> = {
  ACTIVE: 'bg-success-container text-on-success-container',
  INACTIVE: 'bg-surface-container text-on-surface-variant',
  SUSPENDED: 'bg-error-container text-on-error-container',
};

const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function PlatformOverviewPage() {
  const { execute } = useCallApi({ showErrorToast: false });
  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [hospitals, setHospitals] = useState<HospitalSummary[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);

    void Promise.all([
      execute(() => getPlatformStats(controller.signal), controller.signal),
      execute(() => getPlatformHospitals(controller.signal), controller.signal),
      execute(() => getPlatformWithdrawals('PENDING', controller.signal), controller.signal),
      execute(() => getPlatformInvoices(undefined, controller.signal), controller.signal),
      execute(() => getPlatformPayments({ page: 0, size: 100 }, controller.signal), controller.signal),
    ])
      .then(([statsRes, hospRes, wdRes, invRes, payRes]) => {
        if (controller.signal.aborted) return;
        if (statsRes && !('failed' in statsRes) && statsRes.result) {
          setStats(statsRes.result);
        } else {
          setFailed(true);
        }
        if (hospRes && !('failed' in hospRes) && hospRes.result) setHospitals(hospRes.result);
        if (wdRes && !('failed' in wdRes) && wdRes.result) setWithdrawals(wdRes.result);
        if (invRes && !('failed' in invRes) && invRes.result) setInvoices(invRes.result);
        if (payRes && !('failed' in payRes) && payRes.result) setPayments(payRes.result.items ?? []);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const periodPayments = useMemo(() => {
    if (period === 'all') return payments;
    const days = period === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return payments.filter((p) => {
      const ts = p.paidAt ?? p.createdAt;
      if (!ts) return false;
      const ms = new Date(ts).getTime();
      return !Number.isNaN(ms) && ms >= cutoff;
    });
  }, [payments, period]);

  const successPayments = useMemo(
    () => periodPayments.filter((p) => p.status === 'SUCCESS'),
    [periodPayments],
  );

  const onlineTotal = useMemo(
    () =>
      period === 'all' && stats
        ? stats.onlineRevenue
        : successPayments.filter((p) => p.channel === 'ONLINE').reduce((sum, p) => sum + p.amount, 0),
    [period, stats, successPayments],
  );

  const counterTotal = useMemo(
    () =>
      period === 'all' && stats
        ? stats.counterRevenue
        : successPayments.filter((p) => p.channel === 'COUNTER').reduce((sum, p) => sum + p.amount, 0),
    [period, stats, successPayments],
  );

  const totalGmv = onlineTotal + counterTotal;
  const onlinePct = totalGmv > 0 ? Math.round((onlineTotal / totalGmv) * 1000) / 10 : 0;

  const overdueInvoices = useMemo(
    () => invoices.filter((inv) => inv.status === 'OVERDUE'),
    [invoices],
  );

  const urgentCount = withdrawals.length + overdueInvoices.length;

  // 7-day stacked chart buckets
  const chartDays = useMemo(() => {
    const now = new Date();
    const buckets: { key: string; label: string; online: number; counter: number; total: number }[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      buckets.push({
        key,
        label: DAY_LABELS[d.getDay()],
        online: 0,
        counter: 0,
        total: 0,
      });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const p of payments) {
      if (p.status !== 'SUCCESS') continue;
      const ts = p.paidAt ?? p.createdAt;
      if (!ts) continue;
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const bucket = map.get(key);
      if (!bucket) continue;
      if (p.channel === 'ONLINE') bucket.online += 1;
      else bucket.counter += 1;
      bucket.total += 1;
    }
    return buckets;
  }, [payments]);

  const maxChartCount = Math.max(1, ...chartDays.map((b) => b.total));
  const peakDay = chartDays.reduce(
    (best, cur) => (cur.total > best.total ? cur : best),
    chartDays[0] ?? { key: '', label: '—', total: 0, online: 0, counter: 0 },
  );

  // Payment stats per hospital from loaded payments
  const hospitalPaymentStats = useMemo(() => {
    const map = new Map<string, { count: number; onlineRevenue: number }>();
    for (const p of successPayments) {
      const cur = map.get(p.hospitalId) ?? { count: 0, onlineRevenue: 0 };
      cur.count += 1;
      if (p.channel === 'ONLINE') cur.onlineRevenue += p.amount;
      map.set(p.hospitalId, cur);
    }
    return map;
  }, [successPayments]);

  const recentPayments = useMemo(() => payments.slice(0, 4), [payments]);

  return (
    <section className="flex min-w-0 flex-col gap-gutter-lg">
      {/* Page Header + Period Filter */}
      <div className="flex flex-col justify-between gap-gutter-md md:flex-row md:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface text-balance">
            Tổng quan Nền tảng CarePath
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant text-pretty">
            Theo dõi dòng tiền thanh toán VNPay &amp; Tại quầy, tình trạng bệnh viện đối tác và các yêu cầu cần phê duyệt.
          </p>
        </div>

        <div
          className="inline-flex shrink-0 items-center gap-1 self-start rounded-[6px] border border-outline-variant bg-surface-container-low p-1 md:self-auto"
          role="group"
          aria-label="Khoảng thời gian thống kê"
        >
          {(
            [
              ['7d', '7 ngày qua'],
              ['30d', '30 ngày qua'],
              ['all', 'Toàn bộ'],
            ] as const
          ).map(([key, label]) => {
            const active = period === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setPeriod(key)}
                className={`inline-flex items-center justify-center cursor-pointer rounded-sm px-3 h-8 font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                  active
                    ? 'bg-surface-container-lowest text-primary'
                    : 'bg-transparent text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {failed && (
        <p role="alert" className="rounded-[8px] bg-error-container px-4 py-3 font-body text-body-md text-on-error-container">
          Không tải được đầy đủ số liệu tổng quan từ máy chủ.
        </p>
      )}

      {loading && !stats ? (
        <p role="status" className="font-body text-body-md text-on-surface-variant">
          Đang tải số liệu nền tảng…
        </p>
      ) : (
        <>
          {/* 4 Executive KPI Cards */}
          <section aria-label="Chỉ số tổng quan nền tảng" className="grid grid-cols-1 items-stretch gap-gutter-md sm:grid-cols-2 xl:grid-cols-4">
            <div className="flex h-full flex-col justify-between gap-2 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Giao dịch thành công
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-primary-soft text-on-primary-soft">
                  <CreditCard size={18} aria-hidden="true" />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  {successPayments.length}
                </span>
                <span className="rounded-full bg-success-container px-2 py-0.5 font-label text-label-sm text-on-success-container tabular-nums">
                  {periodPayments.length} tổng lượt
                </span>
              </div>
            </div>

            <div className="flex h-full flex-col justify-between gap-2 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Giá trị giao dịch (GMV)
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-secondary-container text-on-secondary-container">
                  <Wallet size={18} aria-hidden="true" />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-headline-md text-primary tabular-nums">
                  {compactCurrency(totalGmv)}
                </span>
                <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  {onlinePct}% VNPay
                </span>
              </div>
            </div>

            <div className="flex h-full flex-col justify-between gap-2 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Bệnh viện hoạt động
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-success-container text-on-success-container">
                  <Building2 size={18} aria-hidden="true" />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  {stats ? `${stats.activeHospitals} / ${stats.totalHospitals}` : `${hospitals.length}`}
                </span>
                <span className="rounded-full bg-success-container px-2 py-0.5 font-label text-label-sm text-on-success-container tabular-nums">
                  {stats?.suspendedHospitals ?? 0} tạm khóa
                </span>
              </div>
            </div>

            <div className="flex h-full flex-col justify-between gap-2 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Tác vụ chờ phê duyệt
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-warning-container text-on-warning-container">
                  <ClipboardList size={18} aria-hidden="true" />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  {urgentCount}
                </span>
                <span className="rounded-full bg-warning-container px-2 py-0.5 font-label text-label-sm text-on-warning-container">
                  {withdrawals.length} rút tiền · {overdueInvoices.length} HĐ
                </span>
              </div>
            </div>
          </section>

          {/* Middle Analytical Row: 7-Day Trend Chart + Action Queue */}
          <div className="grid grid-cols-1 items-stretch gap-gutter-lg lg:grid-cols-12">
            {/* Left (7 cols): 7-Day Payment Volume Chart */}
            <section className="flex h-full flex-col justify-between gap-gutter-md rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md lg:col-span-7">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-headline text-title-md text-on-surface">
                    Lưu lượng thanh toán 7 ngày gần nhất
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Phân bổ số giao dịch thành công theo VNPay và Tại quầy
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-gutter-md font-label text-label-sm text-on-surface-variant">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
                    <span>VNPay</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-primary-soft" />
                    <span>Tại quầy</span>
                  </span>
                </div>
              </div>

              <div className="grid min-h-[210px] grid-cols-7 items-end gap-gutter-sm border-b border-surface-container pt-4 pb-2">
                {chartDays.map((day) => {
                  const onlinePctH = Math.round((day.online / maxChartCount) * 100);
                  const counterPctH = Math.round((day.counter / maxChartCount) * 100);
                  const isPeak = peakDay.total > 0 && day.key === peakDay.key;
                  return (
                    <div key={day.key} className="flex flex-col items-center gap-2">
                      <span
                        className={`font-mono text-mono-sm tabular-nums ${
                          isPeak ? 'text-primary' : 'text-on-surface-variant'
                        }`}
                      >
                        {day.total}
                      </span>
                      <div className="flex h-36 w-full max-w-[36px] flex-col justify-end overflow-hidden rounded-sm bg-surface-container-low">
                        {day.counter > 0 && (
                          <div
                            className="w-full bg-primary-soft"
                            style={{ height: `${Math.max(counterPctH, 6)}%` }}
                            title={`Tại quầy: ${day.counter}`}
                          />
                        )}
                        {day.online > 0 && (
                          <div
                            className="w-full bg-primary"
                            style={{ height: `${Math.max(onlinePctH, 6)}%` }}
                            title={`VNPay: ${day.online}`}
                          />
                        )}
                      </div>
                      <span
                        className={`font-label text-label-sm ${
                          isPeak ? 'text-primary' : 'text-on-surface-variant'
                        }`}
                      >
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm text-on-surface-variant">
                <span>
                  Cao điểm 7 ngày:{' '}
                  <strong className="font-label text-on-surface">
                    {peakDay.total > 0 ? `${peakDay.label} (${peakDay.total} giao dịch)` : 'Chưa có giao dịch'}
                  </strong>
                </span>
                <span>
                  Tổng ví đối soát:{' '}
                  <strong className="font-mono text-success tabular-nums">
                    {stats ? currency.format(stats.totalWalletBalance) : '—'}
                  </strong>
                </span>
              </div>
            </section>

            {/* Right (5 cols): Urgent Approval Queue */}
            <section className="flex h-full flex-col justify-between gap-gutter-md rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-title-md text-on-surface">Cần xử lý ngay</h2>
                <span className="rounded-full bg-tertiary-container px-2.5 py-0.5 font-label text-label-sm text-on-tertiary-container tabular-nums">
                  {urgentCount} mục ưu tiên
                </span>
              </div>

              {urgentCount === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
                  <CheckCircle2 size={28} className="text-success" aria-hidden="true" />
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Không có yêu cầu rút tiền chờ duyệt hoặc hóa đơn quá hạn.
                  </p>
                </div>
              ) : (
                <div className="flex flex-1 flex-col divide-y divide-surface-container">
                  {withdrawals.slice(0, 3).map((wd) => (
                    <div key={wd.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-mono-sm text-primary">{wd.hospitalCode}</span>
                          <span className="rounded-full bg-warning-container px-2 py-0.5 font-label text-label-sm text-on-warning-container">
                            Rút tiền
                          </span>
                        </div>
                        <span className="truncate font-label text-label-md text-on-surface">
                          {wd.hospitalName} · {currency.format(wd.amount)}
                        </span>
                      </div>
                      <Link
                        to="/platform-admin/withdrawals"
                        className="shrink-0 rounded-[6px] bg-primary px-3 py-1.5 font-label text-label-sm text-on-primary no-underline transition-colors duration-state-change hover:bg-primary-container"
                      >
                        Duyệt
                      </Link>
                    </div>
                  ))}

                  {overdueInvoices.slice(0, 2).map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between gap-3 py-3 last:pb-0">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-mono-sm text-error">
                            {inv.periodMonth}/{inv.periodYear}
                          </span>
                          <span className="rounded-full bg-error-container px-2 py-0.5 font-label text-label-sm text-on-error-container">
                            Quá hạn
                          </span>
                        </div>
                        <span className="truncate font-label text-label-md text-on-surface">
                          {inv.hospitalName} · {currency.format(inv.feeAmount)}
                        </span>
                      </div>
                      <Link
                        to="/platform-admin/invoices"
                        className="shrink-0 rounded-[6px] border border-outline-variant bg-surface-container-low px-3 py-1.5 font-label text-label-sm text-on-surface no-underline transition-colors duration-state-change hover:bg-surface-container"
                      >
                        Kiểm tra
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Bottom Row: Partner Hospitals + Recent Platform Payments */}
          <div className="grid grid-cols-1 items-stretch gap-gutter-lg lg:grid-cols-12">
            {/* Left (7 cols): Partner Hospitals Performance */}
            <section className="flex h-full flex-col overflow-hidden rounded-[8px] border border-outline-variant bg-surface-container-lowest lg:col-span-7">
              <div className="flex items-center justify-between gap-gutter-md border-b border-surface-container p-gutter-md">
                <h2 className="font-headline text-title-md text-on-surface">
                  Hiệu suất Bệnh viện đối tác
                </h2>
                <Link
                  to="/platform-admin/hospitals"
                  className="shrink-0 font-label text-label-sm text-primary no-underline hover:underline"
                >
                  Xem tất cả {hospitals.length} cơ sở
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                      <th className="px-4 py-2.5 text-center">Mã</th>
                      <th className="px-4 py-2.5 text-center">Bệnh viện</th>
                      <th className="px-4 py-2.5 text-center">Trạng thái</th>
                      <th className="px-4 py-2.5 text-center">GD kỳ</th>
                      <th className="px-4 py-2.5 text-center">Số dư ví</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container font-body text-body-sm">
                    {hospitals.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-on-surface-variant">
                          Chưa có bệnh viện nào.
                        </td>
                      </tr>
                    ) : (
                      hospitals.slice(0, 6).map((h) => {
                        const pStat = hospitalPaymentStats.get(h.id);
                        return (
                          <tr key={h.id}>
                            <td className="px-4 py-3 font-mono text-primary">{h.code}</td>
                            <td className="px-4 py-3 font-label text-label-md text-on-surface">{h.name}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`rounded-full px-2 py-0.5 font-label text-label-sm ${HOSPITAL_STATUS_BADGE[h.status]}`}
                              >
                                {h.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {pStat?.count ?? 0}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-on-surface tabular-nums">
                              {currency.format(h.walletBalance)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Right (5 cols): Recent Platform Payments */}
            <section className="flex h-full flex-col gap-gutter-md rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-title-md text-on-surface">
                  Giao dịch nền tảng gần đây
                </h2>
                <Link
                  to="/platform-admin/payments"
                  className="shrink-0 font-label text-label-sm text-primary no-underline hover:underline"
                >
                  Xem đầy đủ
                </Link>
              </div>

              {recentPayments.length === 0 ? (
                <p className="py-4 text-center font-body text-body-sm text-on-surface-variant">
                  Chưa có giao dịch thanh toán nào.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {recentPayments.map((p) => {
                    const isSuccess = p.status === 'SUCCESS';
                    return (
                      <li key={p.id} className="flex items-start gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                            isSuccess
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-primary-soft text-on-primary-soft'
                          }`}
                        >
                          {isSuccess ? (
                            <CheckCircle2 size={16} aria-hidden="true" />
                          ) : (
                            <ReceiptText size={16} aria-hidden="true" />
                          )}
                        </span>
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate font-label text-label-md text-on-surface">
                            {p.hospitalName} · {currency.format(p.amount)} ({p.channel})
                          </span>
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {formatDateTime(p.paidAt ?? p.createdAt)} · {p.status} · {p.patientName}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
