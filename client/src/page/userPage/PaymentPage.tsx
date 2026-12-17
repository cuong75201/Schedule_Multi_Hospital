import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  Calendar,
  Clock3,
  CreditCard,
  QrCode,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";
import Loading from "@/components/fallback/Loading";
import { useAuth } from "@/context/Auth.context";
import useCallApi from "@/hook/useCallApi";
import type { Department } from "@/response/HospitalDetailResponse";
import type { ReceptionWindow } from "@/response/ReceptionWindowResponse";
import type { Service } from "@/response/ServiceResponse";
import { createBooking } from "@/service/AppointmentService";
import {
  createOnlinePayment,
  getAppointmentPayment,
  goToPayUrl,
} from "@/service/PaymentService";
import type { OnlinePaymentIntent, Payment } from "@/response/PaymentResponse";
import { getReceptionWindows } from "@/service/ReceptionWindowService";
import {
  getHospitalDepartments,
  getServiceListByHospital,
} from "@/service/TenantService";

type PaymentMethod = "ONLINE" | "COUNTER";
type OnlineProvider = "SEPAY" | "VNPAY";

interface PaymentLocationState {
  service?: Service;
  window?: ReceptionWindow;
}

const currency = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

function formatDate(iso: string, timeZone?: string) {
  const normalized = iso.includes("T") ? iso.split("[")[0] : `${iso}T00:00:00`;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone,
  }).format(new Date(normalized));
}

function formatTimeRange(startIso: string, endIso: string, timeZone?: string) {
  const fmt = new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  });
  return `${fmt.format(new Date(startIso.split("[")[0]))} – ${fmt.format(new Date(endIso.split("[")[0]))}`;
}

export default function PaymentPage() {
  const { user, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const { state } = useLocation();
  const initialState = (state as PaymentLocationState | null) ?? null;

  const hospitalId =
    searchParams.get("hospitalId") ?? initialState?.service?.hospitalId ?? "";
  const serviceId =
    searchParams.get("serviceId") ?? initialState?.service?.id ?? "";
  const windowId =
    searchParams.get("windowId") ?? initialState?.window?.id ?? "";
  const date =
    searchParams.get("date") ??
    initialState?.window?.windowDate.slice(0, 10) ??
    "";

  const { execute: executeSummary } = useCallApi({ showErrorToast: false });

  const [service, setService] = useState<Service | null>(
    () => initialState?.service ?? null,
  );
  const [department, setDepartment] = useState<Department | null>(null);
  const [windowSlot, setWindowSlot] = useState<ReceptionWindow | null>(
    () => initialState?.window ?? null,
  );
  const [summaryLoading, setSummaryLoading] = useState<boolean>(
    !!(hospitalId && serviceId && windowId && date),
  );
  const [summaryError, setSummaryError] = useState("");

  const navigate = useNavigate();
  const { execute: executeSubmit } = useCallApi({ showErrorToast: false });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("ONLINE");
  const [onlineProvider, setOnlineProvider] = useState<OnlineProvider>("SEPAY");
  const [sepayIntent, setSepayIntent] = useState<OnlinePaymentIntent | null>(
    null,
  );
  const [paymentStatus, setPaymentStatus] = useState<Payment | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  // Giữ lại lịch đã tạo để bấm thử lại (khi bước thanh toán lỗi) không đặt lịch lần hai.
  const [bookedAppointmentId, setBookedAppointmentId] = useState<string | null>(
    null,
  );

  const loadSummary = useEffectEvent(
    async (
      hId: string,
      sId: string,
      wId: string,
      targetDate: string,
      signal: AbortSignal,
    ) => {
      setSummaryLoading(true);
      setSummaryError("");

      const [servicesRes, departmentsRes, windowsRes] = await Promise.all([
        executeSummary(
          () => getServiceListByHospital(hId, "0", "50", "id,asc", signal),
          signal,
        ),
        executeSummary(() => getHospitalDepartments(hId, signal), signal),
        executeSummary(
          () => getReceptionWindows(hId, sId, targetDate, signal),
          signal,
        ),
      ]);

      if (signal.aborted) return;

      const matchedService =
        servicesRes && !("failed" in servicesRes) && servicesRes.result
          ? (servicesRes.result.find((s) => s.id === sId) ?? null)
          : (initialState?.service ?? null);

      if (matchedService) {
        setService(matchedService);
        if (
          matchedService.departmentId &&
          departmentsRes &&
          !("failed" in departmentsRes) &&
          departmentsRes.result
        ) {
          setDepartment(
            departmentsRes.result.find(
              (d) => d.id === matchedService.departmentId,
            ) ?? null,
          );
        }
      }

      const matchedWin =
        windowsRes && !("failed" in windowsRes) && windowsRes.result
          ? (windowsRes.result.find((w) => w.id === wId) ?? null)
          : (initialState?.window ?? null);

      if (matchedWin) {
        setWindowSlot(matchedWin);
      }

      if (!matchedService && !matchedWin) {
        setSummaryError(
          "Không tải được thông tin tóm tắt lịch hẹn từ hệ thống.",
        );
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

  const handleConfirm = async () => {
    setSubmitting(true);
    setSubmitError("");
    let appointmentId = bookedAppointmentId;
    if (!appointmentId) {
      const booking = await executeSubmit(() => createBooking(windowId));
      if (!booking || "failed" in booking || !booking.result) {
        setSubmitError(
          booking?.message ?? "Không thể tạo lịch hẹn. Vui lòng thử lại.",
        );
        setSubmitting(false);
        return;
      }
      appointmentId = booking.result.id;
      setBookedAppointmentId(appointmentId);
    }
    if (paymentMethod === "COUNTER") {
      void navigate("/portal", { replace: true });
      return;
    }
    const intent = await executeSubmit(() =>
      createOnlinePayment(appointmentId, onlineProvider),
    );
    if (!intent || "failed" in intent || !intent.result) {
      setSubmitError(
        `Đã tạo lịch hẹn nhưng chưa khởi tạo được thanh toán online${intent?.message ? `: ${intent.message}` : ""}. Bấm thử lại hoặc thanh toán sau trong Cổng bệnh nhân.`,
      );
      setSubmitting(false);
      return;
    }
    if (onlineProvider === "SEPAY") {
      setSepayIntent(intent.result);
      setPaymentStatus(intent.result.payment);
      setSubmitting(false);
      return;
    }
    if (intent.result.payUrl) goToPayUrl(intent.result.payUrl, navigate);
    else {
      setSubmitError(
        "Cổng thanh toán không trả về đường dẫn. Vui lòng thử lại.",
      );
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (
      !sepayIntent?.payment.appointmentId ||
      paymentStatus?.status !== "PENDING"
    )
      return;
    const refresh = async () => {
      const result = await executeSubmit(() =>
        getAppointmentPayment(sepayIntent.payment.appointmentId!, undefined),
      );
      if (!result || "failed" in result || !result.result) {
        setSubmitError(
          result?.message ?? "Không thể kiểm tra trạng thái thanh toán.",
        );
        return;
      }
      setPaymentStatus(result.result);
    };
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => {
      window.clearInterval(timer);
    };
  }, [sepayIntent, paymentStatus?.status, executeSubmit]);

  const hasSelection = !!(hospitalId && serviceId && windowId && date);

  const amountText =
    service?.price !== null && service?.price !== undefined
      ? currency.format(service.price)
      : "Theo bảng giá bệnh viện";

  const effectiveDoctorId = windowSlot?.doctorId ?? null;
  const doctorLabel = effectiveDoctorId
    ? `Bác sĩ #${effectiveDoctorId.slice(0, 8).toUpperCase()}`
    : "Phân bổ theo khoa";

  const paymentMethods: {
    id: PaymentMethod;
    label: string;
    desc: string;
    icon: typeof CreditCard;
  }[] = [
    {
      id: "ONLINE",
      label: "Thanh toán online",
      desc: "Quét mã VietQR qua SePay hoặc thanh toán qua VNPay",
      icon: CreditCard,
    },
    {
      id: "COUNTER",
      label: "Thanh toán tại quầy",
      desc: "Thanh toán trực tiếp tại quầy tiếp nhận bệnh viện khi check-in",
      icon: Building2,
    },
  ];

  return (
    <main id="top" className="relative flex-1 overflow-hidden bg-[#f4f7fc] py-8 md:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-br from-[#e8efff] via-[#f4f7fc] to-transparent" />
      <div className="relative mx-auto flex max-w-[1160px] flex-col gap-7 px-page-margin md:gap-9">
        <div className="flex flex-col gap-4">
          <Link
            to="/#booking-hero"
            className="inline-flex items-center gap-2 self-start rounded-full border border-[#dbe4f4] bg-white/80 px-3 py-2 font-label text-label-md text-[#31518d] no-underline shadow-sm transition hover:bg-white"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Quay lại đặt lịch</span>
          </Link>
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#e4ecff] px-3 py-1.5 font-label text-label-sm text-[#244b9b]">
              <BadgeCheck size={15} aria-hidden="true" /> ĐẶT LỊCH KHÁM AN TOÀN
            </div>
            <h1 className="font-headline text-3xl font-semibold tracking-tight text-[#14233f] md:text-4xl">
              Xác nhận lịch khám
            </h1>
            <p className="mt-2 font-body text-body-md leading-6 text-[#5f6d83]">
              Kiểm tra tóm tắt dịch vụ đã chọn và xác nhận thanh toán để hoàn tất
              tạo lịch hẹn.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-label-sm text-[#68758a]">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#e3ebff] px-3 py-2 text-[#244b9b]">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#244b9b] text-[10px] text-white">1</span>
              Chọn lịch
            </span>
            <span className="h-px w-6 bg-[#cbd5e5]" />
            <span className="inline-flex items-center gap-2 rounded-full bg-[#244b9b] px-3 py-2 text-white">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] text-[#244b9b]">2</span>
              Xác nhận &amp; thanh toán
            </span>
          </div>
        </div>

        {!hasSelection ? (
          <div className="rounded-2xl border border-[#e0e7f1] bg-white p-10 text-center shadow-sm">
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
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-7">
            {/* LEFT: Payment UI (Illustrative) */}
            <div className="flex flex-col gap-5 lg:col-span-7">
              <article className="flex flex-col gap-6 rounded-2xl border border-[#e0e7f1] bg-white p-5 shadow-[0_12px_36px_rgba(23,48,91,0.06)] md:p-7">
                <header className="flex items-center justify-between gap-2 border-b border-[#edf0f5] pb-4">
                  <div>
                    <p className="mb-1 font-label text-label-sm uppercase tracking-wider text-[#6d7c94]">
                      Bước 02 · Hoàn tất đặt lịch
                    </p>
                    <h2 className="font-headline text-title-lg text-[#182744]">
                      Chọn phương thức thanh toán
                    </h2>
                  </div>
                </header>

                <div
                  className="flex flex-col gap-gutter-sm"
                  role="radiogroup"
                  aria-label="Phương thức thanh toán"
                >
                  {paymentMethods.map(({ id, label, desc, icon: Icon }) => {
                    const selected = paymentMethod === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={submitting}
                        onClick={() => setPaymentMethod(id)}
                        className={`flex items-center gap-gutter-md rounded-xl border p-4 text-left transition-all duration-state-change disabled:opacity-70 ${
                          selected
                            ? "border-[#3768cc] bg-[#f3f6ff] ring-2 ring-[#e0e9ff]"
                            : "border-[#e3e8f0] bg-white hover:border-[#b9c9e8] hover:bg-[#fafbfe]"
                        }`}
                      >
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${
                            selected
                              ? "bg-[#244b9b] text-white"
                              : "bg-[#edf2fc] text-[#315ba8]"
                          }`}
                        >
                          <Icon size={20} aria-hidden="true" />
                        </span>
                        <span className="flex flex-col">
                          <span className="font-headline text-title-md text-on-surface">
                            {label}
                          </span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            {desc}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === "ONLINE" ? (
                  <div className="rounded-xl border border-[#e3e8f0] bg-[#f7f9fc] p-4 font-body text-body-sm text-[#5f6d83]">
                    <p className="mb-3">
                      Chọn cổng thanh toán cho khoản {amountText}:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: "SEPAY", label: "SePay · VietQR" },
                          { id: "VNPAY", label: "VNPay" },
                        ] as const
                      ).map(({ id, label }) => (
                        <button
                          key={id}
                          type="button"
                          disabled={submitting || !!sepayIntent}
                          onClick={() => setOnlineProvider(id)}
                          className={`rounded-lg border px-4 py-2.5 font-label text-label-md transition-colors ${onlineProvider === id ? "border-[#3768cc] bg-[#eaf0ff] text-[#244b9b]" : "border-[#dfe5ee] bg-white text-[#43516a] hover:bg-[#f7f9fc]"}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#e3e8f0] bg-[#f7f9fc] p-4 font-body text-body-sm text-[#5f6d83]">
                    Bạn sẽ thanh toán{" "}
                    <strong className="text-on-surface">{amountText}</strong>{" "}
                    trực tiếp tại quầy tiếp nhận của bệnh viện khi đến làm thủ
                    tục check-in.
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-[#edf0f5] pt-5">
                  <span className="font-body text-body-md text-on-surface-variant">
                    Tổng thanh toán
                  </span>
                  <span className="font-mono text-headline-sm text-[#244b9b] tabular-nums">
                    {amountText}
                  </span>
                </div>
                {sepayIntent && (
                  <section
                    className="flex flex-col items-center gap-3 rounded-xl border border-[#dfe7f5] bg-[#f7f9ff] p-5 text-center"
                    aria-live="polite"
                  >
                    {paymentStatus?.status === "SUCCESS" ? (
                      <p className="font-headline text-title-lg text-primary">
                        Thanh toán thành công
                      </p>
                    ) : paymentStatus?.status === "FAILED" ||
                      paymentStatus?.status === "REFUNDED" ? (
                      <p className="font-headline text-title-lg text-error">
                        Giao dịch không còn hiệu lực. Hãy thử thanh toán lại
                        trong Cổng bệnh nhân.
                      </p>
                    ) : (
                      <>
                        <div className="inline-flex items-center gap-2 font-headline text-title-md text-on-surface">
                          <QrCode size={20} /> Quét mã để thanh toán
                        </div>
                        {sepayIntent.qrCodeUrl && (
                          <img
                            src={sepayIntent.qrCodeUrl}
                            alt="Mã VietQR thanh toán SePay"
                            className="h-64 w-64 rounded-md bg-white object-contain"
                          />
                        )}
                        <p className="font-body text-body-sm text-on-surface-variant">
                          Số tiền: <strong>{amountText}</strong>. Nội dung
                          chuyển khoản được điền sẵn trong mã QR. Trang sẽ tự
                          cập nhật sau khi nhận được tiền.
                        </p>
                        <p
                          role="status"
                          className="font-label text-label-md text-primary"
                        >
                          Đang chờ xác nhận thanh toán…
                        </p>
                      </>
                    )}
                  </section>
                )}
              </article>
            </div>

            {/* RIGHT: Real Appointment Summary from API */}
            <div className="lg:sticky lg:top-24 lg:col-span-5">
              <article className="flex flex-col gap-5 rounded-2xl border border-[#dce5f3] bg-white p-5 shadow-[0_12px_36px_rgba(23,48,91,0.07)] md:p-6">
                <header className="flex items-center justify-between gap-2 border-b border-[#edf0f5] pb-4">
                  <div>
                    <h2 className="font-headline text-title-lg text-[#182744]">
                      Tóm tắt lịch hẹn
                    </h2>
                    <span className="font-mono text-mono-sm text-on-surface-variant">
                      {`CAREPATH-${windowId.slice(0, 8).toUpperCase()}`}
                    </span>
                  </div>
                </header>

                {summaryLoading && !service && !windowSlot ? (
                  <p
                    role="status"
                    className="font-body text-body-sm text-on-surface-variant"
                  >
                    Đang tải tóm tắt lịch hẹn…
                  </p>
                ) : summaryError ? (
                  <p
                    role="alert"
                    className="rounded-md bg-error-container p-3 font-body text-body-sm text-on-error-container"
                  >
                    {summaryError}
                  </p>
                ) : (
                <dl className="flex flex-col gap-0 font-body text-body-md">
                    <div className="flex items-start justify-between gap-3 border-b border-[#f0f2f6] py-3 first:pt-0">
                      <dt className="inline-flex items-center gap-1.5 text-on-surface-variant">
                        <Building2
                          size={16}
                          className="shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Bệnh viện</span>
                      </dt>
                      <dd className="text-right font-medium text-on-surface">
                        {service?.hospital
                          ? `${service.hospital.name} (${service.hospital.code})`
                          : hospitalId.slice(0, 8)}
                      </dd>
                    </div>

                    <div className="flex items-start justify-between gap-3 border-b border-[#f0f2f6] py-3">
                      <dt className="text-on-surface-variant">Dịch vụ</dt>
                      <dd className="text-right font-medium text-on-surface">
                        {service ? service.name : serviceId.slice(0, 8)}
                      </dd>
                    </div>

                    {department && (
                      <div className="flex items-start justify-between gap-3 border-b border-[#f0f2f6] py-3">
                        <dt className="text-on-surface-variant">Chuyên khoa</dt>
                        <dd className="text-right text-on-surface">
                          {department.name} ({department.code})
                        </dd>
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-3 border-b border-[#f0f2f6] py-3">
                      <dt className="inline-flex items-center gap-1.5 text-on-surface-variant">
                        <UserRound
                          size={16}
                          className="shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Bác sĩ phụ trách</span>
                      </dt>
                      <dd className="text-right font-medium text-on-surface">
                        {doctorLabel}
                      </dd>
                    </div>

                    <div className="flex items-start justify-between gap-3 border-b border-[#f0f2f6] py-3">
                      <dt className="inline-flex items-center gap-1.5 text-on-surface-variant">
                        <Calendar
                          size={16}
                          className="shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Ngày khám</span>
                      </dt>
                      <dd className="text-right font-mono text-mono-sm text-on-surface tabular-nums">
                        {formatDate(date, service?.hospital.timezone)}
                      </dd>
                    </div>

                    {windowSlot && (
                      <div className="flex items-start justify-between gap-3 border-b border-[#f0f2f6] py-3">
                        <dt className="inline-flex items-center gap-1.5 text-on-surface-variant">
                          <Clock3
                            size={16}
                            className="shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>Khung tiếp nhận</span>
                        </dt>
                        <dd className="text-right font-mono text-mono-sm text-primary tabular-nums">
                          {formatTimeRange(
                            windowSlot.startTime,
                            windowSlot.endTime,
                            service?.hospital.timezone,
                          )}
                        </dd>
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-3 rounded-xl bg-[#f3f6fc] px-4 py-3.5">
                      <dt className="font-medium text-on-surface">
                        Phí dịch vụ
                      </dt>
                      <dd className="font-mono text-mono-md text-primary tabular-nums">
                        {amountText}
                      </dd>
                    </div>
                  </dl>
                )}

                {!summaryError && (
                  <div className="border-t border-[#edf0f5] pt-4">
                    {submitError && (
                      <p
                        role="alert"
                        className="mb-gutter-sm rounded-md bg-error-container p-3 font-body text-body-sm text-on-error-container"
                      >
                        {submitError}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={summaryLoading || submitting}
                      onClick={() => void handleConfirm()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#244b9b] px-gutter-lg py-3.5 font-label text-label-lg text-white shadow-[0_8px_18px_rgba(36,75,155,0.2)] transition-all duration-state-change enabled:hover:-translate-y-0.5 enabled:hover:bg-[#1b3e85] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <ShieldCheck size={20} aria-hidden="true" />
                      <span>
                        {submitting
                          ? "Đang xử lý…"
                          : paymentMethod === "ONLINE"
                            ? "Xác nhận đặt lịch và thanh toán"
                            : "Xác nhận đặt lịch (thanh toán tại quầy)"}
                      </span>
                    </button>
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
