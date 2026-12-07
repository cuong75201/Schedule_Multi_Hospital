import {
  ArrowLeft,
  AtSign,
  BriefcaseMedical,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  RotateCcwKey,
  User,
  UserPlus,
} from 'lucide-react';
import { useState, type SubmitEventHandler } from 'react';
import { Link, useNavigate } from 'react-router';
import useCallApi from '@/hook/useCallApi';
import { registerAccount } from '@/service/AuthService';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { execute, loading } = useCallApi({ showErrorToast: false });

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [notice, setNotice] = useState('');

  const handleSubmit: SubmitEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedUsername = username.trim();
    const normalizedPhone = phone.replace(/\s+/g, '');
    const trimmedEmail = email.trim();

    if (!trimmedName || !trimmedUsername || !normalizedPhone || !trimmedEmail) {
      setNotice('Vui lòng điền đầy đủ thông tin bắt buộc.');
      return;
    }
    if (password.length < 6 || password.length > 20) {
      setNotice('Mật khẩu phải có từ 6 đến 20 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setNotice('Mật khẩu xác nhận không khớp.');
      return;
    }

    setNotice('');
    const response = await execute(() =>
      registerAccount({
        fullName: trimmedName,
        username: trimmedUsername,
        password,
        confirmPassword,
        patientInfo: {
          phone: normalizedPhone,
          email: trimmedEmail,
        },
      }),
    );
    if (!response) return;

    if ('failed' in response) {
      if (response.status_code === 1001) {
        setNotice(
          'Tên đăng nhập, số điện thoại hoặc email đã được sử dụng. Vui lòng kiểm tra lại hoặc đăng nhập.',
        );
        return;
      }
      if (response.status_code === 1003) {
        setNotice('Mật khẩu xác nhận không khớp.');
        return;
      }
      if (response.status_code === 0) {
        setNotice('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
        return;
      }
      if (Array.isArray(response.result)) {
        const messages = response.result
          .map((item) =>
            typeof item === 'object' && item !== null && 'message' in item && typeof item.message === 'string'
              ? item.message
              : '',
          )
          .filter(Boolean);
        if (messages.length > 0) {
          setNotice(messages.join(' • '));
          return;
        }
      }
      setNotice(response.message ?? 'Không thể tạo tài khoản.');
      return;
    }

    void navigate('/login', { state: { registered: true } });
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface font-body text-on-surface">
      <header className="border-b border-outline-variant bg-surface-container-lowest">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-gutter-md px-page-margin">
          <Link
            to="/"
            className="flex items-center gap-gutter-sm rounded-md no-underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary text-on-primary">
              <BriefcaseMedical size={20} aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <span className="font-headline text-title-lg leading-none text-on-surface">
                CarePath
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Nền tảng kết nối đặt lịch đa bệnh viện
              </span>
            </span>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-label text-label-lg text-primary no-underline hover:underline"
          >
            <ArrowLeft size={18} aria-hidden="true" />
            <span>Quay lại trang chủ</span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-page-margin py-section-lg">
        <div className="flex w-full max-w-[460px] flex-col gap-gutter-lg">
          <article className="flex flex-col gap-gutter-lg rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-xl">
            <header className="flex flex-col gap-1">
              <h1 className="font-headline text-headline-md text-on-surface">
                Đăng ký tài khoản
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                Tạo tài khoản CarePath để đặt lịch khám nhanh, lưu hồ sơ và nhận mã check-in tự động.
              </p>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Họ và tên
                </span>
                <div className="relative flex items-center">
                  <User
                    size={20}
                    className="pointer-events-none absolute left-3 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(event) => setFullName(event.currentTarget.value)}
                    placeholder="Ví dụ: Nguyễn Văn An"
                    className="w-full rounded-md border border-outline-variant bg-surface-container-lowest py-2.5 pr-gutter-md pl-10 font-body text-body-md text-on-surface transition-colors duration-state-change placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Tên đăng nhập
                </span>
                <div className="relative flex items-center">
                  <AtSign
                    size={20}
                    className="pointer-events-none absolute left-3 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-username"
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(event) => setUsername(event.currentTarget.value)}
                    placeholder="Ví dụ: nguyenvanan"
                    className="w-full rounded-md border border-outline-variant bg-surface-container-lowest py-2.5 pr-gutter-md pl-10 font-body text-body-md text-on-surface transition-colors duration-state-change placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Số điện thoại
                </span>
                <div className="relative flex items-center">
                  <Phone
                    size={20}
                    className="pointer-events-none absolute left-3 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.currentTarget.value)}
                    placeholder="0912 345 678"
                    className="w-full rounded-md border border-outline-variant bg-surface-container-lowest py-2.5 pr-gutter-md pl-10 font-body text-body-md text-on-surface transition-colors duration-state-change placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Email
                </span>
                <div className="relative flex items-center">
                  <Mail
                    size={20}
                    className="pointer-events-none absolute left-3 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.currentTarget.value)}
                    placeholder="email@carepath.vn"
                    className="w-full rounded-md border border-outline-variant bg-surface-container-lowest py-2.5 pr-gutter-md pl-10 font-body text-body-md text-on-surface transition-colors duration-state-change placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Mật khẩu
                </span>
                <div className="relative flex items-center">
                  <Lock
                    size={20}
                    className="pointer-events-none absolute left-3 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    minLength={6}
                    maxLength={20}
                    value={password}
                    onChange={(event) => setPassword(event.currentTarget.value)}
                    placeholder="Từ 6 đến 20 ký tự"
                    className="w-full rounded-md border border-outline-variant bg-surface-container-lowest py-2.5 pr-11 pl-10 font-body text-body-md text-on-surface transition-colors duration-state-change placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 rounded-md p-1 text-on-surface-variant hover:text-on-surface focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  >
                    {showPassword ? (
                      <EyeOff size={20} aria-hidden="true" />
                    ) : (
                      <Eye size={20} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Xác nhận mật khẩu
                </span>
                <div className="relative flex items-center">
                  <RotateCcwKey
                    size={20}
                    className="pointer-events-none absolute left-3 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.currentTarget.value)}
                    placeholder="Nhập lại mật khẩu"
                    className="w-full rounded-md border border-outline-variant bg-surface-container-lowest py-2.5 pr-11 pl-10 font-body text-body-md text-on-surface transition-colors duration-state-change placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Ẩn xác nhận mật khẩu' : 'Hiện xác nhận mật khẩu'}
                    className="absolute right-2.5 rounded-md p-1 text-on-surface-variant hover:text-on-surface focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={20} aria-hidden="true" />
                    ) : (
                      <Eye size={20} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>

              {notice && (
                <p
                  role="alert"
                  className="rounded-md bg-error-container px-3 py-2 font-body text-body-sm text-on-error-container"
                >
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-gutter-sm rounded-md bg-primary px-gutter-lg py-3 font-label text-label-lg text-on-primary transition-colors duration-state-change enabled:hover:bg-primary-container focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                <UserPlus size={20} aria-hidden="true" />
                <span>{loading ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}</span>
              </button>
            </form>

            <div className="flex items-center gap-gutter-sm">
              <span className="h-px flex-1 bg-outline-variant" />
              <span className="font-body text-body-sm text-on-surface-variant">hoặc</span>
              <span className="h-px flex-1 bg-outline-variant" />
            </div>

            <button
              type="button"
              onClick={() =>
                setNotice('Đăng ký bằng Google hiện chưa được hỗ trợ.')
              }
              className="inline-flex w-full items-center justify-center gap-gutter-sm rounded-md border border-outline-variant bg-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-on-surface transition-colors duration-state-change hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              <span>Đăng ký bằng Google</span>
            </button>

            <p className="text-center font-body text-body-sm text-on-surface-variant">
              Đã có tài khoản CarePath?
              <Link
                to="/login"
                className="ml-1 font-label text-label-md text-primary no-underline hover:underline"
              >
                Đăng nhập
              </Link>
            </p>
          </article>
        </div>
      </main>

      <footer className="border-t border-outline-variant bg-surface-container-lowest py-gutter-md">
        <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-gutter-sm px-page-margin font-body text-body-sm text-on-surface-variant sm:flex-row">
          <span>CarePath · Hệ thống đặt lịch &amp; điều phối bệnh viện</span>
          <span>Múi giờ: Asia/Ho_Chi_Minh · Hỗ trợ: 1900 1234</span>
        </div>
      </footer>
    </div>
  );
}
