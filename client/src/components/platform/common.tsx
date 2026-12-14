import { useEffect, useState } from 'react';
import useCallApi from '@/hook/useCallApi';
import type { Response } from '@/response/ApiResponse';

export const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export const formatDateTime = (iso: string | null) =>
  iso ? new Date(iso.split('[')[0]).toLocaleString('vi-VN') : '—';

export const inputClass =
  'h-9 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none';

export const primaryButton =
  'inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] bg-primary px-3.5 font-label text-label-md text-on-primary transition-colors duration-state-change hover:bg-primary-container cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';

export const secondaryButton =
  'inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3.5 font-label text-label-md text-on-surface transition-colors duration-state-change hover:bg-surface-container-low cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';

export const smallButton =
  'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border border-outline-variant bg-surface-container-low px-2.5 font-label text-label-sm text-on-surface transition-colors duration-state-change hover:bg-surface-container cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';

/** Tải dữ liệu một lần theo `key` (đổi key hoặc gọi reload() để tải lại). */
export function useLoad<T>(fetcher: (signal: AbortSignal) => Promise<Response<T>>, key: string) {
  const { execute } = useCallApi({ showErrorToast: false });
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void execute(() => fetcher(controller.signal), controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      if (res && !('failed' in res)) {
        setData(res.result as T);
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  return { data, failed, reload: () => setAttempt((n) => n + 1) };
}

export type ActionMessage = { ok: boolean; text: string } | null;

/** Chạy một thao tác ghi, hiển thị thông báo kết quả và gọi onDone khi thành công. */
export function useAction(onDone: () => void) {
  const { execute, loading } = useCallApi({ showErrorToast: false });
  const [message, setMessage] = useState<ActionMessage>(null);

  const run = async <T,>(call: () => Promise<Response<T>>, okText: string): Promise<boolean> => {
    setMessage(null);
    const res = await execute(call);
    if (!res || 'failed' in res) {
      setMessage({ ok: false, text: res?.message ?? 'Thao tác thất bại. Vui lòng thử lại.' });
      return false;
    }
    setMessage({ ok: true, text: okText });
    onDone();
    return true;
  };

  return { run, loading, message, setMessage };
}

export function Notice({ message }: { message: ActionMessage }) {
  if (!message) return null;
  return (
    <p
      role="status"
      className={`rounded-[6px] p-gutter-sm font-body text-body-sm ${
        message.ok ? 'bg-success-container text-on-success-container' : 'bg-error-container text-on-error-container'
      }`}
    >
      {message.text}
    </p>
  );
}

export function Badge({ text, tone }: { text: string; tone: 'ok' | 'warn' | 'bad' | 'muted' }) {
  const cls = {
    ok: 'bg-success-container text-on-success-container',
    warn: 'bg-warning-container text-on-warning-container',
    bad: 'bg-error-container text-on-error-container',
    muted: 'bg-surface-container text-on-surface-variant',
  }[tone];
  return <span className={`rounded-full px-2.5 py-0.5 font-label text-label-sm ${cls}`}>{text}</span>;
}

export function TableShell({
  headers,
  loading,
  empty,
  colSpan,
  children,
}: {
  headers: { label: string; right?: boolean }[];
  loading: boolean;
  empty: boolean;
  colSpan: number;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-[8px] border border-outline-variant bg-surface-container-lowest">
      <table className="w-full border-collapse text-left font-body text-body-sm">
        <thead>
          <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
            {headers.map((h) => (
              <th key={h.label} className="px-4 py-3 text-center">
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-container">
          {loading ? (
            <tr><td colSpan={colSpan} className="px-4 py-6 text-center text-on-surface-variant">Đang tải…</td></tr>
          ) : empty ? (
            <tr><td colSpan={colSpan} className="px-4 py-6 text-center text-on-surface-variant">Không có dữ liệu.</td></tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}
