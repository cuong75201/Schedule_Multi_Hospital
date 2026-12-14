import { LogIn } from 'lucide-react';
import { useState, type SubmitEventHandler } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useAuth } from '@/context/Auth.context';
import useCallApi from '@/hook/useCallApi';
import { tokenStorage } from '@/libs/api';
import { loginAdmin } from '@/service/AuthService';

export default function PlatformLoginPage() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { execute, loading } = useCallApi({ showErrorToast: false });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');

  if (user?.accountType === 'SUPERADMIN') return <Navigate to="/platform-admin" replace />;

  const handleSubmit: SubmitEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    setNotice('');
    const res = await execute(() => loginAdmin({ username: username.trim(), password }));
    if (!res) return;
    if ('failed' in res || !res.result?.token) {
      setNotice('Tên đăng nhập hoặc mật khẩu không đúng.');
      return;
    }
    tokenStorage.set(res.result.token);
    const me = await refreshUser();
    if (me?.accountType !== 'SUPERADMIN') {
      tokenStorage.remove();
      setNotice('Tài khoản không có quyền quản trị nền tảng.');
      return;
    }
    void navigate('/platform-admin', { replace: true });
  };

  const input =
    'w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none';

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-page-margin">
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-[420px] flex-col gap-gutter-md rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-lg"
      >
        <div>
          <h1 className="font-headline text-headline-md text-on-surface">Quản trị nền tảng</h1>
          <p className="font-body text-body-sm text-on-surface-variant">Đăng nhập tài khoản Super Admin CarePath.</p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="font-label text-label-md text-on-surface">Tên đăng nhập</span>
          <input className={input} required autoComplete="username" value={username} onChange={(e) => setUsername(e.currentTarget.value)} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-label text-label-md text-on-surface">Mật khẩu</span>
          <input className={input} type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.currentTarget.value)} />
        </label>
        {notice && (
          <p role="alert" className="rounded-[6px] bg-error-container px-3 py-2 font-body text-body-sm text-on-error-container">
            {notice}
          </p>
        )}
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-[6px] bg-primary px-4 h-10 font-label text-label-lg text-on-primary hover:bg-primary-container disabled:opacity-60 whitespace-nowrap"
        >
          <LogIn size={20} aria-hidden="true" />
          {loading ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>
    </main>
  );
}
