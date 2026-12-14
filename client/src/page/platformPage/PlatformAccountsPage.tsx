import { Lock, Plus, Search, ShieldCheck, UserCheck, Users, X } from 'lucide-react';
import { useMemo, useState, type SubmitEventHandler } from 'react';
import {
  Notice,
  formatDateTime,
  inputClass,
  primaryButton,
  smallButton,
  useAction,
  useLoad,
} from '@/components/platform/common';
import { useAuth } from '@/context/Auth.context';
import type { AdminAccount, UserRow } from '@/response/PlatformAdminResponse';
import {
  createAdminAccount,
  getAdminAccounts,
  getPlatformUsers,
  setAdminStatus,
  setUserStatus,
} from '@/service/PlatformAdminService';

type AccountTab = 'admins' | 'users';
type StatusFilter = 'ALL' | 'ACTIVE' | 'SUSPENDED';

function getInitials(name: string | null | undefined, fallback: string): string {
  const src = (name && name.trim()) || fallback;
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export default function PlatformAccountsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<AccountTab>('admins');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  // Users search & pagination
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const [page, setPage] = useState(0);

  // Admin search
  const [adminQuery, setAdminQuery] = useState('');

  // Load both admins and users summary/data
  const adminsRes = useLoad((s) => getAdminAccounts(s), 'admins');
  const usersRes = useLoad((s) => getPlatformUsers(applied, page, s), `u:${applied}:${page}`);

  const reloadActive = () => {
    adminsRes.reload();
    usersRes.reload();
  };

  const { run, loading, message } = useAction(reloadActive);

  // Create Super Admin modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const submitCreate: SubmitEventHandler<HTMLFormElement> = async (e) => {
    e.preventDefault();
    const ok = await run(
      () => createAdminAccount({ ...form, email: form.email.trim() || undefined }),
      'Đã tạo tài khoản Super Admin.',
    );
    if (ok) {
      setForm({ fullName: '', username: '', email: '', password: '', confirmPassword: '' });
      setShowCreateModal(false);
    }
  };

  const setField = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.currentTarget.value });

  const adminRows: AdminAccount[] = adminsRes.data ?? [];
  const userRows: UserRow[] = usersRes.data?.items ?? [];
  const totalUsers = usersRes.data?.totalElements ?? 0;

  const filteredAdmins = useMemo(() => {
    const keyword = adminQuery.trim().toLowerCase();
    return adminRows.filter((a) => {
      const matchStatus = statusFilter === 'ALL' || a.status === statusFilter;
      const matchQuery =
        !keyword ||
        a.username.toLowerCase().includes(keyword) ||
        a.fullName.toLowerCase().includes(keyword) ||
        (a.email ?? '').toLowerCase().includes(keyword);
      return matchStatus && matchQuery;
    });
  }, [adminRows, adminQuery, statusFilter]);

  const filteredUsers = useMemo(() => {
    if (statusFilter === 'ALL') return userRows;
    return userRows.filter((u) => u.status === statusFilter);
  }, [userRows, statusFilter]);

  const lockedCount = useMemo(() => {
    const lockedAdmins = adminRows.filter((a) => a.status === 'SUSPENDED').length;
    const lockedUsers = userRows.filter((u) => u.status === 'SUSPENDED').length;
    return lockedAdmins + lockedUsers;
  }, [adminRows, userRows]);

  const handleSearchSubmit: SubmitEventHandler<HTMLFormElement> = (e) => {
    e.preventDefault();
    if (tab === 'users') {
      setPage(0);
      setApplied(q.trim());
    } else {
      setAdminQuery(q);
    }
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Page Header + Primary Action */}
      <div className="flex flex-col justify-between gap-gutter-md sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-md text-on-surface text-balance">
            Quản lý Tài khoản Hệ thống
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant text-pretty">
            Kiểm soát tài khoản Super Admin và người dùng toàn nền tảng. Nhân sự bệnh viện (Admin/Staff) quản lý tại Mạng lưới Bệnh viện → Nhân sự.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 self-start rounded-[6px] bg-primary px-3.5 h-9 font-label text-label-md text-on-primary transition-colors duration-state-change hover:bg-primary-container sm:self-auto whitespace-nowrap"
        >
          <Plus size={18} aria-hidden="true" />
          <span>Tạo Super Admin</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <section
        aria-label="Thống kê tài khoản hệ thống"
        className="grid grid-cols-1 items-stretch gap-gutter-md sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="flex h-full flex-col justify-between gap-2 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Tổng tài khoản</span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-primary-soft text-on-primary-soft">
              <Users size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {adminRows.length + totalUsers}
            </span>
            <span className="rounded-full bg-success-container px-2 py-0.5 font-label text-label-sm text-on-success-container tabular-nums">
              {adminRows.length} SA · {totalUsers} User
            </span>
          </div>
        </div>

        <div className="flex h-full flex-col justify-between gap-2 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Super Admin</span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-secondary-container text-on-secondary-container">
              <ShieldCheck size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-md text-primary tabular-nums">
              {adminRows.length}
            </span>
            <span className="rounded-full bg-primary-soft px-2 py-0.5 font-label text-label-sm text-on-primary-soft">
              SUPERADMIN
            </span>
          </div>
        </div>

        <div className="flex h-full flex-col justify-between gap-2 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Người dùng (Bệnh nhân)</span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-success-container text-on-success-container">
              <UserCheck size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {totalUsers}
            </span>
            <span className="rounded-full bg-success-container px-2 py-0.5 font-label text-label-sm text-on-success-container">
              USER
            </span>
          </div>
        </div>

        <div className="flex h-full flex-col justify-between gap-2 rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-md">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">Tài khoản bị khóa</span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-error-container text-on-error-container">
              <Lock size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-md text-error tabular-nums">
              {lockedCount}
            </span>
            <span className="rounded-full bg-warning-container px-2 py-0.5 font-label text-label-sm text-on-warning-container">
              SUSPENDED
            </span>
          </div>
        </div>
      </section>

      {!showCreateModal && <Notice message={message} />}

      {/* Accounts Table Card */}
      <section className="flex flex-col overflow-hidden rounded-[8px] border border-outline-variant bg-surface-container-lowest">
        {/* Filter Bar */}
        <div className="flex flex-col justify-between gap-gutter-md border-b border-surface-container p-gutter-md lg:flex-row lg:items-center">
          {/* Role Tabs */}
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Loại tài khoản">
            {(
              [
                ['admins', `Super Admin (${adminRows.length})`],
                ['users', `Người dùng (${totalUsers})`],
              ] as const
            ).map(([key, label]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setTab(key);
                    setStatusFilter('ALL');
                  }}
                  className={`inline-flex items-center justify-center cursor-pointer rounded-[6px] px-3.5 h-8 font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Search & Status Select */}
          <div className="flex flex-col items-stretch gap-gutter-sm sm:flex-row sm:items-center">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-gutter-xs">
              <label className="relative flex items-center sm:w-72">
                <span className="sr-only">Tìm kiếm tài khoản</span>
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 text-on-surface-variant"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={tab === 'users' ? q : adminQuery}
                  onChange={(e) => {
                    const val = e.currentTarget.value;
                    if (tab === 'users') setQ(val);
                    else setAdminQuery(val);
                  }}
                  placeholder={
                    tab === 'users'
                      ? 'Tìm username, họ tên, email, SĐT...'
                      : 'Tìm username, họ tên, email...'
                  }
                  className="w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest h-9 pr-3 pl-9 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
                />
              </label>
              {tab === 'users' && (
                <button type="submit" className={smallButton}>
                  Tìm
                </button>
              )}
            </form>

            <label className="flex items-center">
              <span className="sr-only">Lọc theo trạng thái</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.currentTarget.value as StatusFilter)}
                className="rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 h-9 font-body text-body-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-soft focus:outline-none"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="SUSPENDED">Đã khóa</option>
              </select>
            </label>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {tab === 'admins' ? (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                  <th className="px-4 py-3 text-center">Tài khoản</th>
                  <th className="px-4 py-3 text-center">Vai trò</th>
                  <th className="px-4 py-3 text-center">Email</th>
                  <th className="px-4 py-3 text-center">Tạo lúc</th>
                  <th className="px-4 py-3 text-center">Trạng thái</th>
                  <th className="px-4 py-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container font-body text-body-sm">
                {adminsRes.data === null && !adminsRes.failed ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-on-surface-variant">
                      Đang tải…
                    </td>
                  </tr>
                ) : adminsRes.failed ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-error">
                      Không tải được danh sách Super Admin.
                    </td>
                  </tr>
                ) : filteredAdmins.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-on-surface-variant">
                      Không có tài khoản nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredAdmins.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary font-label text-label-sm text-on-primary">
                            {getInitials(a.fullName, a.username)}
                          </span>
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-on-surface">{a.fullName}</span>
                            <span className="font-mono text-mono-sm text-on-surface-variant">@{a.username}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-primary-soft px-2.5 py-0.5 font-mono text-mono-sm text-on-primary-soft">
                          SUPERADMIN
                        </span>
                      </td>
                      <td className="px-4 py-3 text-on-surface-variant">{a.email ?? '—'}</td>
                      <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {formatDateTime(a.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-label text-label-sm ${
                            a.status === 'ACTIVE'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-error-container text-on-error-container'
                          }`}
                        >
                          {a.status === 'ACTIVE' ? 'ACTIVE' : 'LOCKED'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={loading || a.id === user?.accountId}
                          title={a.id === user?.accountId ? 'Không thể khóa chính mình' : undefined}
                          onClick={() =>
                            void run(
                              () => setAdminStatus(a.id, a.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'),
                              'Đã cập nhật trạng thái tài khoản.',
                            )
                          }
                          className={`inline-flex items-center justify-center cursor-pointer font-label text-label-sm hover:underline disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap ${
                            a.status === 'ACTIVE' ? 'text-error' : 'text-primary'
                          }`}
                        >
                          {a.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-on-surface-variant font-label text-label-sm text-center">
                  <th className="px-4 py-3 text-center">Tài khoản</th>
                  <th className="px-4 py-3 text-center">Vai trò</th>
                  <th className="px-4 py-3 text-center">Email / SĐT</th>
                  <th className="px-4 py-3 text-center">Xác thực OTP</th>
                  <th className="px-4 py-3 text-center">Trạng thái</th>
                  <th className="px-4 py-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container font-body text-body-sm">
                {usersRes.data === null && !usersRes.failed ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-on-surface-variant">
                      Đang tải…
                    </td>
                  </tr>
                ) : usersRes.failed ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-error">
                      Không tải được danh sách người dùng.
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-on-surface-variant">
                      Không có tài khoản nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-container-high font-label text-label-sm text-on-surface">
                            {getInitials(u.fullName, u.username)}
                          </span>
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-on-surface">
                              {u.fullName ?? u.username}
                            </span>
                            <span className="font-mono text-mono-sm text-on-surface-variant">@{u.username}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-surface-container-low px-2.5 py-0.5 font-mono text-mono-sm text-on-surface-variant">
                          USER
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span className="text-on-surface">{u.email ?? '—'}</span>
                          {u.phone && <span className="text-on-surface-variant">{u.phone}</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-label text-label-sm ${
                            u.verified
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {u.verified ? 'Đã xác thực' : 'Chưa xác thực'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-label text-label-sm ${
                            u.status === 'ACTIVE'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-error-container text-on-error-container'
                          }`}
                        >
                          {u.status === 'ACTIVE' ? 'ACTIVE' : 'LOCKED'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() =>
                            void run(
                              () => setUserStatus(u.id, u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'),
                              'Đã cập nhật trạng thái tài khoản.',
                            )
                          }
                          className={`inline-flex items-center justify-center cursor-pointer font-label text-label-sm hover:underline disabled:opacity-50 whitespace-nowrap ${
                            u.status === 'ACTIVE' ? 'text-error' : 'text-primary'
                          }`}
                        >
                          {u.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer */}
        {tab === 'users' && usersRes.data && (
          <div className="flex flex-col justify-between gap-2 border-t border-surface-container bg-surface-container-low px-gutter-md py-3 sm:flex-row sm:items-center">
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Hiển thị {filteredUsers.length} trên tổng số {usersRes.data.totalElements} tài khoản
            </span>
            {usersRes.data.totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                  className={smallButton}
                >
                  Trước
                </button>
                <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                  {usersRes.data.page + 1} / {usersRes.data.totalPages}
                </span>
                <button
                  type="button"
                  disabled={page + 1 >= usersRes.data.totalPages}
                  onClick={() => setPage(page + 1)}
                  className={smallButton}
                >
                  Sau
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Create Super Admin Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-superadmin-title"
        >
          <div className="flex w-full max-w-lg flex-col gap-gutter-md rounded-[8px] border border-outline-variant bg-surface-container-lowest p-gutter-lg shadow-xl">
            <div className="flex items-center justify-between gap-2 border-b border-surface-container pb-3">
              <h2 id="create-superadmin-title" className="font-headline text-title-lg text-on-surface">
                Tạo tài khoản Super Admin
              </h2>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setShowCreateModal(false)}
                className="inline-flex items-center justify-center rounded-[6px] h-8 w-8 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={submitCreate} className="flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Họ tên</span>
                <input
                  className={inputClass}
                  required
                  placeholder="Họ tên"
                  value={form.fullName}
                  onChange={setField('fullName')}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Tên đăng nhập</span>
                <input
                  className={inputClass}
                  required
                  placeholder="Tên đăng nhập"
                  value={form.username}
                  onChange={setField('username')}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Email (tùy chọn)</span>
                <input
                  className={inputClass}
                  type="email"
                  placeholder="Email (tùy chọn)"
                  value={form.email}
                  onChange={setField('email')}
                />
              </label>
              <div className="grid grid-cols-1 gap-gutter-sm sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface">Mật khẩu</span>
                  <input
                    className={inputClass}
                    required
                    type="password"
                    minLength={6}
                    maxLength={20}
                    placeholder="6–20 ký tự"
                    value={form.password}
                    onChange={setField('password')}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface">Xác nhận mật khẩu</span>
                  <input
                    className={inputClass}
                    required
                    type="password"
                    placeholder="Nhập lại mật khẩu"
                    value={form.confirmPassword}
                    onChange={setField('confirmPassword')}
                  />
                </label>
              </div>

              <Notice message={message} />

              <div className="mt-2 flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className={smallButton}
                >
                  Hủy
                </button>
                <button type="submit" disabled={loading} className={primaryButton}>
                  {loading ? 'Đang tạo…' : 'Tạo Super Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
