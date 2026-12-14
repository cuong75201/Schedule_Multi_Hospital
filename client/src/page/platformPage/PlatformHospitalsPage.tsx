import { Building2, Plus, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState, type SubmitEventHandler } from 'react';
import { Link } from 'react-router';
import useCallApi from '@/hook/useCallApi';
import type { AdminAccount, HospitalSummary, Invoice, Withdrawal } from '@/response/PlatformAdminResponse';
import {
  createHospital,
  getAdminAccounts,
  getPlatformHospitals,
  getPlatformInvoices,
  getPlatformWithdrawals,
  setHospitalStatus,
} from '@/service/PlatformAdminService';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

const compactCurrency = (value: number) => {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace('.', ',')}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.', ',')}M`;
  return currency.format(value);
};

const statusText: Record<HospitalSummary['status'], string> = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  SUSPENDED: 'SUSPENDED',
};

const statusBadgeClass: Record<HospitalSummary['status'], string> = {
  ACTIVE: 'bg-success-container text-on-success-container',
  INACTIVE: 'bg-surface-container text-on-surface-variant',
  SUSPENDED: 'bg-error-container text-on-error-container',
};

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('vi-VN');
}

export default function PlatformHospitalsPage() {
  const { execute, loading } = useCallApi({ showErrorToast: false });
  const [hospitals, setHospitals] = useState<HospitalSummary[] | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [form, setForm] = useState({ code: '', name: '', address: '', phone: '' });

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      execute(() => getPlatformHospitals(controller.signal), controller.signal),
      execute(() => getPlatformWithdrawals('PENDING', controller.signal), controller.signal),
      execute(() => getPlatformInvoices(undefined, controller.signal), controller.signal),
      execute(() => getAdminAccounts(controller.signal), controller.signal),
    ]).then(([hospRes, wdRes, invRes, adminRes]) => {
      if (controller.signal.aborted) return;
      setHospitals(hospRes && !('failed' in hospRes) ? (hospRes.result ?? []) : []);
      if (wdRes && !('failed' in wdRes) && wdRes.result) setWithdrawals(wdRes.result);
      if (invRes && !('failed' in invRes) && invRes.result) setInvoices(invRes.result);
      if (adminRes && !('failed' in adminRes) && adminRes.result) setAdmins(adminRes.result);
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const toggle = async (h: HospitalSummary) => {
    const next = h.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const res = await execute(() => setHospitalStatus(h.id, next));
    if (!res || 'failed' in res) {
      setMessage({ ok: false, text: res?.message ?? 'Không cập nhật được trạng thái.' });
      return;
    }
    setMessage({ ok: true, text: `Đã chuyển ${h.name} sang "${statusText[next]}".` });
    setAttempt((n) => n + 1);
  };

  const submit: SubmitEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    const res = await execute(() =>
      createHospital({
        code: form.code.trim(),
        name: form.name.trim(),
        address: form.address.trim() || undefined,
        phone: form.phone.trim() || undefined,
      }),
    );
    if (!res || 'failed' in res) {
      setMessage({ ok: false, text: res?.message ?? 'Không tạo được bệnh viện.' });
      return;
    }
    setMessage({ ok: true, text: `Đã tạo bệnh viện ${form.name.trim()}.` });
    setForm({ code: '', name: '', address: '', phone: '' });
    setShowCreateModal(false);
    setAttempt((n) => n + 1);
  };

  const list = hospitals ?? [];
  const activeCount = useMemo(() => list.filter((h) => h.status === 'ACTIVE').length, [list]);
  const pendingWithdrawalsTotal = useMemo(
    () => withdrawals.reduce((sum, w) => sum + w.amount, 0),
    [withdrawals],
  );
  const unpaidInvoices = useMemo(
    () => invoices.filter((i) => i.status === 'ISSUED' || i.status === 'OVERDUE'),
    [invoices],
  );
  const unpaidTotal = useMemo(
    () => unpaidInvoices.reduce((sum, i) => sum + i.debtAmount, 0),
    [unpaidInvoices],
  );
  const unpaidHospitalCount = useMemo(
    () => new Set(unpaidInvoices.map((i) => i.hospitalId)).size,
    [unpaidInvoices],
  );

  const filteredHospitals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (h) => h.code.toLowerCase().includes(q) || h.name.toLowerCase().includes(q),
    );
  }, [list, searchQuery]);

  const input =
    'w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none';

  return (
    <section className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col justify-between gap-gutter-md sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface">
            Quản lý Mạng lưới Bệnh viện đối tác
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Khởi tạo bệnh viện mới, cập nhật trạng thái kết nối (ACTIVE / SUSPENDED) và theo dõi doanh thu toàn nền tảng.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setMessage(null);
            setShowCreateModal(true);
          }}
          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 self-start rounded-[6px] bg-primary px-3.5 h-9 font-label text-label-md text-on-primary transition-colors duration-state-change hover:bg-primary-container sm:self-auto whitespace-nowrap"
        >
          <Plus size={18} aria-hidden="true" />
          <span>Thêm bệnh viện</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 items-stretch gap-gutter-md sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col gap-1 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
          <span className="font-label text-label-sm text-on-surface-variant">Bệnh viện đối tác</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {list.length}
            </span>
            <span className="rounded-full bg-success-container px-2 py-0.5 font-label text-label-sm text-on-success-container">
              {activeCount} ACTIVE
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
          <span className="font-label text-label-sm text-on-surface-variant">Rút tiền chờ duyệt</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-headline-md text-primary tabular-nums">
              {compactCurrency(pendingWithdrawalsTotal)}
            </span>
            <span className="rounded-full bg-warning-container px-2 py-0.5 font-label text-label-sm text-on-warning-container">
              {withdrawals.length} yêu cầu
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
          <span className="font-label text-label-sm text-on-surface-variant">Hóa đơn tháng chưa thu</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-headline-md text-on-surface tabular-nums">
              {compactCurrency(unpaidTotal)}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {unpaidHospitalCount} bệnh viện
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
          <span className="font-label text-label-sm text-on-surface-variant">Quản trị nền tảng</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {admins.length}
            </span>
            <span className="rounded-full bg-primary-soft px-2 py-0.5 font-label text-label-sm text-on-primary-soft">
              SUPERADMIN
            </span>
          </div>
        </div>
      </div>

      {!showCreateModal && message && (
        <p
          role="status"
          className={`rounded-[6px] p-gutter-sm font-body text-body-sm ${
            message.ok
              ? 'bg-success-container text-on-success-container'
              : 'bg-error-container text-on-error-container'
          }`}
        >
          {message.text}
        </p>
      )}

      {/* Partner Hospitals Table */}
      <section className="flex flex-col overflow-hidden rounded-[8px] border border-outline-variant bg-surface-container-lowest">
        <div className="flex flex-col justify-between gap-gutter-md border-b border-surface-container p-gutter-md sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Building2 size={18} className="text-primary" aria-hidden="true" />
            <h2 className="font-headline text-title-md text-on-surface">
              Danh sách bệnh viện trên CarePath
            </h2>
          </div>

          <label className="relative flex items-center sm:w-64">
            <span className="sr-only">Tìm bệnh viện</span>
            <Search
              size={16}
              className="pointer-events-none absolute left-3 text-on-surface-variant"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.currentTarget.value)}
              placeholder="Tìm mã BV hoặc tên cơ sở..."
              className="w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest h-9 pr-3 pl-9 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
            />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left font-body text-body-sm">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                <th className="px-4 py-3 text-center">Mã</th>
                <th className="px-4 py-3 text-center">Bệnh viện</th>
                <th className="px-4 py-3 text-center">Ngày tạo</th>
                <th className="px-4 py-3 text-center">Số dư ví</th>
                <th className="px-4 py-3 text-center">Trạng thái</th>
                <th className="px-4 py-3 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {hospitals === null ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-on-surface-variant">
                    Đang tải…
                  </td>
                </tr>
              ) : filteredHospitals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-on-surface-variant">
                    Không tìm thấy bệnh viện phù hợp.
                  </td>
                </tr>
              ) : (
                filteredHospitals.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-3 font-mono text-primary">{h.code}</td>
                    <td className="px-4 py-3 font-label text-label-md text-on-surface">{h.name}</td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-variant">
                      {formatDate(h.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-on-surface tabular-nums">
                      {currency.format(h.walletBalance)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-label text-label-sm ${statusBadgeClass[h.status]}`}
                      >
                        {statusText[h.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/platform-admin/hospitals/${h.id}/staff`}
                          className="rounded-[6px] border border-outline-variant bg-surface-container-low px-2.5 py-1.5 font-label text-label-sm text-on-surface no-underline hover:bg-surface-container"
                        >
                          Nhân sự
                        </Link>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void toggle(h)}
                          className="inline-flex items-center justify-center cursor-pointer rounded-[6px] border border-outline-variant bg-surface-container-low px-2.5 h-8 font-label text-label-sm hover:bg-surface-container disabled:opacity-60 whitespace-nowrap"
                        >
                          {h.status === 'ACTIVE' ? 'Tạm khóa' : 'Mở lại'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-hospital-title"
        >
          <div className="flex w-full max-w-lg flex-col gap-gutter-md rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-lg shadow-xl">
            <div className="flex items-center justify-between gap-2 border-b border-surface-container pb-3">
              <h2 id="create-hospital-title" className="font-headline text-title-lg text-on-surface">
                Thêm bệnh viện mới
              </h2>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setShowCreateModal(false)}
                className="inline-flex items-center justify-center rounded-[6px] h-8 w-8 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={submit} className="flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Mã bệnh viện</span>
                <input
                  className={input}
                  required
                  placeholder="Ví dụ: BV01"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.currentTarget.value })}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Tên bệnh viện</span>
                <input
                  className={input}
                  required
                  placeholder="Nhập tên bệnh viện"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.currentTarget.value })}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Địa chỉ</span>
                <input
                  className={input}
                  placeholder="Nhập địa chỉ (tùy chọn)"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.currentTarget.value })}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Số điện thoại</span>
                <input
                  className={input}
                  placeholder="Nhập số điện thoại (tùy chọn)"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.currentTarget.value })}
                />
              </label>

              {message && !message.ok && (
                <p role="alert" className="rounded-[6px] bg-error-container p-gutter-sm font-body text-body-sm text-on-error-container">
                  {message.text}
                </p>
              )}

              <div className="mt-2 flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="inline-flex items-center justify-center rounded-[6px] border border-outline-variant bg-surface-container-low px-3.5 h-9 font-label text-label-md text-on-surface hover:bg-surface-container whitespace-nowrap"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center rounded-[6px] bg-primary px-3.5 h-9 font-label text-label-md text-on-primary hover:bg-primary-container disabled:opacity-60 whitespace-nowrap"
                >
                  {loading ? 'Đang tạo…' : 'Thêm bệnh viện'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
