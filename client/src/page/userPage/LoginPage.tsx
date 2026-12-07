import { ArrowLeft, BriefcaseMedical, Eye, EyeOff, Lock, LogIn, User } from 'lucide-react';
import { useState, type SubmitEventHandler } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '@/context/Auth.context';
import useCallApi from '@/hook/useCallApi';
import { tokenStorage } from '@/libs/api';
import { loginAccount } from '@/service/AuthService';

export default function LoginPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { refreshUser } = useAuth();
  const registered = !!(state as { registered?: boolean } | null)?.registered;
  const { execute, loading } = useCallApi({ showErrorToast: false });

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState('');

  const handleSubmit: SubmitEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      setNotice('Vui lòng nhập tên đăng nhập và mật khẩu.');
      return;
    }

    setNotice('');
    const response = await execute(() => loginAccount({ username: trimmedUsername, password }));
    if (!response) return;

    if ('failed' in response) {
      if (response.status_code === 1004 || response.status_code === 1005) {
        setNotice('Tên đăng nhập hoặc mật khẩu không đúng.');
        return;
      }
      if (response.status_code === 0) {
        setNotice('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
        return;
      }
      setNotice(response.message ?? 'Tên đăng nhập hoặc mật khẩu không đúng.');
      return;
    }

    if (response.result?.authenticated && response.result.token) {
      tokenStorage.set(response.result.token);
      await refreshUser();
      void navigate('/portal');
      return;
    }

    setNotice('Không thể xác thực tài khoản.');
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
                Đăng nhập CarePath
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                Truy cập CarePath để quản lý lịch hẹn, mã check-in và hồ sơ khám bệnh.
              </p>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Tên đăng nhập
                </span>
                <div className="relative flex items-center">
                  <User
                    size={20}
                    className="pointer-events-none absolute left-3 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(event) => setUsername(event.currentTarget.value)}
                    placeholder="Nhập tên đăng nhập"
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
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.currentTarget.value)}
                    placeholder="Nhập mật khẩu của bạn"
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

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setNotice('Tính năng khôi phục mật khẩu hiện chưa khả dụng.')
                  }
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Quên mật khẩu?
                </button>
              </div>

              {registered && !notice && (
                <p
                  role="status"
                  className="rounded-md bg-success-container px-3 py-2 font-body text-body-sm text-on-success-container"
                >
                  Đăng ký tài khoản thành công. Hãy đăng nhập để tiếp tục.
                </p>
              )}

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
                <LogIn size={20} aria-hidden="true" />
                <span>{loading ? 'Đang đăng nhập…' : 'Đăng nhập'}</span>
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
                setNotice('Đăng nhập bằng Google hiện chưa được hỗ trợ.')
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
              <span>Đăng nhập bằng Google</span>
            </button>

            <p className="text-center font-body text-body-sm text-on-surface-variant">
              Chưa có tài khoản CarePath?
              <Link
                to="/register"
                className="ml-1 font-label text-label-md text-primary no-underline hover:underline"
              >
                Đăng ký tài khoản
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
