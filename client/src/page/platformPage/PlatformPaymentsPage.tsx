import { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { Badge, currency, formatDateTime, useLoad } from '@/components/platform/common';
import type { PaymentRow } from '@/response/PlatformAdminResponse';
import { getPlatformHospitals, getPlatformPayments, getPlatformStats } from '@/service/PlatformAdminService';

const tone: Record<PaymentRow['status'], 'ok' | 'warn' | 'bad' | 'muted'> = {
  SUCCESS: 'ok',
  PENDING: 'warn',
  FAILED: 'bad',
  REFUNDED: 'muted',
};

const statusLabel: Record<PaymentRow['status'], string> = {
  SUCCESS: 'Đã thanh toán',
  PENDING: 'Chờ thanh toán',
  REFUNDED: 'Đã hoàn tiền',
  FAILED: 'Thất bại',
};

const statusOptions: { value: '' | PaymentRow['status']; label: string }[] = [
  { value: '', label: 'Tất cả' },
  { value: 'SUCCESS', label: 'Đã thanh toán' },
  { value: 'PENDING', label: 'Chờ thanh toán' },
  { value: 'REFUNDED', label: 'Đã hoàn tiền' },
  { value: 'FAILED', label: 'Thất bại' },
];

export default function PlatformPaymentsPage() {
  const [hospitalId, setHospitalId] = useState('');
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState<'' | PaymentRow['status']>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState<PaymentRow | null>(null);

  const stats = useLoad((s) => getPlatformStats(s), `pay-stats:${tick}`);
  const hospitals = useLoad((s) => getPlatformHospitals(s), 'hospitals');
  const { data, failed } = useLoad(
    (s) =>
      getPlatformPayments(
        {
          hospitalId: hospitalId || undefined,
          channel: channel || undefined,
          status: status || undefined,
          page,
          size: 20,
        },
        s,
      ),
    `p:${hospitalId}:${channel}:${status}:${page}:${tick}`,
  );

  const resetPage = (fn: () => void) => {
    fn();
    setPage(0);
  };

  const rows = data?.items ?? [];
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (p) =>
        p.id.toLowerCase().includes(q) ||
        (p.bookingCode ?? '').toLowerCase().includes(q) ||
        p.patientName.toLowerCase().includes(q) ||
        p.hospitalName.toLowerCase().includes(q) ||
        (p.method ?? '').toLowerCase().includes(q),
    );
  }, [rows, search]);

  const onlineRevenue = stats.data?.onlineRevenue ?? 0;
  const counterRevenue = stats.data?.counterRevenue ?? 0;
  const totalRevenue = onlineRevenue + counterRevenue;

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface">
            Thanh toán Bệnh nhân toàn Nền tảng
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Giám sát và đối soát mọi giao dịch phí khám của bệnh nhân qua cổng trực tuyến và tại quầy trên các bệnh viện đối tác.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setTick((t) => t + 1)}
          className="inline-flex items-center justify-center gap-2 px-3.5 h-9 rounded-[6px] bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container transition-colors duration-state-change self-start sm:self-auto shrink-0 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="w-4 h-4 text-on-surface-variant" />
          <span>Làm mới dữ liệu</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Tổng thu bệnh nhân</span>
            <span className="w-8 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-headline-sm text-primary tabular-nums">
              {stats.data ? currency.format(totalRevenue) : '—'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm shrink-0">
              Toàn hệ thống
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Giao dịch Online</span>
            <span className="w-8 h-8 rounded-[6px] bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-headline-sm text-on-surface tabular-nums">
              {stats.data ? currency.format(onlineRevenue) : '—'}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant shrink-0">Cổng thanh toán</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Thu tại quầy</span>
            <span className="w-8 h-8 rounded-[6px] bg-surface-container text-on-surface-variant flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-headline-sm text-on-surface tabular-nums">
              {stats.data ? currency.format(counterRevenue) : '—'}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant shrink-0">Trực tiếp</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Số giao dịch (theo lọc)</span>
            <span className="w-8 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {data ? data.totalElements.toLocaleString('vi-VN') : '—'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm shrink-0">
              {status ? statusLabel[status] : 'Mọi trạng thái'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Card: Filters + Table + Pagination */}
      <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant overflow-hidden flex flex-col">
        {/* Filter Bar */}
        <div className="p-gutter-md border-b border-surface-container flex flex-col gap-gutter-md">
          {/* Status Chips */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc trạng thái giao dịch">
            {statusOptions.map((opt) => {
              const active = status === opt.value;
              return (
                <button
                  key={opt.value || 'ALL'}
                  type="button"
                  onClick={() => resetPage(() => setStatus(opt.value))}
                  className={`inline-flex items-center justify-center px-3 h-8 rounded-[6px] font-label text-label-sm transition-colors duration-state-change cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Search + Hospital + Channel */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-sm">
            <label className="relative flex items-center flex-1 max-w-md">
              <span className="sr-only">Tìm mã lịch hẹn hoặc tên bệnh nhân</span>
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.currentTarget.value)}
                placeholder="Tìm mã lịch hẹn, bệnh nhân, bệnh viện..."
                className="w-full h-10 pl-9 pr-3 rounded-[6px] bg-surface-container-low border border-outline-variant font-body text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest"
              />
            </label>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <select
                aria-label="Lọc theo bệnh viện"
                value={hospitalId}
                onChange={(e) => resetPage(() => setHospitalId(e.currentTarget.value))}
                className="h-10 px-3 rounded-[6px] bg-surface-container-low border border-outline-variant font-body text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Tất cả bệnh viện</option>
                {(hospitals.data ?? []).map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc theo kênh thanh toán"
                value={channel}
                onChange={(e) => resetPage(() => setChannel(e.currentTarget.value))}
                className="h-10 px-3 rounded-[6px] bg-surface-container-low border border-outline-variant font-body text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Mọi kênh thanh toán</option>
                <option value="ONLINE">Online</option>
                <option value="COUNTER">Tại quầy</option>
              </select>
            </div>
          </div>
        </div>

        {failed && (
          <div role="alert" className="mx-gutter-md mt-gutter-md px-4 py-3 rounded-[8px] bg-error-container text-on-error-container font-body text-body-sm">
            Không tải được danh sách giao dịch thanh toán. Vui lòng thử lại.
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                <th scope="col" className="px-4 py-3 text-center">Thời gian</th>
                <th scope="col" className="px-4 py-3 text-center">Mã lịch hẹn</th>
                <th scope="col" className="px-4 py-3 text-center">Bệnh nhân</th>
                <th scope="col" className="px-4 py-3 text-center">Bệnh viện</th>
                <th scope="col" className="px-4 py-3 text-center">Kênh &amp; Phương thức</th>
                <th scope="col" className="px-4 py-3 text-center">Số tiền</th>
                <th scope="col" className="px-4 py-3 text-center">Trạng thái</th>
                <th scope="col" className="px-4 py-3 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container font-body text-body-md">
              {data === null && !failed ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-on-surface-variant font-body text-body-sm">
                    Đang tải danh sách giao dịch...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-on-surface-variant font-body text-body-sm">
                    Không tìm thấy giao dịch phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredRows.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-container-low/60 transition-colors duration-state-change">
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-variant whitespace-nowrap">
                      {formatDateTime(p.paidAt ?? p.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface whitespace-nowrap">
                      {p.bookingCode ? p.bookingCode.slice(0, 8) : '—'}
                    </td>
                    <td className="px-4 py-3 font-label text-label-md text-on-surface">
                      {p.patientName}
                    </td>
                    <td className="px-4 py-3 text-body-sm text-on-surface-variant">
                      {p.hospitalName}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface">
                        {p.channel === 'ONLINE' ? 'Online' : 'Tại quầy'}
                        {p.method ? ` · ${p.method}` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-mono-md text-on-surface tabular-nums whitespace-nowrap">
                      {currency.format(p.amount)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge text={statusLabel[p.status]} tone={tone[p.status]} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelected(p)}
                        className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-surface-container-low hover:bg-surface-container text-on-surface font-label text-label-sm transition-colors duration-state-change cursor-pointer justify-center whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5 text-on-surface-variant" />
                        <span>Chi tiết</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-gutter-md py-3 border-t border-surface-container bg-surface-container-low/40 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <span className="font-body text-body-sm text-on-surface-variant">
            {data
              ? `Trang ${data.page + 1}/${Math.max(1, data.totalPages)} · Tổng ${data.totalElements.toLocaleString('vi-VN')} giao dịch`
              : '—'}
          </span>

          {data && data.totalPages > 1 && (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                className="inline-flex items-center justify-center px-3 h-8 rounded-[6px] bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors whitespace-nowrap"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={page + 1 >= data.totalPages}
                onClick={() => setPage((prev) => prev + 1)}
                className="inline-flex items-center justify-center px-3 h-8 rounded-[6px] bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors whitespace-nowrap"
              >
                Sau
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Transaction Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-[1px] flex items-center justify-center p-gutter-md"
          onClick={() => setSelected(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-detail-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[8px] bg-surface-container-lowest border border-outline-variant shadow-xl overflow-hidden flex flex-col"
          >
            <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-2">
                {selected.status === 'SUCCESS' && <CheckCircle2 className="w-5 h-5 text-success" />}
                {selected.status === 'PENDING' && <Clock className="w-5 h-5 text-warning" />}
                {selected.status === 'REFUNDED' && <RotateCcw className="w-5 h-5 text-on-surface-variant" />}
                {selected.status === 'FAILED' && <XCircle className="w-5 h-5 text-error" />}
                <h2 id="payment-detail-title" className="font-headline text-title-md text-on-surface">
                  Chi tiết giao dịch bệnh nhân
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-[6px] bg-surface-container-low hover:bg-surface-container text-on-surface-variant flex items-center justify-center cursor-pointer whitespace-nowrap"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="rounded-[8px] bg-surface-container-low border border-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-sm text-on-surface-variant">Số tiền giao dịch</span>
                  <span className="font-mono text-headline-md text-primary tabular-nums">
                    {currency.format(selected.amount)}
                  </span>
                </div>
                <Badge text={statusLabel[selected.status]} tone={tone[selected.status]} />
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md font-body text-body-sm">
                <div className="flex flex-col gap-0.5">
                  <dt className="font-label text-label-sm text-on-surface-variant">Mã giao dịch</dt>
                  <dd className="font-mono text-mono-sm text-on-surface break-all">{selected.id}</dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="font-label text-label-sm text-on-surface-variant">Mã lịch hẹn</dt>
                  <dd className="font-mono text-mono-sm text-on-surface break-all">
                    {selected.bookingCode || '—'}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="font-label text-label-sm text-on-surface-variant">Bệnh nhân</dt>
                  <dd className="font-label text-label-md text-on-surface">{selected.patientName}</dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="font-label text-label-sm text-on-surface-variant">Bệnh viện</dt>
                  <dd className="text-on-surface">{selected.hospitalName}</dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="font-label text-label-sm text-on-surface-variant">Kênh thanh toán</dt>
                  <dd className="text-on-surface">
                    {selected.channel === 'ONLINE' ? 'Online' : 'Tại quầy'}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="font-label text-label-sm text-on-surface-variant">Phương thức</dt>
                  <dd className="font-mono text-mono-sm text-on-surface">{selected.method || '—'}</dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="font-label text-label-sm text-on-surface-variant">Thời điểm tạo</dt>
                  <dd className="font-mono text-mono-sm text-on-surface">
                    {formatDateTime(selected.createdAt)}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="font-label text-label-sm text-on-surface-variant">Thời điểm thanh toán</dt>
                  <dd className="font-mono text-mono-sm text-on-surface">
                    {formatDateTime(selected.paidAt)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="px-gutter-lg py-gutter-md border-t border-outline-variant bg-surface-container-low/40 flex justify-end">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer whitespace-nowrap"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
