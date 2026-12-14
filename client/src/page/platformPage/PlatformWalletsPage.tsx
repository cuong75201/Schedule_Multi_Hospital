import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Eye,
  Lock,
  RefreshCw,
  Search,
  Unlock,
  Wallet,
  X,
} from 'lucide-react';
import useCallApi from '@/hook/useCallApi';
import { Badge, Notice, formatDateTime, type ActionMessage } from '@/components/platform/common';
import type { HospitalWallet, WalletTransaction } from '@/response/PlatformAdminResponse';
import { getPlatformWallets, getWalletTransactions, setWalletStatus } from '@/service/PlatformAdminService';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

const typeText: Record<string, string> = {
  CREDIT_PAYMENT: 'Thu thanh toán online',
  REFUND: 'Hoàn tiền',
  WITHDRAWAL: 'Rút tiền',
  MONTHLY_FEE: 'Phí tháng',
  ADJUSTMENT: 'Điều chỉnh',
};

const walletStatusLabel: Record<string, string> = {
  ACTIVE: 'Hoạt động',
  WITHDRAW_LOCKED: 'Khóa rút tiền',
  CLOSED: 'Đã đóng',
};

const walletStatusTone: Record<string, 'ok' | 'warn' | 'bad' | 'muted'> = {
  ACTIVE: 'ok',
  WITHDRAW_LOCKED: 'warn',
  CLOSED: 'bad',
};

export default function PlatformWalletsPage() {
  const { execute } = useCallApi({ showErrorToast: false });
  const [wallets, setWallets] = useState<HospitalWallet[] | null>(null);
  const [selected, setSelected] = useState<HospitalWallet | null>(null);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [txs, setTxs] = useState<WalletTransaction[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState<ActionMessage>(null);

  const toggleLock = async (w: HospitalWallet) => {
    const next = w.status === 'ACTIVE' ? 'WITHDRAW_LOCKED' : 'ACTIVE';
    const res = await execute(() => setWalletStatus(w.hospitalId, next));
    if (!res || 'failed' in res) {
      setMessage({ ok: false, text: res?.message ?? 'Không cập nhật được trạng thái ví.' });
      return;
    }
    setMessage({ ok: true, text: next === 'ACTIVE' ? 'Đã mở khóa rút tiền.' : 'Đã khóa rút tiền của ví.' });
    setAttempt((n) => n + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    void execute(() => getPlatformWallets(controller.signal), controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setWallets(res && !('failed' in res) ? (res.result ?? []) : []);
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    void execute(
      () => getWalletTransactions(selected.hospitalId, type || undefined, controller.signal),
      controller.signal,
    ).then((res) => {
      if (controller.signal.aborted) return;
      setTxs(res && !('failed' in res) ? (res.result ?? []) : []);
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, type]);

  const filteredWallets = useMemo(() => {
    if (!wallets) return [];
    const q = search.trim().toLowerCase();
    if (!q) return wallets;
    return wallets.filter(
      (w) => w.hospitalName.toLowerCase().includes(q) || w.hospitalCode.toLowerCase().includes(q),
    );
  }, [wallets, search]);

  const totalBalance = (wallets ?? []).reduce((sum, w) => sum + w.balance, 0);
  const activeCount = (wallets ?? []).filter((w) => w.status === 'ACTIVE').length;
  const lockedCount = (wallets ?? []).filter((w) => w.status !== 'ACTIVE').length;

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface">Ví bệnh viện &amp; Giao dịch</h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Số dư là tiền thanh toán online của bệnh nhân đã xác nhận (check-in / vắng mặt) nền tảng giữ hộ bệnh viện, sau khi trừ hoàn tiền, phí và rút tiền.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAttempt((n) => n + 1)}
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
            <span className="font-label text-label-sm text-on-surface-variant">Tổng số dư ví</span>
            <span className="w-8 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <span className="font-mono text-headline-sm text-primary tabular-nums">
            {wallets ? currency.format(totalBalance) : '—'}
          </span>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Số ví bệnh viện</span>
            <span className="w-8 h-8 rounded-[6px] bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </span>
          </div>
          <span className="font-headline text-headline-md text-on-surface tabular-nums">
            {wallets ? wallets.length : '—'}
          </span>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Ví hoạt động</span>
            <span className="w-8 h-8 rounded-[6px] bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <span className="font-headline text-headline-md text-success tabular-nums">
            {wallets ? activeCount : '—'}
          </span>
        </div>

        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant p-gutter-md flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Ví khóa rút tiền</span>
            <span className="w-8 h-8 rounded-[6px] bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </span>
          </div>
          <span className="font-headline text-headline-md text-warning tabular-nums">
            {wallets ? lockedCount : '—'}
          </span>
        </div>
      </div>

      <Notice message={message} />

      {/* Wallets Table Card */}
      <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant overflow-hidden flex flex-col">
        <div className="p-gutter-md border-b border-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <h2 className="font-headline text-title-md text-on-surface">Danh sách ví bệnh viện</h2>
          <label className="relative flex items-center sm:w-72">
            <span className="sr-only">Tìm bệnh viện</span>
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              placeholder="Tìm theo tên hoặc mã bệnh viện..."
              className="w-full h-10 pl-9 pr-3 rounded-[6px] bg-surface-container-low border border-outline-variant font-body text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest"
            />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left font-body text-body-md">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                <th scope="col" className="px-4 py-3 text-center">Bệnh viện</th>
                <th scope="col" className="px-4 py-3 text-center">Trạng thái ví</th>
                <th scope="col" className="px-4 py-3 text-center">Số dư khả dụng</th>
                <th scope="col" className="px-4 py-3 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {wallets === null ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-on-surface-variant text-body-sm">
                    Đang tải danh sách ví…
                  </td>
                </tr>
              ) : filteredWallets.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-on-surface-variant text-body-sm">
                    {wallets.length === 0
                      ? 'Chưa có ví nào (ví được tạo khi có thanh toán online đầu tiên).'
                      : 'Không tìm thấy bệnh viện phù hợp.'}
                  </td>
                </tr>
              ) : (
                filteredWallets.map((w) => {
                  const isSelected = selected?.id === w.id;
                  return (
                    <tr
                      key={w.id}
                      className={`transition-colors ${isSelected ? 'bg-primary-soft/35' : 'hover:bg-surface-container-low/60'}`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-label text-label-md text-on-surface">{w.hospitalName}</div>
                        <div className="font-mono text-mono-sm text-on-surface-variant">{w.hospitalCode}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          text={walletStatusLabel[w.status] ?? w.status}
                          tone={walletStatusTone[w.status] ?? 'muted'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-mono-md text-on-surface tabular-nums">
                        {currency.format(w.balance)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void toggleLock(w)}
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] border border-outline-variant bg-surface-container-lowest hover:bg-surface-container font-label text-label-sm text-on-surface transition-colors cursor-pointer justify-center whitespace-nowrap"
                          >
                            {w.status === 'ACTIVE' ? (
                              <>
                                <Lock className="w-3.5 h-3.5 text-warning" />
                                <span>Khóa rút tiền</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="w-3.5 h-3.5 text-success" />
                                <span>Mở khóa</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTxs(null);
                              setSelected(w);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[6px] bg-primary-soft text-on-primary-soft hover:bg-primary hover:text-on-primary font-label text-label-sm transition-colors cursor-pointer justify-center whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Xem giao dịch</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Hospital Ledger */}
      {selected && (
        <div className="bg-surface-container-lowest rounded-[8px] border border-outline-variant overflow-hidden flex flex-col">
          <div className="p-gutter-md border-b border-surface-container flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-title-md text-on-surface">
                Sổ cái giao dịch: {selected.hospitalName}
              </h2>
              <span className="font-body text-body-sm text-on-surface-variant">
                Số dư hiện tại:{' '}
                <strong className="font-mono text-primary">{currency.format(selected.balance)}</strong>
              </span>
            </div>

            <div className="flex items-center gap-gutter-sm">
              <select
                aria-label="Lọc loại giao dịch"
                value={type}
                onChange={(e) => setType(e.currentTarget.value)}
                className="h-10 px-3 rounded-[6px] border border-outline-variant bg-surface-container-low font-body text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Tất cả loại giao dịch</option>
                {Object.entries(typeText).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Đóng sổ cái"
                className="w-10 h-10 rounded-[6px] border border-outline-variant bg-surface-container-low hover:bg-surface-container flex items-center justify-center text-on-surface-variant cursor-pointer whitespace-nowrap"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left font-body text-body-sm">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                  <th scope="col" className="px-4 py-3 text-center">Thời gian</th>
                  <th scope="col" className="px-4 py-3 text-center">Loại giao dịch</th>
                  <th scope="col" className="px-4 py-3 text-center">Biến động</th>
                  <th scope="col" className="px-4 py-3 text-center">Số dư sau</th>
                  <th scope="col" className="px-4 py-3 text-center">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {txs === null ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-on-surface-variant">
                      Đang tải lịch sử giao dịch…
                    </td>
                  </tr>
                ) : txs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-on-surface-variant">
                      Không có giao dịch nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  txs.map((t) => (
                    <tr key={t.id} className="hover:bg-surface-container-low/60">
                      <td className="px-4 py-3 font-mono tabular-nums text-on-surface-variant whitespace-nowrap">
                        {formatDateTime(t.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-label text-label-sm text-on-surface">
                        {typeText[t.type] ?? t.type}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap ${
                          t.amount < 0 ? 'text-error' : 'text-success'
                        }`}
                      >
                        {t.amount > 0 ? '+' : ''}
                        {currency.format(t.amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-on-surface whitespace-nowrap">
                        {currency.format(t.balanceAfter)}
                      </td>
                      <td className="px-4 py-3 text-on-surface-variant">{t.description ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
