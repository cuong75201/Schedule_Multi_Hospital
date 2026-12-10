import { useEffect, useState } from 'react';
import useCallApi from '@/hook/useCallApi';
import type { PlatformStats } from '@/response/PlatformAdminResponse';
import { getPlatformStats } from '@/service/PlatformAdminService';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export default function PlatformOverviewPage() {
  const { execute } = useCallApi({ showErrorToast: false });
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void execute(() => getPlatformStats(controller.signal), controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      if (res && !('failed' in res) && res.result) setStats(res.result);
      else setFailed(true);
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cards = stats
    ? [
        { label: 'Bệnh viện tham gia', value: String(stats.totalHospitals), hint: `${stats.activeHospitals} hoạt động · ${stats.suspendedHospitals} tạm khóa` },
        { label: 'Doanh thu online', value: currency.format(stats.onlineRevenue), hint: 'Giao dịch thành công qua cổng thanh toán' },
        { label: 'Doanh thu tại quầy', value: currency.format(stats.counterRevenue), hint: 'Tiền mặt do nhân viên ghi nhận' },
        { label: 'Tổng số dư ví đối soát', value: currency.format(stats.totalWalletBalance), hint: 'Ví chỉ để đối soát, nền tảng không giữ tiền' },
      ]
    : [];

  return (
    <section className="flex flex-col gap-gutter-lg">
      <h1 className="font-headline text-headline-md text-on-surface">Tổng quan nền tảng</h1>
      {failed && <p role="alert" className="font-body text-body-md text-on-error-container">Không tải được số liệu tổng quan.</p>}
      {!stats && !failed && <p role="status" className="font-body text-body-md text-on-surface-variant">Đang tải…</p>}
      <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="flex flex-col gap-1 rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md">
            <span className="font-label text-label-sm text-on-surface-variant">{c.label}</span>
            <span className="font-mono text-headline-sm text-primary tabular-nums">{c.value}</span>
            <span className="font-body text-body-sm text-on-surface-variant">{c.hint}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
