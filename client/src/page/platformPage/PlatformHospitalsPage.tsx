import { useEffect, useState, type SubmitEventHandler } from 'react';
import { Link } from 'react-router';
import useCallApi from '@/hook/useCallApi';
import type { HospitalSummary } from '@/response/PlatformAdminResponse';
import { createHospital, getPlatformHospitals, setHospitalStatus } from '@/service/PlatformAdminService';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const statusText: Record<HospitalSummary['status'], string> = {
  ACTIVE: 'Hoạt động',
  INACTIVE: 'Ngừng',
  SUSPENDED: 'Tạm khóa',
};

export default function PlatformHospitalsPage() {
  const { execute, loading } = useCallApi({ showErrorToast: false });
  const [hospitals, setHospitals] = useState<HospitalSummary[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState({ code: '', name: '', address: '', phone: '' });

  useEffect(() => {
    const controller = new AbortController();
    void execute(() => getPlatformHospitals(controller.signal), controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setHospitals(res && !('failed' in res) ? (res.result ?? []) : []);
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
    setAttempt((n) => n + 1);
  };

  const input =
    'rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none';

  return (
    <section className="flex flex-col gap-gutter-lg">
      <h1 className="font-headline text-headline-md text-on-surface">Bệnh viện tham gia</h1>

      <form onSubmit={submit} className="grid grid-cols-1 gap-gutter-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md md:grid-cols-5">
        <input className={input} required placeholder="Mã (vd BV01)" value={form.code} onChange={(e) => setForm({ ...form, code: e.currentTarget.value })} />
        <input className={`${input} md:col-span-2`} required placeholder="Tên bệnh viện" value={form.name} onChange={(e) => setForm({ ...form, name: e.currentTarget.value })} />
        <input className={input} placeholder="Địa chỉ" value={form.address} onChange={(e) => setForm({ ...form, address: e.currentTarget.value })} />
        <button type="submit" disabled={loading} className="rounded-md bg-primary px-gutter-md py-2 font-label text-label-md text-on-primary hover:bg-primary-container disabled:opacity-60">
          Thêm bệnh viện
        </button>
      </form>

      {message && (
        <p role="status" className={`rounded-md p-gutter-sm font-body text-body-sm ${message.ok ? 'bg-success-container text-on-success-container' : 'bg-error-container text-on-error-container'}`}>
          {message.text}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-container-lowest">
        <table className="w-full border-collapse text-left font-body text-body-sm">
          <thead>
            <tr className="border-b border-outline-variant bg-surface-container-low font-label text-label-sm text-on-surface-variant">
              <th className="px-4 py-3">Mã</th>
              <th className="px-4 py-3">Tên</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Số dư ví</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container">
            {hospitals === null ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-on-surface-variant">Đang tải…</td></tr>
            ) : hospitals.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-on-surface-variant">Chưa có bệnh viện nào.</td></tr>
            ) : (
              hospitals.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-3 font-mono">{h.code}</td>
                  <td className="px-4 py-3">{h.name}</td>
                  <td className="px-4 py-3">{statusText[h.status]}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{currency.format(h.walletBalance)}</td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/platform-admin/hospitals/${h.id}/staff`}
                      className="mr-2 rounded-md border border-outline-variant bg-surface-container-low px-2.5 py-1.5 font-label text-label-sm text-on-surface no-underline hover:bg-surface-container"
                    >
                      Nhân sự
                    </Link>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void toggle(h)}
                      className="rounded-md border border-outline-variant bg-surface-container-low px-2.5 py-1.5 font-label text-label-sm hover:bg-surface-container disabled:opacity-60"
                    >
                      {h.status === 'ACTIVE' ? 'Tạm khóa' : 'Mở lại'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
