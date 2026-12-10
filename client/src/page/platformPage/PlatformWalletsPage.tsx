import { useEffect, useState } from 'react';
import useCallApi from '@/hook/useCallApi';
import { Notice, type ActionMessage } from '@/components/platform/common';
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

export default function PlatformWalletsPage() {
  const { execute } = useCallApi({ showErrorToast: false });
  const [wallets, setWallets] = useState<HospitalWallet[] | null>(null);
  const [selected, setSelected] = useState<HospitalWallet | null>(null);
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
    void execute(() => getWalletTransactions(selected.hospitalId, type || undefined, controller.signal), controller.signal).then(
      (res) => {
        if (controller.signal.aborted) return;
        setTxs(res && !('failed' in res) ? (res.result ?? []) : []);
      },
    );
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, type]);

  return (
    <section className="flex flex-col gap-gutter-lg">
      <h1 className="font-headline text-headline-md text-on-surface">Ví bệnh viện &amp; giao dịch</h1>
      <p className="font-body text-body-sm text-on-surface-variant">
        Số dư là tiền thanh toán online của bệnh nhân mà nền tảng đang giữ hộ bệnh viện, sau khi trừ hoàn tiền, phí và rút tiền.
      </p>

      <Notice message={message} />

      <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-container-lowest">
        <table className="w-full border-collapse text-left font-body text-body-sm">
          <thead>
            <tr className="border-b border-outline-variant bg-surface-container-low font-label text-label-sm text-on-surface-variant">
              <th className="px-4 py-3">Bệnh viện</th>
              <th className="px-4 py-3">Trạng thái ví</th>
              <th className="px-4 py-3 text-right">Số dư</th>
              <th className="px-4 py-3 text-right">Giao dịch</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container">
            {wallets === null ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-on-surface-variant">Đang tải…</td></tr>
            ) : wallets.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-on-surface-variant">Chưa có ví nào (ví được tạo khi có thanh toán online đầu tiên).</td></tr>
            ) : (
              wallets.map((w) => (
                <tr key={w.id} className={selected?.id === w.id ? 'bg-primary-soft/40' : undefined}>
                  <td className="px-4 py-3">{w.hospitalName} <span className="font-mono text-on-surface-variant">({w.hospitalCode})</span></td>
                  <td className="px-4 py-3">{w.status}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(w.balance)}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => void toggleLock(w)} className="mr-3 font-label text-label-md text-on-surface hover:underline">
                      {w.status === 'ACTIVE' ? 'Khóa rút tiền' : 'Mở khóa'}
                    </button>
                    <button type="button" onClick={() => { setTxs(null); setSelected(w); }} className="font-label text-label-md text-primary hover:underline">
                      Xem
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-md text-on-surface">Giao dịch: {selected.hospitalName}</h2>
            <select
              aria-label="Lọc loại giao dịch"
              value={type}
              onChange={(e) => setType(e.currentTarget.value)}
              className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body text-body-sm"
            >
              <option value="">Tất cả loại</option>
              {Object.entries(typeText).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-container-lowest">
            <table className="w-full border-collapse text-left font-body text-body-sm">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-container-low font-label text-label-sm text-on-surface-variant">
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Loại</th>
                  <th className="px-4 py-3 text-right">Số tiền</th>
                  <th className="px-4 py-3 text-right">Số dư sau</th>
                  <th className="px-4 py-3">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {txs === null ? (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-on-surface-variant">Đang tải…</td></tr>
                ) : txs.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-on-surface-variant">Không có giao dịch.</td></tr>
                ) : (
                  txs.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 font-mono tabular-nums">{t.createdAt ? new Date(t.createdAt.split('[')[0]).toLocaleString('vi-VN') : '—'}</td>
                      <td className="px-4 py-3">{typeText[t.type] ?? t.type}</td>
                      <td className={`px-4 py-3 text-right font-mono tabular-nums ${t.amount < 0 ? 'text-error' : 'text-success'}`}>{currency.format(t.amount)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(t.balanceAfter)}</td>
                      <td className="px-4 py-3 text-on-surface-variant">{t.description ?? ''}</td>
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
