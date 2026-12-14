import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { Badge, Notice, currency, formatDateTime, useAction, useLoad } from '@/components/platform/common';
import type { Withdrawal, WithdrawalStatus } from '@/response/PlatformAdminResponse';
import {
  approveWithdrawal,
  getPlatformWithdrawals,
  markWithdrawalPaid,
  rejectWithdrawal,
} from '@/service/PlatformAdminService';

const tone: Record<WithdrawalStatus, 'ok' | 'warn' | 'bad' | 'muted'> = {
  PENDING: 'warn',
  APPROVED: 'ok',
  REJECTED: 'bad',
  PAID: 'muted',
};

const text: Record<WithdrawalStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  PAID: 'Đã chuyển khoản',
};

const statusOptions: { value: '' | WithdrawalStatus; label: string }[] = [
  { value: '', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'PAID', label: 'Đã chuyển khoản' },
  { value: 'REJECTED', label: 'Từ chối' },
];

export default function PlatformWithdrawalsPage() {
  const [status, setStatus] = useState<'' | WithdrawalStatus>('');
  const [search, setSearch] = useState('');
  const { data, failed, reload } = useLoad((s) => getPlatformWithdrawals(undefined, s), 'withdrawals-all');
  const { run, loading, message } = useAction(reload);
  const [rejectTarget, setRejectTarget] = useState<Withdrawal | null>(null);
  const [reason, setReason] = useState('');

  const allRows = data ?? [];

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((w) => {
      if (status && w.status !== status) return false;
      if (!q) return true;
      return (
        w.hospitalName.toLowerCase().includes(q) ||
        w.bankName.toLowerCase().includes(q) ||
        w.bankAccountNo.toLowerCase().includes(q) ||
        w.accountHolder.toLowerCase().includes(q) ||
        (w.requestedBy ?? '').toLowerCase().includes(q)
      );
    });
  }, [allRows, status, search]);

  const pendingRows = allRows.filter((w) => w.status === 'PENDING');
  const approvedRows = allRows.filter((w) => w.status === 'APPROVED');
  const paidRows = allRows.filter((w) => w.status === 'PAID');
  const rejectedRows = allRows.filter((w) => w.status === 'REJECTED');

  const pendingSum = pendingRows.reduce((s, w) => s + w.amount, 0);
  const approvedSum = approvedRows.reduce((s, w) => s + w.amount, 0);
  const paidSum = paidRows.reduce((s, w) => s + w.amount, 0);

  const confirmReject = async () => {
    if (!rejectTarget || !reason.trim()) return;
    if (
      await run(
        () => rejectWithdrawal(rejectTarget.id, reason.trim()),
        'Đã từ chối và hoàn tiền về ví bệnh viện.',
      )
    ) {
      setRejectTarget(null);
      setReason('');
    }
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface">Duyệt yêu cầu rút tiền</h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Số tiền được giữ khỏi ví ngay khi bệnh viện tạo yêu cầu. Từ chối sẽ hoàn lại ví; sau khi duyệt, chuyển khoản rồi đánh dấu &ldquo;Đã chuyển khoản&rdquo;.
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
            <span className="font-label text-label-sm text-on-surface-variant">Chờ duyệt</span>
            <span className="w-8 h-8 rounded-[6px] bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-headline-sm text-warning tabular-nums">
              {data ? currency.format(pendingSum) : '—'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm shrink-0">
              {pendingRows.length} yêu cầu
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Đã duyệt (chờ chuyển)</span>
            <span className="w-8 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-headline-sm text-primary tabular-nums">
              {data ? currency.format(approvedSum) : '—'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-primary-soft text-on-primary-soft font-label text-label-sm shrink-0">
              {approvedRows.length} yêu cầu
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Đã chuyển khoản</span>
            <span className="w-8 h-8 rounded-[6px] bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-headline-sm text-success tabular-nums">
              {data ? currency.format(paidSum) : '—'}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant shrink-0">
              {paidRows.length} lệnh
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Đã từ chối</span>
            <span className="w-8 h-8 rounded-[6px] bg-error-container text-on-error-container flex items-center justify-center shrink-0">
              <XCircle className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {data ? rejectedRows.length : '—'}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant shrink-0">Hoàn về ví</span>
          </div>
        </div>
      </div>

      {failed && (
        <div role="alert" className="px-4 py-3 rounded-[8px] bg-error-container text-on-error-container font-body text-body-sm">
          Không tải được danh sách yêu cầu rút tiền.
        </div>
      )}
      <Notice message={message} />

      {/* Main Card: Filters + Table */}
      <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant overflow-hidden flex flex-col">
        <div className="p-gutter-md border-b border-surface-container flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc trạng thái rút tiền">
            {statusOptions.map((opt) => {
              const active = status === opt.value;
              return (
                <button
                  key={opt.value || 'ALL'}
                  type="button"
                  onClick={() => setStatus(opt.value)}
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
            <span className="sr-only">Tìm bệnh viện hoặc số tài khoản</span>
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              placeholder="Tìm bệnh viện, ngân hàng, STK..."
              className="w-full h-10 pl-9 pr-3 rounded-[6px] bg-surface-container-low border border-outline-variant font-body text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest"
            />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left font-body text-body-md">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                <th scope="col" className="px-4 py-3 text-center">Thời gian</th>
                <th scope="col" className="px-4 py-3 text-center">Bệnh viện</th>
                <th scope="col" className="px-4 py-3 text-center">Số tiền</th>
                <th scope="col" className="px-4 py-3 text-center">Tài khoản nhận</th>
                <th scope="col" className="px-4 py-3 text-center">Trạng thái</th>
                <th scope="col" className="px-4 py-3 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {data === null && !failed ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-on-surface-variant text-body-sm">
                    Đang tải danh sách yêu cầu rút tiền…
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-on-surface-variant text-body-sm">
                    Không có yêu cầu rút tiền phù hợp.
                  </td>
                </tr>
              ) : (
                filteredRows.map((w) => (
                  <tr key={w.id} className="hover:bg-surface-container-low/60 transition-colors">
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-variant whitespace-nowrap">
                      {formatDateTime(w.requestedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-label text-label-md text-on-surface">{w.hospitalName}</div>
                      <div className="text-body-sm text-on-surface-variant">bởi {w.requestedBy ?? '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-mono-md text-on-surface tabular-nums whitespace-nowrap">
                      {currency.format(w.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-body-sm text-on-surface">
                        {w.bankName} · <span className="font-mono">{w.bankAccountNo}</span>
                      </div>
                      <div className="text-body-sm text-on-surface-variant">{w.accountHolder}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge text={text[w.status]} tone={tone[w.status]} />
                      {w.rejectionReason && (
                        <div className="mt-1 text-body-sm text-error">Lý do: {w.rejectionReason}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {w.status === 'PENDING' && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void run(() => approveWithdrawal(w.id), 'Đã duyệt yêu cầu rút tiền.')}
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-primary text-on-primary hover:bg-primary-container font-label text-label-sm transition-colors disabled:opacity-50 cursor-pointer justify-center whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Duyệt</span>
                          </button>
                        )}
                        {w.status === 'APPROVED' && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void run(() => markWithdrawalPaid(w.id), 'Đã đánh dấu đã chuyển khoản.')}
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-success text-on-success hover:opacity-90 font-label text-label-sm transition-opacity disabled:opacity-50 cursor-pointer justify-center whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Đã chuyển khoản</span>
                          </button>
                        )}
                        {(w.status === 'PENDING' || w.status === 'APPROVED') && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => {
                              setRejectTarget(w);
                              setReason('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] border border-outline-variant bg-surface-container-lowest hover:bg-error-container text-error font-label text-label-sm transition-colors disabled:opacity-50 cursor-pointer justify-center whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Từ chối</span>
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

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-[1px] flex items-center justify-center p-gutter-md"
          onClick={() => setRejectTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-withdrawal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[8px] bg-surface-container-lowest border border-outline-variant shadow-xl overflow-hidden flex flex-col"
          >
            <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-md">
              <h2 id="reject-withdrawal-title" className="font-headline text-title-md text-on-surface">
                Từ chối yêu cầu rút tiền
              </h2>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-[6px] bg-surface-container-low hover:bg-surface-container flex items-center justify-center text-on-surface-variant cursor-pointer whitespace-nowrap"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="rounded-[8px] bg-surface-container-low border border-outline-variant p-gutter-md text-body-sm">
                <div className="font-label text-label-md text-on-surface">{rejectTarget.hospitalName}</div>
                <div className="mt-1 font-mono text-primary">{currency.format(rejectTarget.amount)}</div>
                <div className="mt-1 text-on-surface-variant">
                  {rejectTarget.bankName} · {rejectTarget.bankAccountNo}
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-on-surface">Lý do từ chối</span>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.currentTarget.value)}
                  placeholder="Nhập lý do từ chối (tiền sẽ tự động hoàn lại ví bệnh viện)..."
                  className="w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3 font-body text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </label>
            </div>

            <div className="px-gutter-lg py-gutter-md border-t border-outline-variant bg-surface-container-low/40 flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface hover:bg-surface-container cursor-pointer whitespace-nowrap"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={loading || !reason.trim()}
                onClick={() => void confirmReject()}
                className="inline-flex items-center justify-center px-3.5 h-9 rounded-[6px] bg-error text-on-error font-label text-label-md hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                Xác nhận từ chối
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
