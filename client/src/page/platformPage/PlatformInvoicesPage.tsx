import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FilePlus2,
  FileText,
  RefreshCw,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import InvoiceDetailModal from '@/components/platform/InvoiceDetailModal';
import { Badge, Notice, currency, formatDateTime, useAction, useLoad } from '@/components/platform/common';
import type { Invoice, InvoiceStatus } from '@/response/PlatformAdminResponse';
import {
  generateInvoice,
  getPlatformHospitals,
  getPlatformInvoices,
  markInvoiceOverdue,
  payInvoiceFromWallet,
} from '@/service/PlatformAdminService';

const tone: Record<InvoiceStatus, 'ok' | 'warn' | 'bad' | 'muted'> = {
  DRAFT: 'muted',
  ISSUED: 'warn',
  PAID: 'ok',
  OVERDUE: 'bad',
  VOID: 'muted',
};

const text: Record<InvoiceStatus, string> = {
  DRAFT: 'Nháp',
  ISSUED: 'Chờ thu',
  PAID: 'Đã thu',
  OVERDUE: 'Quá hạn',
  VOID: 'Hủy',
};

const statusOptions: { value: '' | InvoiceStatus; label: string }[] = [
  { value: '', label: 'Tất cả' },
  { value: 'ISSUED', label: 'Chờ thu' },
  { value: 'PAID', label: 'Đã thu' },
  { value: 'OVERDUE', label: 'Quá hạn' },
  { value: 'DRAFT', label: 'Nháp' },
  { value: 'VOID', label: 'Đã hủy' },
];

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
  const [statusFilter, setStatusFilter] = useState<'' | InvoiceStatus>('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  const create = async () => {
    const [year, month] = period.split('-').map(Number);
    if (!hospitalId || !year || !month) return;
    if (await run(() => generateInvoice({ hospitalId, year, month }), 'Đã tạo hóa đơn.')) {
      setCreateOpen(false);
    }
  };

  const rows = invoices.data ?? [];

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((i) => {
      if (statusFilter && i.status !== statusFilter) return false;
      if (!q) return true;
      const periodStr = `${String(i.periodMonth).padStart(2, '0')}/${i.periodYear}`;
      return i.hospitalName.toLowerCase().includes(q) || periodStr.includes(q);
    });
  }, [rows, statusFilter, search]);

  const paidTotal = rows
    .filter((i) => i.status === 'PAID')
    .reduce((s, i) => s + i.feeAmount, 0);
  const unpaidTotal = rows
    .filter((i) => i.status === 'ISSUED' || i.status === 'OVERDUE')
    .reduce((s, i) => s + (i.debtAmount > 0 ? i.debtAmount : i.feeAmount), 0);
  const overdueOrDebtCount = rows.filter(
    (i) => i.status === 'OVERDUE' || i.debtAmount > 0,
  ).length;

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface">Hóa đơn phí tháng</h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Tạo hóa đơn từ doanh thu thanh toán thành công trong tháng và bậc phí đang áp dụng. Phí được trừ từ ví bệnh viện; nếu ví không đủ, hóa đơn giữ trạng thái chờ thu (ghi nợ) và có thể thu lại khi ví đủ số dư.
          </p>
        </div>

        <div className="flex items-center gap-gutter-sm self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={invoices.reload}
            className="inline-flex items-center justify-center gap-2 px-3.5 h-9 rounded-[6px] bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4 text-on-surface-variant" />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md hover:bg-primary-container transition-colors cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Tạo hóa đơn</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Tổng số hóa đơn</span>
            <span className="w-8 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </span>
          </div>
          <span className="font-headline text-headline-md text-on-surface tabular-nums">
            {invoices.data ? rows.length : '—'}
          </span>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Phí đã thu</span>
            <span className="w-8 h-8 rounded-[6px] bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <span className="font-mono text-headline-sm text-success tabular-nums">
            {invoices.data ? currency.format(paidTotal) : '—'}
          </span>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Chờ thu / Đang nợ</span>
            <span className="w-8 h-8 rounded-[6px] bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <span className="font-mono text-headline-sm text-warning tabular-nums">
            {invoices.data ? currency.format(unpaidTotal) : '—'}
          </span>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Quá hạn / Ghi nợ</span>
            <span className="w-8 h-8 rounded-[6px] bg-error-container text-on-error-container flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <span className="font-headline text-headline-md text-error tabular-nums">
            {invoices.data ? overdueOrDebtCount : '—'}
          </span>
        </div>
      </div>

      <Notice message={message} />

      {/* Main Card: Filters + Table */}
      <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant overflow-hidden flex flex-col">
        <div className="p-gutter-md border-b border-surface-container flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc trạng thái hóa đơn">
            {statusOptions.map((opt) => {
              const active = statusFilter === opt.value;
              return (
                <button
                  key={opt.value || 'ALL'}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`inline-flex items-center justify-center px-3 h-8 rounded-[6px] font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap ${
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

          <label className="relative flex items-center md:w-72">
            <span className="sr-only">Tìm bệnh viện hoặc kỳ hóa đơn</span>
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              placeholder="Tìm tên bệnh viện hoặc kỳ (MM/YYYY)..."
              className="w-full h-10 pl-9 pr-3 rounded-[6px] bg-surface-container-low border border-outline-variant font-body text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest"
            />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left font-body text-body-md">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                <th scope="col" className="px-4 py-3 text-center">Kỳ</th>
                <th scope="col" className="px-4 py-3 text-center">Bệnh viện</th>
                <th scope="col" className="px-4 py-3 text-center">Doanh thu</th>
                <th scope="col" className="px-4 py-3 text-center">Tỷ lệ</th>
                <th scope="col" className="px-4 py-3 text-center">Phí nền tảng</th>
                <th scope="col" className="px-4 py-3 text-center">Trạng thái</th>
                <th scope="col" className="px-4 py-3 text-center">Hạn thu</th>
                <th scope="col" className="px-4 py-3 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {invoices.data === null && !invoices.failed ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-on-surface-variant text-body-sm">
                    Đang tải danh sách hóa đơn…
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-on-surface-variant text-body-sm">
                    Không có hóa đơn phù hợp.
                  </td>
                </tr>
              ) : (
                filteredRows.map((i) => (
                  <tr key={i.id} className="hover:bg-surface-container-low/60 transition-colors">
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface whitespace-nowrap">
                      {String(i.periodMonth).padStart(2, '0')}/{i.periodYear}
                    </td>
                    <td className="px-4 py-3 font-label text-label-md text-on-surface">
                      {i.hospitalName}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums text-on-surface-variant whitespace-nowrap">
                      {currency.format(i.totalRevenue)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums text-on-surface">
                      {i.feeRatePct}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-mono-md tabular-nums text-primary whitespace-nowrap">
                      {currency.format(i.feeAmount)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge text={text[i.status]} tone={tone[i.status]} />
                      {i.debtAmount > 0 && (
                        <span className="ml-2 font-mono text-mono-sm text-error">
                          nợ {currency.format(i.debtAmount)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-variant whitespace-nowrap">
                      {formatDateTime(i.dueDate)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(i)}
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-surface-container-low hover:bg-surface-container text-on-surface font-label text-label-sm transition-colors cursor-pointer justify-center whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5 text-on-surface-variant" />
                          <span>Chi tiết</span>
                        </button>
                        {(i.status === 'ISSUED' || i.status === 'OVERDUE') && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                              void run(() => payInvoiceFromWallet(i.id), 'Đã trừ phí từ ví bệnh viện.')
                            }
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-primary text-on-primary hover:bg-primary-container font-label text-label-sm transition-colors disabled:opacity-50 cursor-pointer justify-center whitespace-nowrap"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            <span>Trừ từ ví</span>
                          </button>
                        )}
                        {i.status === 'ISSUED' && i.dueDate && new Date(i.dueDate.split('[')[0]) < new Date() && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                              void run(() => markInvoiceOverdue(i.id), 'Đã đánh dấu quá hạn.')
                            }
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] border border-outline-variant bg-surface-container-lowest hover:bg-error-container text-error font-label text-label-sm transition-colors disabled:opacity-50 cursor-pointer justify-center whitespace-nowrap"
                          >
                            <span>Quá hạn</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Invoice Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-[1px] flex items-center justify-center p-gutter-md"
          onClick={() => setCreateOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-invoice-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[8px] bg-surface-container-lowest border border-outline-variant shadow-xl overflow-hidden flex flex-col"
          >
            <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-md">
              <h2 id="create-invoice-title" className="font-headline text-title-md text-on-surface">
                Tạo hóa đơn phí tháng
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-[6px] bg-surface-container-low hover:bg-surface-container flex items-center justify-center text-on-surface-variant cursor-pointer whitespace-nowrap"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-gutter-lg flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-on-surface">Bệnh viện đối tác</span>
                <select
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.currentTarget.value)}
                  className="h-10 px-3 rounded-[6px] border border-outline-variant bg-surface-container-low font-body text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Chọn bệnh viện…</option>
                  {(hospitals.data ?? []).map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.code})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-on-surface">Kỳ hóa đơn (Tháng)</span>
                <input
                  type="month"
                  value={period}
                  onChange={(e) => setPeriod(e.currentTarget.value)}
                  className="h-10 px-3 rounded-[6px] border border-outline-variant bg-surface-container-low font-mono text-mono-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </label>
            </div>

            <div className="px-gutter-lg py-gutter-md border-t border-outline-variant bg-surface-container-low/40 flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface hover:bg-surface-container cursor-pointer whitespace-nowrap"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={loading || !hospitalId}
                onClick={() => void create()}
                className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] bg-primary text-on-primary font-label text-label-md hover:bg-primary-container disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                Tạo hóa đơn
              </button>
            </div>
          </div>
        </div>
      )}

      <InvoiceDetailModal invoice={selectedInvoice} onClose={() => setSelectedInvoice(null)} />
    </section>
  );
}
