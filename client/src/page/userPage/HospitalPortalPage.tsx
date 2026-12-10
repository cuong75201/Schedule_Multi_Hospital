import { ArrowLeft, Building2, Shield } from 'lucide-react';
import { Link, Navigate } from 'react-router';
import Loading from '@/components/fallback/Loading';
import { useAuth } from '@/context/Auth.context';

export default function HospitalPortalPage() {
  const { user, loading: authLoading } = useAuth();

  if (authLoading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.hospitalRole.length === 0) return <Navigate to="/portal" replace />;

  return (
    <main id="top" className="flex-1 bg-surface py-section">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-gutter-lg px-page-margin">
        <div className="flex flex-col gap-gutter-xs">
          <Link
            to="/portal"
            className="inline-flex items-center gap-1.5 self-start font-label text-label-md text-primary no-underline hover:underline"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Về Cổng bệnh nhân</span>
          </Link>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Cổng bệnh viện
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Tài khoản <strong className="font-mono text-on-surface">{user.username}</strong> được phân quyền quản trị và điều phối tại các cơ sở sau.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2">
          {user.hospitalRole.map((item) => (
            <article
              key={`${item.hospitalId}:${item.role}`}
              className="flex flex-col justify-between gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg"
            >
              <div className="flex items-start justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                    <Building2 size={20} aria-hidden="true" />
                  </span>
                  <div className="flex flex-col">
                    <h2 className="font-headline text-title-lg text-on-surface">
                      {item.hospitalName}
                    </h2>
                    <span className="font-mono text-mono-sm text-on-surface-variant break-all">
                      {item.hospitalId}
                    </span>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1 font-label text-label-md text-on-primary-soft">
                  <Shield size={14} aria-hidden="true" />
                  <span>{item.role}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm border-t border-surface-container pt-gutter-sm">
                <Link
                  to={
                    item.role === 'STAFF'
                      ? `/hospital-staff/${encodeURIComponent(item.hospitalId)}`
                      : `/hospital-admin/${encodeURIComponent(item.hospitalId)}`
                  }
                  className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-gutter-md font-label text-label-md text-on-primary no-underline hover:bg-primary-container"
                >
                  {item.role === 'STAFF' ? 'Vào cổng Nhân viên' : 'Vào cổng Quản trị'}
                </Link>
                {item.role === 'ADMIN' && (
                  <Link
                    to={`/hospital-staff/${encodeURIComponent(item.hospitalId)}`}
                    className="inline-flex h-10 items-center justify-center rounded-md border border-outline-variant bg-surface-container-low px-gutter-md font-label text-label-md text-on-surface no-underline hover:bg-surface-container"
                  >
                    Xem cổng Nhân viên
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
