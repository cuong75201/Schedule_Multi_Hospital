import {
  BriefcaseMedical,
  Building2,
  CalendarClock,
  ClipboardList,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useNavigate, useOutletContext, useParams } from 'react-router';
import Loading from '@/components/fallback/Loading';
import { AdminNavPopup } from '@/components/ui/AdminNavPopup';
import { useAuth } from '@/context/Auth.context';
import useCallApi from '@/hook/useCallApi';
import type { HospitalRoleResponse } from '@/response/AuthResponse';
import type { Hospital } from '@/response/HospitalResponse';
import { getHospitalById } from '@/service/TenantService';

export type AdminOutletContext = {
  hospitalId: string;
  hospital: Hospital | null;
  role: HospitalRoleResponse['role'];
  hospitalLoading: boolean;
  onHospitalUpdated: (hospital: Hospital) => void;
};

export function useAdminContext() {
  return useOutletContext<AdminOutletContext>();
}

const ADMIN_NAV_ITEMS = [
  { to: '', label: 'Điều phối & Hàng đợi', icon: LayoutDashboard, end: true },
  { to: 'hospital', label: 'Bệnh viện & Khoa', icon: Building2, end: false },
  { to: 'services', label: 'Dịch vụ & Bảng giá', icon: ClipboardList, end: false },
  { to: 'policies', label: 'Chính sách tiếp nhận', icon: ShieldCheck, end: false },
  { to: 'staff', label: 'Nhân sự & Bác sĩ', icon: Users, end: false },
  { to: 'schedules', label: 'Lịch trực & Khung giờ', icon: CalendarClock, end: false },
  { to: 'finance', label: 'Tài chính & Ví', icon: Wallet, end: false },
  { to: 'audit', label: 'Kiểm toán & Thông báo', icon: History, end: false },
] as const;

const STATUS_BADGE_CLASS: Record<Hospital['status'], string> = {
  ACTIVE: 'bg-success-container text-on-success-container',
  INACTIVE: 'bg-surface-container text-on-surface-variant',
  SUSPENDED: 'bg-error-container text-on-error-container',
};

function getInitials(username: string): string {
  const cleaned = username.trim();
  if (!cleaned) return 'AD';
  const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export default function AdminLayout() {
  const { user, loading: authLoading, logout } = useAuth();
  const { hospitalId } = useParams<{ hospitalId: string }>();
  const navigate = useNavigate();
  const { execute } = useCallApi({ showErrorToast: false });
  const executeRef = useRef(execute);
  executeRef.current = execute;

  const [hospital, setHospital] = useState<Hospital | null>(null);
  const [hospitalLoading, setHospitalLoading] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  const matchedRole = user?.hospitalRole.find((item) => item.hospitalId === hospitalId);
  const activeHospitalId = matchedRole?.hospitalId ?? '';

  useEffect(() => {
    if (!activeHospitalId) return;
    const controller = new AbortController();
    setHospitalLoading(true);
    executeRef.current(() => getHospitalById(activeHospitalId, controller.signal), controller.signal)
      .then((res) => {
        if (res && !('failed' in res) && res.result) {
          setHospital(res.result);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setHospitalLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeHospitalId]);

  if (authLoading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.hospitalRole.length === 0) return <Navigate to="/portal" replace />;
  if (!matchedRole) return <Navigate to="/hospital-portal" replace />;
  if (matchedRole.role === 'STAFF') {
    return <Navigate to={`/hospital-staff/${encodeURIComponent(activeHospitalId)}`} replace />;
  }

  const hospitalCode = hospital?.code ?? 'BV';
  const hospitalName = hospital?.name ?? matchedRole.hospitalName;
  const hospitalStatus = hospital?.status ?? 'ACTIVE';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="bg-surface text-on-surface font-body min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant">
        <div className="w-full px-page-margin h-16 flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm md:gap-gutter-md min-w-0">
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
              to="/hospital-portal"
              className="flex items-center gap-gutter-sm no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-[6px]"
            >
              <span className="w-9 h-9 rounded-[6px] bg-primary text-on-primary flex items-center justify-center shrink-0">
                <BriefcaseMedical size={20} aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="font-headline text-title-lg text-on-surface leading-none">CarePath</span>
                <span className="font-body text-body-sm text-on-surface-variant">Cổng Quản trị Bệnh viện</span>
              </span>
            </Link>

            <span className="hidden md:inline-block h-6 w-px bg-outline-variant" />

            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-[8px] bg-surface-container-low border border-outline-variant min-w-0">
              <span className="font-mono text-mono-sm px-2 py-0.5 rounded bg-primary-soft text-on-primary-soft shrink-0">
                {hospitalCode}
              </span>
              <span className="font-label text-label-md text-on-surface truncate">{hospitalName}</span>
              <span
                className={`px-2 py-0.5 rounded-full font-label text-label-sm shrink-0 ${STATUS_BADGE_CLASS[hospitalStatus]}`}
              >
                {hospitalStatus}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <div className="hidden sm:flex items-center gap-2 pr-2">
              <span className="w-8 h-8 rounded-full bg-primary-soft text-on-primary-soft font-headline text-label-md flex items-center justify-center shrink-0">
                {getInitials(user.username)}
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface leading-tight">{user.username}</span>
                <span className="font-mono text-label-sm text-primary leading-tight">
                  {matchedRole.role} · {hospitalCode}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap px-3.5 rounded-[6px] bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container transition-colors duration-state-change cursor-pointer"
            >
              <LogOut size={16} className="text-on-surface-variant" aria-hidden="true" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row w-full">
        <aside className="hidden lg:flex lg:w-64 shrink-0 bg-surface-container-lowest lg:border-r border-outline-variant p-gutter-md flex-col justify-between gap-gutter-lg">
          <nav aria-label="Menu quản trị bệnh viện" className="flex flex-col gap-1">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.label}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2.5 rounded-[6px] font-label text-label-md shrink-0 text-left no-underline transition-colors duration-state-change ${
                      isActive
                        ? 'bg-primary-soft text-on-primary-soft'
                        : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                    }`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="hidden lg:flex flex-col gap-2 p-3 rounded-[8px] bg-surface-container-low border border-outline-variant">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">Cơ sở đang vận hành</span>
            <p className="font-label text-label-md text-on-surface">{hospitalName}</p>
            <p className="font-body text-body-sm text-on-surface-variant">
              {hospital?.address ?? 'Chưa cập nhật địa chỉ'}
            </p>
            <span className="font-mono text-mono-sm text-on-surface-variant">
              Múi giờ: {hospital?.timezone ?? 'Asia/Ho_Chi_Minh'}
            </span>
          </div>
        </aside>

        <AdminNavPopup
          open={mobileMenuOpen}
          onClose={closeMobileMenu}
          title="Danh mục chức năng"
          subtitle={hospitalName}
          ariaLabel="Menu quản trị bệnh viện"
          items={ADMIN_NAV_ITEMS}
          footer={
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">
                Cơ sở đang vận hành
              </span>
              <p className="font-label text-label-md text-on-surface">{hospitalName}</p>
              <p className="font-body text-body-sm text-on-surface-variant">
                {hospital?.address ?? 'Chưa cập nhật địa chỉ'}
              </p>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                Múi giờ: {hospital?.timezone ?? 'Asia/Ho_Chi_Minh'}
              </span>
            </div>
          }
        />

        <main className="flex-1 p-page-margin flex flex-col gap-gutter-lg min-w-0">
          <Outlet
            context={
              {
                hospitalId: activeHospitalId,
                hospital,
                role: matchedRole.role,
                hospitalLoading,
                onHospitalUpdated: setHospital,
              } satisfies AdminOutletContext
            }
          />
        </main>
      </div>

      <footer className="bg-surface-container-lowest border-t border-outline-variant py-gutter-md">
        <div className="w-full px-page-margin flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-body text-body-sm text-on-surface-variant">
            CarePath Hospital Admin Portal · Multi-tenant Tenant Scope
          </span>
          <span className="font-mono text-mono-sm text-on-surface-variant">
            {hospitalCode} · {activeHospitalId}
          </span>
        </div>
      </footer>
    </div>
  );
}
