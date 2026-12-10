import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import useCallApi from '@/hook/useCallApi';
import type { VnpayResult } from '@/response/PaymentResponse';
import { submitVnpayReturn } from '@/service/PaymentService';

type View = { icon: typeof CheckCircle2; title: string; body: string; tone: string };

function describe(result: VnpayResult | null, failed: boolean): View {
  if (failed || !result || result.rspCode === '97' || result.rspCode === '01' || result.rspCode === '04') {
    return {
      icon: XCircle,
      title: 'Không xác nhận được giao dịch',
      body: 'Kết quả trả về từ VNPay không hợp lệ hoặc không khớp với đơn thanh toán. Nếu tài khoản đã bị trừ tiền, vui lòng liên hệ bệnh viện kèm thời gian giao dịch.',
      tone: 'text-on-error-container',
    };
  }
  if (result.payment?.status === 'SUCCESS') {
    return { icon: CheckCircle2, title: 'Thanh toán thành công', body: 'Lịch hẹn của bạn đã được thanh toán online.', tone: 'text-success' };
  }
  if (result.payment?.status === 'REFUNDED') {
    return { icon: XCircle, title: 'Lịch hẹn không còn hiệu lực', body: 'Lịch hẹn đã bị hủy hoặc đổi nên khoản thanh toán sẽ được hoàn lại cho bạn.', tone: 'text-on-error-container' };
  }
  return {
    icon: Clock,
    title: 'Chưa thanh toán',
    body: 'Giao dịch chưa hoàn tất hoặc đã bị hủy. Bạn có thể thanh toán lại trong Cổng bệnh nhân trước khi giao dịch hết hạn.',
    tone: 'text-on-surface',
  };
}

export default function VnpayReturnPage() {
  const [searchParams] = useSearchParams();
  const { execute } = useCallApi({ showErrorToast: false });
  const [state, setState] = useState<{ done: boolean; result: VnpayResult | null; failed: boolean }>({
    done: false,
    result: null,
    failed: false,
  });

  useEffect(() => {
    const controller = new AbortController();
    const params = Object.fromEntries(searchParams.entries());
    // Gọi lại khi StrictMode chạy effect hai lần vô hại: server xử lý idempotent.
    void execute(() => submitVnpayReturn(params, controller.signal), controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      const failed = !res || 'failed' in res || !res.result;
      setState({ done: true, result: failed ? null : res.result, failed });
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const view = describe(state.result, state.failed);
  const Icon = view.icon;

  return (
    <main className="flex-1 bg-surface py-section">
      <div className="mx-auto flex max-w-[520px] flex-col gap-gutter-md px-page-margin">
        <article className="flex flex-col items-center gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg text-center">
          {!state.done ? (
            <p role="status" className="font-body text-body-md text-on-surface-variant">Đang xác nhận kết quả thanh toán…</p>
          ) : (
            <>
              <Icon size={48} aria-hidden="true" className={view.tone} />
              <h1 className="font-headline text-title-lg text-on-surface">{view.title}</h1>
              <p className="font-body text-body-md text-on-surface-variant">{view.body}</p>
              <Link
                to="/portal"
                className="rounded-md bg-primary px-gutter-md py-3 font-label text-label-lg text-on-primary no-underline hover:bg-primary-container"
              >
                Về Cổng bệnh nhân
              </Link>
            </>
          )}
        </article>
      </div>
    </main>
  );
}
