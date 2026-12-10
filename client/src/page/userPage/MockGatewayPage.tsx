import { CheckCircle2, CreditCard, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import Loading from '@/components/fallback/Loading';
import { useAuth } from '@/context/Auth.context';
import useCallApi from '@/hook/useCallApi';
import { confirmMockPayment } from '@/service/PaymentService';

export default function MockGatewayPage() {
  const { user, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const paymentId = searchParams.get('paymentId') ?? '';
  const { execute, loading } = useCallApi({ showErrorToast: false });
  const [error, setError] = useState('');

  if (authLoading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;

  const finish = async (success: boolean) => {
    setError('');
    const res = await execute(() => confirmMockPayment(paymentId, success));
    if (!res || 'failed' in res) {
      setError(res?.message ?? 'Không thể xử lý giao dịch giả lập.');
      return;
    }
    void navigate('/portal', { replace: true });
  };

  return (
    <main className="flex-1 bg-surface py-section">
      <div className="mx-auto flex max-w-[520px] flex-col gap-gutter-md px-page-margin">
        <article className="flex flex-col gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg">
          <header className="flex items-center gap-gutter-sm">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-soft text-primary">
              <CreditCard size={20} aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-headline text-title-lg text-on-surface">Cổng thanh toán giả lập</h1>
              <p className="font-body text-body-sm text-on-surface-variant">
                Môi trường thử nghiệm — không có tiền thật được chuyển.
              </p>
            </div>
          </header>

          {!paymentId ? (
            <p role="alert" className="font-body text-body-md text-on-surface">
              Thiếu mã giao dịch. <Link to="/portal" className="text-primary">Về Cổng bệnh nhân</Link>
            </p>
          ) : (
            <>
              <p className="font-mono text-mono-sm text-on-surface-variant break-all">Giao dịch: {paymentId}</p>
              {error && (
                <p role="alert" className="rounded-md bg-error-container p-3 font-body text-body-sm text-on-error-container">
                  {error}
                </p>
              )}
              <div className="flex flex-col gap-gutter-sm sm:flex-row">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void finish(true)}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-primary px-gutter-md py-3 font-label text-label-lg text-on-primary hover:bg-primary-container disabled:opacity-60"
                >
                  <CheckCircle2 size={18} aria-hidden="true" />
                  Thanh toán thành công
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void finish(false)}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-outline-variant bg-surface-container-low px-gutter-md py-3 font-label text-label-lg text-on-surface hover:bg-surface-container disabled:opacity-60"
                >
                  <XCircle size={18} aria-hidden="true" />
                  Thanh toán thất bại
                </button>
              </div>
            </>
          )}
        </article>
      </div>
    </main>
  );
}
