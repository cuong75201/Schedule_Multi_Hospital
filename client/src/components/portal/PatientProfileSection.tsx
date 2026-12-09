import { MailCheck, MailWarning, Save, Send, ShieldCheck } from 'lucide-react';
import { useState, type SubmitEventHandler } from 'react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useAuth } from '@/context/Auth.context';
import useCallApi from '@/hook/useCallApi';
import type { AboutMeResponse, UserAccount } from '@/response/AuthResponse';
import { sendEmailOtp, updateMyProfile, verifyEmailOtp } from '@/service/AuthService';

interface PatientProfileSectionProps {
  user: AboutMeResponse;
}

export function PatientProfileSection({ user }: PatientProfileSectionProps) {
  const { refreshUser } = useAuth();
  const { execute, loading } = useCallApi({ showErrorToast: false });
  const isGoogleAccount = user.authProvider === 'GOOGLE';

  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<'' | 'Nam' | 'Nữ' | 'Khác'>('');
  const [dateOfBirth, setDateOfBirth] = useState('');

  const [otp, setOtp] = useState('');
  const [accountSnapshot, setAccountSnapshot] = useState<UserAccount | null>(null);
  const [profileNotice, setProfileNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [otpNotice, setOtpNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleUpdateProfile: SubmitEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    if (isGoogleAccount && email.trim()) {
      setProfileNotice({ type: 'error', text: 'Tài khoản đăng nhập bằng Google không thể đổi email.' });
      return;
    }
    const payload = {
      ...(phone.trim() ? { phone: phone.replace(/\s+/g, '') } : {}),
      ...(!isGoogleAccount && email.trim() ? { email: email.trim() } : {}),
      ...(gender ? { gender } : {}),
      ...(dateOfBirth ? { dateOfBirth } : {}),
    };

    if (Object.keys(payload).length === 0) {
      setProfileNotice({ type: 'error', text: 'Hãy nhập ít nhất một thông tin cần cập nhật.' });
      return;
    }

    setProfileNotice(null);
    const res = await execute(() => updateMyProfile(payload));
    if (!res) return;

    if ('failed' in res) {
      if (Array.isArray(res.result)) {
        const msg = res.result
          .map((item) =>
            typeof item === 'object' && item !== null && 'message' in item && typeof item.message === 'string'
              ? item.message
              : '',
          )
          .filter(Boolean)
          .join(' • ');
        if (msg) {
          setProfileNotice({ type: 'error', text: msg });
          return;
        }
      }
      setProfileNotice({ type: 'error', text: res.message ?? 'Không thể cập nhật hồ sơ.' });
      return;
    }

    if (res.result) setAccountSnapshot(res.result);
    await refreshUser();
    setProfileNotice({ type: 'success', text: 'Đã cập nhật hồ sơ bệnh nhân.' });
  };

  const handleSendOtp = async () => {
    setOtpNotice(null);
    const res = await execute(() => sendEmailOtp());
    if (!res) return;

    if ('failed' in res) {
      if (res.status_code === 1007) {
        setOtpNotice({ type: 'error', text: 'Tài khoản chưa có email. Hãy cập nhật email ở form bên cạnh trước.' });
        return;
      }
      setOtpNotice({
        type: 'error',
        text: res.status_code === 429 ? 'Vui lòng chờ 60 giây trước khi gửi lại OTP.' : (res.message ?? 'Không gửi được mã OTP.'),
      });
      return;
    }
    setOtpNotice({ type: 'success', text: 'Đã gửi mã OTP 6 chữ số tới email của bạn.' });
  };

  const handleVerifyOtp: SubmitEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setOtpNotice({ type: 'error', text: 'Mã OTP phải gồm đúng 6 chữ số.' });
      return;
    }

    setOtpNotice(null);
    const res = await execute(() => verifyEmailOtp(cleanOtp));
    if (!res) return;

    if ('failed' in res) {
      setOtpNotice({
        type: 'error',
        text: res.status_code === 1008 ? 'Mã OTP không đúng hoặc đã hết hạn.' : (res.message ?? 'Xác thực OTP thất bại.'),
      });
      return;
    }

    if (res.result) setAccountSnapshot(res.result);
    await refreshUser();
    setOtp('');
    setOtpNotice({ type: 'success', text: 'Xác thực email qua OTP thành công.' });
  };

  const isVerified = accountSnapshot ? accountSnapshot.isVerified : user.isVerified === true;

  return (
    <section id="patient-profile" className="bg-surface-container-low py-section-lg">
      <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-start gap-gutter-xl px-page-margin lg:grid-cols-12">
        <div className="lg:col-span-7">
          <article className="flex flex-col gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg">
            <header className="flex items-center justify-between gap-gutter-sm border-b border-surface-container pb-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Hồ sơ bệnh nhân
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Thông tin đồng bộ khi đặt lịch tại các bệnh viện đối tác
                </p>
              </div>
              <span className="rounded-md bg-surface-container-low px-2.5 py-1 font-mono text-mono-sm text-on-surface">
                {user.accountType} · {accountSnapshot?.status ?? 'ACTIVE'}
              </span>
            </header>

            <div className="grid grid-cols-1 gap-gutter-sm rounded-lg bg-surface-container-low p-gutter-md font-body text-body-md sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-body-sm text-on-surface-variant">Tên đăng nhập</span>
                <span className="font-mono text-mono-sm text-on-surface">{user.username}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-body-sm text-on-surface-variant">Mã tài khoản</span>
                <span className="font-mono text-mono-sm text-on-surface">{user.accountId.slice(0, 8)}</span>
              </div>
            </div>

            <form onSubmit={handleUpdateProfile} className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Số điện thoại mới</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.currentTarget.value)}
                  placeholder="0912345678"
                  className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Email mới</span>
                <input
                  type="email"
                  disabled={isGoogleAccount}
                  value={email}
                  onChange={(e) => setEmail(e.currentTarget.value)}
                  placeholder={isGoogleAccount ? 'Cố định theo tài khoản Google' : 'email@carepath.vn'}
                  className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none disabled:bg-surface-container-low disabled:text-on-surface-variant disabled:cursor-not-allowed"
                />
                {isGoogleAccount && (
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Tài khoản đăng nhập bằng Google không thể đổi email.
                  </span>
                )}
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Giới tính</span>
                <SelectDropdown
                  value={gender}
                  onChange={(val) => setGender(val as '' | 'Nam' | 'Nữ' | 'Khác')}
                  ariaLabel="Giới tính"
                  options={[
                    { value: '', label: 'Giữ nguyên' },
                    { value: 'Nam', label: 'Nam' },
                    { value: 'Nữ', label: 'Nữ' },
                    { value: 'Khác', label: 'Khác' },
                  ]}
                />
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Ngày sinh</span>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.currentTarget.value)}
                  className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                />
              </label>

              {profileNotice && (
                <p
                  role="status"
                  className={`sm:col-span-2 rounded-md px-3 py-2 font-body text-body-sm ${
                    profileNotice.type === 'success'
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-error-container text-on-error-container'
                  }`}
                >
                  {profileNotice.text}
                </p>
              )}

              <div className="sm:col-span-2 flex items-center justify-between gap-gutter-sm border-t border-surface-container pt-gutter-sm">
                <span className="font-body text-body-sm text-on-surface-variant">
                  Đổi email sẽ yêu cầu xác thực OTP lại
                </span>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-low px-gutter-md py-2 font-label text-label-md text-on-surface transition-colors duration-state-change hover:bg-surface-container disabled:opacity-60"
                >
                  <Save size={16} className="text-primary" aria-hidden="true" />
                  <span>Cập nhật hồ sơ</span>
                </button>
              </div>
            </form>
          </article>
        </div>

        <div className="lg:col-span-5">
          <article className="flex flex-col gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg">
            <header className="flex items-center justify-between gap-gutter-sm">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md ${
                  isVerified
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-primary-soft text-primary'
                }`}
              >
                {isVerified ? (
                  <MailCheck size={24} aria-hidden="true" />
                ) : (
                  <MailWarning size={24} aria-hidden="true" />
                )}
              </span>
              {user.isVerified !== null && (
                <span
                  className={`rounded-full px-3 py-1 font-label text-label-md ${
                    isVerified
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  {isVerified ? 'Đã xác thực OTP' : 'Chưa xác thực OTP'}
                </span>
              )}
            </header>

            <div className="flex flex-col gap-1">
              <h3 className="font-headline text-title-lg text-on-surface">
                Xác thực Email qua OTP
              </h3>
              <p className="font-body text-body-md text-on-surface-variant">
                {isVerified
                  ? 'Email của bạn đã được xác thực. Bạn đủ điều kiện đặt lịch trực tuyến tại tất cả bệnh viện đối tác.'
                  : 'Tài khoản cần xác thực OTP để đặt lịch khám trực tuyến tại các bệnh viện đối tác.'}
              </p>
            </div>

            {!isVerified && user.isVerified !== null && (
              <div className="flex flex-col gap-gutter-sm">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleSendOtp()}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-outline-variant bg-surface-container-low px-gutter-md py-2 font-label text-label-md text-on-surface hover:bg-surface-container disabled:opacity-60"
                >
                  <Send size={16} className="text-primary" aria-hidden="true" />
                  <span>Gửi mã OTP tới email</span>
                </button>

                <form onSubmit={handleVerifyOtp} className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.currentTarget.value)}
                    placeholder="Nhập mã OTP 6 số"
                    className="min-w-0 flex-1 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 font-mono text-mono-md focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-gutter-md py-2 font-label text-label-md text-on-primary hover:bg-primary-container disabled:opacity-60"
                  >
                    <ShieldCheck size={16} aria-hidden="true" />
                    <span>Xác thực</span>
                  </button>
                </form>
              </div>
            )}

            {otpNotice && (
              <p
                role="status"
                className={`rounded-md px-3 py-2 font-body text-body-sm ${
                  otpNotice.type === 'success'
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-error-container text-on-error-container'
                }`}
              >
                {otpNotice.text}
              </p>
            )}
          </article>
        </div>
      </div>
    </section>
  );
}
