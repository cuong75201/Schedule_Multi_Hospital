import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock3,
  CreditCard,
  Info,
  QrCode,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router';
import Loading from '@/components/fallback/Loading';
import { useAuth } from '@/context/Auth.context';
import useCallApi from '@/hook/useCallApi';
import type { Department } from '@/response/HospitalDetailResponse';
import type { ReceptionWindow } from '@/response/ReceptionWindowResponse';
import type { Service } from '@/response/ServiceResponse';
import { getReceptionWindows } from '@/service/ReceptionWindowService';
import { getHospitalDepartments, getServiceListByHospital } from '@/service/TenantService';

type PaymentMethod = 'VNPAY' | 'COUNTER';

interface PaymentLocationState {
  service?: Service;
  window?: ReceptionWindow;
}

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

function formatDate(iso: string, timeZone?: string) {
  const normalized = iso.includes('T') ? iso.split('[')[0] : `${iso}T00:00:00`;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(new Date(normalized));
}

function formatTimeRange(startIso: string, endIso: string, timeZone?: string) {
  const fmt = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  });
  return `${fmt.format(new Date(startIso.split('[')[0]))} – ${fmt.format(new Date(endIso.split('[')[0]))}`;
}

export default function PaymentPage() {
  const { user, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const { state } = useLocation();
  const initialState = (state as PaymentLocationState | null) ?? null;

  const hospitalId = searchParams.get('hospitalId') ?? initialState?.service?.hospitalId ?? '';
  const serviceId = searchParams.get('serviceId') ?? initialState?.service?.id ?? '';
  const windowId = searchParams.get('windowId') ?? initialState?.window?.id ?? '';
  const date = searchParams.get('date') ?? initialState?.window?.windowDate.slice(0, 10) ?? '';

  const { execute: executeSummary } = useCallApi({ showErrorToast: false });

  const [service, setService] = useState<Service | null>(() => initialState?.service ?? null);
  const [department, setDepartment] = useState<Department | null>(null);
  const [windowSlot, setWindowSlot] = useState<ReceptionWindow | null>(
    () => initialState?.window ?? null,
  );
  const [summaryLoading, setSummaryLoading] = useState<boolean>(!!(hospitalId && serviceId && windowId && date));
  const [summaryError, setSummaryError] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('VNPAY');
  const [demoPaid, setDemoPaid] = useState(false);

  const loadSummary = useEffectEvent(
    async (hId: string, sId: string, wId: string, targetDate: string, signal: AbortSignal) => {
      setSummaryLoading(true);
      setSummaryError('');

      const [servicesRes, departmentsRes, windowsRes] = await Promise.all([
        executeSummary(() => getServiceListByHospital(hId, '0', '50', 'id,asc', signal), signal),
        executeSummary(() => getHospitalDepartments(hId, signal), signal),
        executeSummary(() => getReceptionWindows(hId, sId, targetDate, signal), signal),
      ]);

      if (signal.aborted) return;

      const matchedService =
        servicesRes && !('failed' in servicesRes) && servicesRes.result
          ? servicesRes.result.find((s) => s.id === sId) ?? null
          : initialState?.service ?? null;

      if (matchedService) {
        setService(matchedService);
        if (
          matchedService.departmentId &&
          departmentsRes &&
          !('failed' in departmentsRes) &&
          departmentsRes.result
        ) {
          setDepartment(
            departmentsRes.result.find((d) => d.id === matchedService.departmentId) ?? null,
          );
        }
      }

      const matchedWin =
        windowsRes && !('failed' in windowsRes) && windowsRes.result
          ? windowsRes.result.find((w) => w.id === wId) ?? null
          : initialState?.window ?? null;

      if (matchedWin) {
        setWindowSlot(matchedWin);
      }

      if (!matchedService && !matchedWin) {
        setSummaryError('Không tải được thông tin tóm tắt lịch hẹn từ hệ thống.');
      }

      setSummaryLoading(false);
    },
  );

  useEffect(() => {
    if (!user || !hospitalId || !serviceId || !windowId || !date) return;
    const controller = new AbortController();
    void loadSummary(hospitalId, serviceId, windowId, date, controller.signal);
    return () => controller.abort();
  }, [user, hospitalId, serviceId, windowId, date]);

  if (authLoading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;

  const hasSelection = !!(hospitalId && serviceId && windowId && date);

  const amountText =
    service?.price !== null && service?.price !== undefined
      ? currency.format(service.price)
      : 'Theo bảng giá bệnh viện';

  const effectiveDoctorId = windowSlot?.doctorId ?? null;
  const doctorLabel = effectiveDoctorId
    ? `Bác sĩ #${effectiveDoctorId.slice(0, 8).toUpperCase()}`
    : 'Phân bổ theo khoa';

  const paymentMethods: { id: PaymentMethod; label: string; desc: string; icon: typeof QrCode }[] = [
    { id: 'VNPAY', label: 'VNPay', desc: 'Thanh toán trực tuyến qua cổng VNPay / mã QR', icon: CreditCard },
    { id: 'COUNTER', label: 'Thanh toán tại quầy', desc: 'Thanh toán trực tiếp tại quầy tiếp nhận bệnh viện khi check-in', icon: Building2 },
  ];

  return (
    <main id="top" className="flex-1 bg-surface py-section">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-gutter-lg px-page-margin">
        <div className="flex flex-col gap-gutter-xs">
          <Link
            to="/#booking-hero"
            className="inline-flex items-center gap-1.5 self-start font-label text-label-md text-primary no-underline hover:underline"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Quay lại đặt lịch</span>
          </Link>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Thanh toán &amp; Xác nhận lịch khám
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Kiểm tra tóm tắt dịch vụ đã chọn và xác nhận thanh toán để hoàn tất tạo lịch hẹn.
          </p>
        </div>

        {!hasSelection ? (
          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-xl text-center">
            <p className="font-headline text-title-md text-on-surface">
              Chưa có thông tin khung tiếp nhận để thanh toán
            </p>
            <Link
              to="/#booking-hero"
              className="mt-2 inline-block font-label text-label-md text-primary no-underline hover:underline"
            >
              Chọn lịch khám ngay
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-gutter-xl lg:grid-cols-12">
            {/* LEFT: Payment UI (Illustrative) */}
            <div className="flex flex-col gap-gutter-md lg:col-span-7">
              <div className="flex items-start gap-3 rounded-xl border border-outline-variant bg-primary-soft/50 p-gutter-md text-on-primary-soft">
                <Info size={20} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                <p className="font-body text-body-sm">
                  <strong>Dữ liệu thanh toán minh họa:</strong> Giao diện thanh toán là mô phỏng trên frontend, chưa kết nối cổng thanh toán hay gọi API tạo lịch hẹn.
                </p>
              </div>

              <article className="flex flex-col gap-gutter-lg rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg">
                <header className="flex items-center justify-between gap-2 border-b border-surface-container pb-gutter-sm">
                  <h2 className="font-headline text-title-lg text-on-surface">
                    Chọn phương thức thanh toán
                  </h2>
                  <span className="rounded-full bg-surface-container-low px-2.5 py-0.5 font-label text-label-sm text-on-surface-variant">
                    Minh họa
                  </span>
                </header>

                <div className="flex flex-col gap-gutter-sm" role="radiogroup" aria-label="Phương thức thanh toán">
                  {paymentMethods.map(({ id, label, desc, icon: Icon }) => {
                    const selected = paymentMethod === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={demoPaid}
                        onClick={() => setPaymentMethod(id)}
                        className={`flex items-center gap-gutter-md rounded-lg border p-gutter-md text-left transition-colors duration-state-change disabled:opacity-70 ${
                          selected
                            ? 'border-primary bg-primary-soft/40 ring-2 ring-primary-soft'
                            : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
                        }`}
                      >
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${
                            selected ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-primary'
                          }`}
                        >
                          <Icon size={20} aria-hidden="true" />
                        </span>
                        <span className="flex flex-col">
                          <span className="font-headline text-title-md text-on-surface">{label}</span>
                          <span className="font-body text-body-sm text-on-surface-variant">{desc}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'VNPAY' ? (
                  <div className="flex flex-col items-center gap-gutter-sm rounded-lg border border-dashed border-outline-variant bg-surface-container-low p-gutter-lg text-center">
                    <div className="flex h-32 w-32 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-lowest">
                      <QrCode size={88} className="text-primary" aria-hidden="true" />
                    </div>
                    <span className="font-mono text-mono-sm text-on-surface">
                      Nội dung CK: {`CAREPATH-${windowId.slice(0, 8).toUpperCase()}`}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Mã VNPay minh họa · Số tiền: <strong className="text-primary">{amountText}</strong>
                    </span>
                  </div>
                ) : (
                  <div className="rounded-lg border border-outline-variant bg-surface-container-low p-gutter-md font-body text-body-sm text-on-surface-variant">
                    Bạn sẽ thanh toán <strong className="text-on-surface">{amountText}</strong> trực tiếp tại quầy tiếp nhận của bệnh viện khi đến làm thủ tục check-in.
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-surface-container pt-gutter-md">
                  <span className="font-body text-body-md text-on-surface-variant">Tổng thanh toán</span>
                  <span className="font-mono text-headline-sm text-primary tabular-nums">{amountText}</span>
                </div>
              </article>
            </div>

            {/* RIGHT: Real Appointment Summary from API */}
            <div className="lg:col-span-5">
              <article className="flex flex-col gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg">
                <header className="flex items-center justify-between gap-2 border-b border-surface-container pb-gutter-sm">
                  <div>
                    <h2 className="font-headline text-title-lg text-on-surface">
                      Tóm tắt lịch hẹn
                    </h2>
                    <span className="font-mono text-mono-sm text-on-surface-variant">
                      {`CAREPATH-${windowId.slice(0, 8).toUpperCase()}`}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-label text-label-md ${
                      demoPaid
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {demoPaid ? 'Đã thanh toán' : 'Chờ thanh toán'}
                  </span>
                </header>

                {summaryLoading && !service && !windowSlot ? (
                  <p role="status" className="font-body text-body-sm text-on-surface-variant">
                    Đang tải tóm tắt lịch hẹn…
                  </p>
                ) : summaryError ? (
                  <p role="alert" className="rounded-md bg-error-container p-3 font-body text-body-sm text-on-error-container">
                    {summaryError}
                  </p>
                ) : (
                  <dl className="flex flex-col gap-gutter-sm font-body text-body-md">
                    <div className="flex items-start justify-between gap-3">
                      <dt className="inline-flex items-center gap-1.5 text-on-surface-variant">
                        <Building2 size={16} className="shrink-0 text-primary" aria-hidden="true" />
                        <span>Bệnh viện</span>
                      </dt>
                      <dd className="text-right font-medium text-on-surface">
                        {service?.hospital
                          ? `${service.hospital.name} (${service.hospital.code})`
                          : hospitalId.slice(0, 8)}
                      </dd>
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-on-surface-variant">Dịch vụ</dt>
                      <dd className="text-right font-medium text-on-surface">
                        {service ? service.name : serviceId.slice(0, 8)}
                      </dd>
                    </div>

                    {department && (
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-on-surface-variant">Chuyên khoa</dt>
                        <dd className="text-right text-on-surface">
                          {department.name} ({department.code})
                        </dd>
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-3">
                      <dt className="inline-flex items-center gap-1.5 text-on-surface-variant">
                        <UserRound size={16} className="shrink-0 text-primary" aria-hidden="true" />
                        <span>Bác sĩ phụ trách</span>
                      </dt>
                      <dd className="text-right font-medium text-on-surface">
                        {doctorLabel}
                      </dd>
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      <dt className="inline-flex items-center gap-1.5 text-on-surface-variant">
                        <Calendar size={16} className="shrink-0 text-primary" aria-hidden="true" />
                        <span>Ngày khám</span>
                      </dt>
                      <dd className="text-right font-mono text-mono-sm text-on-surface tabular-nums">
                        {formatDate(date, service?.hospital.timezone)}
                      </dd>
                    </div>

                    {windowSlot && (
                      <div className="flex items-start justify-between gap-3">
                        <dt className="inline-flex items-center gap-1.5 text-on-surface-variant">
                          <Clock3 size={16} className="shrink-0 text-primary" aria-hidden="true" />
                          <span>Khung tiếp nhận</span>
                        </dt>
                        <dd className="text-right font-mono text-mono-sm text-primary tabular-nums">
                          {formatTimeRange(windowSlot.startTime, windowSlot.endTime, service?.hospital.timezone)}
                        </dd>
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-3 border-t border-surface-container pt-gutter-sm">
                      <dt className="font-medium text-on-surface">Phí dịch vụ</dt>
                      <dd className="font-mono text-mono-md text-primary tabular-nums">
                        {amountText}
                      </dd>
                    </div>
                  </dl>
                )}

                {!summaryError && (
                  <div className="border-t border-surface-container pt-gutter-sm">
                    {demoPaid ? (
                      <div className="flex flex-col gap-gutter-md rounded-lg bg-success-container p-gutter-md text-on-success-container">
                        <div className="flex items-center gap-2 font-headline text-title-md">
                          <CheckCircle2 size={20} aria-hidden="true" />
                          <span>Đã xác nhận thanh toán (Minh họa)</span>
                        </div>
                        <p className="font-body text-body-sm">
                          Giao dịch minh họa đã được ghi nhận trên giao diện (chưa gọi API tạo lịch hẹn).
                        </p>
                        <Link
                          to="/portal"
                          className="inline-flex self-start rounded-md bg-primary px-gutter-md py-2 font-label text-label-md text-on-primary no-underline hover:bg-primary-container"
                        >
                          Về Cổng bệnh nhân
                        </Link>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={summaryLoading}
                        onClick={() => setDemoPaid(true)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-gutter-lg py-3 font-label text-label-lg text-on-primary transition-colors duration-state-change enabled:hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <ShieldCheck size={20} aria-hidden="true" />
                        <span>Xác nhận thanh toán (Minh họa)</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
