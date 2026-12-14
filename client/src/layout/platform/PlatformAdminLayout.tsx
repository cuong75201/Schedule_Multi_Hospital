import {
  Banknote,
  BriefcaseMedical,
  Building2,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Percent,
  ReceiptText,
  ShieldCheck,
  UserCog,
  Wallet,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router';
import Loading from '@/components/fallback/Loading';
import { AdminNavPopup } from '@/components/ui/AdminNavPopup';
import { useAuth } from '@/context/Auth.context';

const links = [
  { to: '/platform-admin', label: 'Tổng quan Nền tảng', icon: LayoutDashboard, end: true },
  { to: '/platform-admin/hospitals', label: 'Mạng lưới Bệnh viện', icon: Building2, end: false },
  { to: '/platform-admin/accounts', label: 'Tài khoản Hệ thống', icon: UserCog, end: false },
  { to: '/platform-admin/payments', label: 'Thanh toán Bệnh nhân', icon: CreditCard, end: false },
  { to: '/platform-admin/wallets', label: 'Ví & Giao dịch', icon: Wallet, end: false },
  { to: '/platform-admin/withdrawals', label: 'Duyệt rút tiền', icon: Banknote, end: false },
  { to: '/platform-admin/fee-tiers', label: 'Cấu hình phí', icon: Percent, end: false },
  { to: '/platform-admin/invoices', label: 'Hóa đơn phí tháng', icon: ReceiptText, end: false },
];

export default function PlatformAdminLayout() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  if (loading) return <Loading />;
  if (!user || user.accountType !== 'SUPERADMIN') return <Navigate to="/platform-admin/login" replace />;

  const initials = (user.username || 'SA').slice(0, 2).toUpperCase();

  return (
    <div className="flex min-h-screen flex-col bg-surface font-body text-on-surface">
      {/* Top SuperAdmin Header */}
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface-container-lowest">
        <div className="flex h-16 w-full items-center justify-between gap-gutter-md px-page-margin">
          <div className="flex items-center gap-gutter-sm md:gap-gutter-md">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở danh mục chức năng"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <Link
              to="/"
              className="flex items-center gap-gutter-sm rounded-[6px] no-underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-primary text-on-primary">
                <BriefcaseMedical size={20} aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="font-headline text-title-lg leading-none text-on-surface">
                  CarePath
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Quản trị Nền tảng
                </span>
              </span>
            </Link>

            <span className="hidden h-6 w-px bg-outline-variant md:inline-block" />

            <span className="hidden items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 font-mono text-mono-sm text-on-primary-soft md:inline-flex">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>SUPERADMIN</span>
            </span>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <div className="hidden items-center gap-2 pr-2 sm:flex">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary font-headline text-label-md text-on-primary">
                {initials}
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-md leading-tight text-on-surface">
                  {user.username}
                </span>
                <span className="font-mono text-label-sm leading-tight text-primary">
                  SUPERADMIN
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                logout();
                void navigate('/platform-admin/login', { replace: true });
              }}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border border-outline-variant bg-surface-container-low px-3.5 font-label text-label-md text-on-surface transition-colors duration-state-change hover:bg-surface-container"
            >
              <LogOut size={16} className="text-on-surface-variant" aria-hidden="true" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace: Sidebar + Content */}
      <div className="flex w-full flex-1 flex-col lg:flex-row">
        <aside className="hidden shrink-0 flex-col justify-between gap-gutter-lg border-r border-outline-variant bg-surface-container-lowest p-gutter-md lg:flex lg:w-64">
          <nav aria-label="Menu Super Admin" className="flex flex-col gap-1">
            {links.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex shrink-0 items-center gap-2.5 rounded-[6px] px-3 py-2.5 text-left font-label text-label-md no-underline transition-colors duration-state-change ${
                    isActive
                      ? 'bg-primary-soft text-on-primary-soft'
                      : 'bg-transparent text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                  }`
                }
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="hidden flex-col gap-1.5 rounded-[8px] border border-outline-variant bg-surface-container-low p-gutter-md lg:flex">
            <span className="font-label text-label-sm text-on-surface-variant">
              Hệ thống CarePath
            </span>
            <span className="font-headline text-title-md text-on-surface">
              Nền tảng Đa bệnh viện
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              Múi giờ: Asia/Ho_Chi_Minh
            </span>
          </div>
        </aside>

        <AdminNavPopup
          open={mobileMenuOpen}
          onClose={closeMobileMenu}
          title="Danh mục chức năng"
          subtitle="Quản trị Nền tảng"
          ariaLabel="Menu Super Admin"
          items={links}
          footer={
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Hệ thống CarePath
              </span>
              <span className="font-headline text-title-md text-on-surface">
                Nền tảng Đa bệnh viện
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Múi giờ: Asia/Ho_Chi_Minh
              </span>
            </div>
          }
        />

        <main className="min-w-0 flex-1 overflow-x-auto p-page-margin">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
