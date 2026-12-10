import { Banknote, Building2, CreditCard, LayoutDashboard, LogOut, Percent, ReceiptText, UserCog, Wallet } from 'lucide-react';
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router';
import Loading from '@/components/fallback/Loading';
import { useAuth } from '@/context/Auth.context';

const links = [
  { to: '/platform-admin', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/platform-admin/hospitals', label: 'Bệnh viện', icon: Building2, end: false },
  { to: '/platform-admin/accounts', label: 'Tài khoản', icon: UserCog, end: false },
  { to: '/platform-admin/payments', label: 'Thanh toán bệnh nhân', icon: CreditCard, end: false },
  { to: '/platform-admin/wallets', label: 'Ví & giao dịch', icon: Wallet, end: false },
  { to: '/platform-admin/withdrawals', label: 'Yêu cầu rút tiền', icon: Banknote, end: false },
  { to: '/platform-admin/fee-tiers', label: 'Cấu hình phí', icon: Percent, end: false },
  { to: '/platform-admin/invoices', label: 'Hóa đơn phí tháng', icon: ReceiptText, end: false },
];

export default function PlatformAdminLayout() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  if (loading) return <Loading />;
  if (!user || user.accountType !== 'SUPERADMIN') return <Navigate to="/platform-admin/login" replace />;

  return (
    <div className="flex min-h-screen bg-surface font-body text-on-surface">
      <aside className="flex w-60 shrink-0 flex-col gap-gutter-md border-r border-outline-variant bg-surface-container-lowest p-gutter-md">
        <div className="flex flex-col">
          <span className="font-headline text-title-lg text-primary">CarePath</span>
          <span className="font-label text-label-sm text-on-surface-variant">Quản trị nền tảng</span>
        </div>
        <nav className="flex flex-col gap-1" aria-label="Điều hướng quản trị nền tảng">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-md px-3 py-2 font-label text-label-md no-underline ${
                  isActive ? 'bg-primary text-on-primary' : 'text-on-surface hover:bg-surface-container'
                }`
              }
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-2 border-t border-surface-container pt-gutter-sm">
          <span className="font-mono text-mono-sm text-on-surface-variant break-all">{user.username}</span>
          <button
            type="button"
            onClick={() => {
              logout();
              void navigate('/platform-admin/login', { replace: true });
            }}
            className="inline-flex items-center gap-2 rounded-md px-3 py-2 font-label text-label-md text-on-surface hover:bg-surface-container"
          >
            <LogOut size={18} aria-hidden="true" />
            Đăng xuất
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-x-auto p-gutter-lg">
        <Outlet />
      </main>
    </div>
  );
}
