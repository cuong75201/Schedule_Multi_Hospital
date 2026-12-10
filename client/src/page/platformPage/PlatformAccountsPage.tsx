import { useState, type SubmitEventHandler } from 'react';
import { Badge, Notice, TableShell, formatDateTime, inputClass, primaryButton, smallButton, useAction, useLoad } from '@/components/platform/common';
import { useAuth } from '@/context/Auth.context';
import { createAdminAccount, getAdminAccounts, getPlatformUsers, setAdminStatus, setUserStatus } from '@/service/PlatformAdminService';

function AdminsTab() {
  const { user } = useAuth();
  const { data, failed, reload } = useLoad((s) => getAdminAccounts(s), 'admins');
  const { run, loading, message } = useAction(reload);
  const [form, setForm] = useState({ fullName: '', username: '', email: '', password: '', confirmPassword: '' });

  const submit: SubmitEventHandler<HTMLFormElement> = async (e) => {
    e.preventDefault();
    const ok = await run(
      () => createAdminAccount({ ...form, email: form.email.trim() || undefined }),
      'Đã tạo tài khoản Super Admin.',
    );
    if (ok) setForm({ fullName: '', username: '', email: '', password: '', confirmPassword: '' });
  };
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.currentTarget.value });
  const rows = data ?? [];

  return (
    <div className="flex flex-col gap-gutter-md">
      <form onSubmit={submit} className="grid grid-cols-1 gap-gutter-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md md:grid-cols-3">
        <input className={inputClass} required placeholder="Họ tên" value={form.fullName} onChange={set('fullName')} />
        <input className={inputClass} required placeholder="Tên đăng nhập" value={form.username} onChange={set('username')} />
        <input className={inputClass} type="email" placeholder="Email (tùy chọn)" value={form.email} onChange={set('email')} />
        <input className={inputClass} required type="password" minLength={6} maxLength={20} placeholder="Mật khẩu (6–20 ký tự)" value={form.password} onChange={set('password')} />
        <input className={inputClass} required type="password" placeholder="Xác nhận mật khẩu" value={form.confirmPassword} onChange={set('confirmPassword')} />
        <button type="submit" disabled={loading} className={primaryButton}>Tạo Super Admin</button>
      </form>
      <Notice message={message} />
      {failed && <p role="alert" className="text-on-error-container">Không tải được danh sách.</p>}
      <TableShell headers={[{ label: 'Tên đăng nhập' }, { label: 'Họ tên' }, { label: 'Email' }, { label: 'Trạng thái' }, { label: 'Tạo lúc' }, { label: 'Thao tác', right: true }]} loading={data === null && !failed} empty={rows.length === 0} colSpan={6}>
        {rows.map((a) => (
          <tr key={a.id}>
            <td className="px-4 py-3 font-mono">{a.username}</td>
            <td className="px-4 py-3">{a.fullName}</td>
            <td className="px-4 py-3">{a.email ?? '—'}</td>
            <td className="px-4 py-3"><Badge text={a.status === 'ACTIVE' ? 'Hoạt động' : 'Đã khóa'} tone={a.status === 'ACTIVE' ? 'ok' : 'bad'} /></td>
            <td className="px-4 py-3 font-mono">{formatDateTime(a.createdAt)}</td>
            <td className="px-4 py-3 text-right">
              <button type="button" disabled={loading || a.id === user?.accountId} title={a.id === user?.accountId ? 'Không thể khóa chính mình' : undefined} onClick={() => void run(() => setAdminStatus(a.id, a.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'), 'Đã cập nhật trạng thái tài khoản.')} className={smallButton}>
                {a.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
              </button>
            </td>
          </tr>
        ))}
      </TableShell>
    </div>
  );
}

function UsersTab() {
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const [page, setPage] = useState(0);
  const { data, failed, reload } = useLoad((s) => getPlatformUsers(applied, page, s), `u:${applied}:${page}`);
  const { run, loading, message } = useAction(reload);
  const rows = data?.items ?? [];

  return (
    <div className="flex flex-col gap-gutter-md">
      <form onSubmit={(e) => { e.preventDefault(); setPage(0); setApplied(q.trim()); }} className="flex gap-gutter-sm">
        <input className={`${inputClass} flex-1`} placeholder="Tìm theo tên đăng nhập, họ tên, email, điện thoại" value={q} onChange={(e) => setQ(e.currentTarget.value)} />
        <button type="submit" className={primaryButton}>Tìm</button>
      </form>
      <Notice message={message} />
      {failed && <p role="alert" className="text-on-error-container">Không tải được danh sách.</p>}
      <TableShell headers={[{ label: 'Tên đăng nhập' }, { label: 'Họ tên' }, { label: 'Email / SĐT' }, { label: 'Xác thực' }, { label: 'Trạng thái' }, { label: 'Thao tác', right: true }]} loading={data === null && !failed} empty={rows.length === 0} colSpan={6}>
        {rows.map((u) => (
          <tr key={u.id}>
            <td className="px-4 py-3 font-mono">{u.username}</td>
            <td className="px-4 py-3">{u.fullName ?? '—'}</td>
            <td className="px-4 py-3">{u.email ?? '—'}<div className="text-on-surface-variant">{u.phone ?? ''}</div></td>
            <td className="px-4 py-3">{u.verified ? 'Đã xác thực' : 'Chưa'}</td>
            <td className="px-4 py-3"><Badge text={u.status === 'ACTIVE' ? 'Hoạt động' : 'Đã khóa'} tone={u.status === 'ACTIVE' ? 'ok' : 'bad'} /></td>
            <td className="px-4 py-3 text-right">
              <button type="button" disabled={loading} onClick={() => void run(() => setUserStatus(u.id, u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'), 'Đã cập nhật trạng thái tài khoản.')} className={smallButton}>
                {u.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
              </button>
            </td>
          </tr>
        ))}
      </TableShell>
      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-end gap-gutter-sm font-body text-body-sm">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className={smallButton}>Trước</button>
          <span>Trang {data.page + 1}/{data.totalPages} · {data.totalElements} tài khoản</span>
          <button type="button" disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)} className={smallButton}>Sau</button>
        </div>
      )}
    </div>
  );
}

export default function PlatformAccountsPage() {
  const [tab, setTab] = useState<'admins' | 'users'>('admins');
  return (
    <section className="flex flex-col gap-gutter-lg">
      <h1 className="font-headline text-headline-md text-on-surface">Quản lý tài khoản</h1>
      <p className="font-body text-body-sm text-on-surface-variant">
        Nhân sự từng bệnh viện (Admin/Staff) được quản lý trong mục Bệnh viện → Nhân sự.
      </p>
      <div role="tablist" className="flex gap-gutter-sm">
        {([['admins', 'Super Admin'], ['users', 'Người dùng']] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`rounded-full px-gutter-md py-2 font-label text-label-md ${tab === key ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface hover:bg-surface-container'}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'admins' ? <AdminsTab /> : <UsersTab />}
    </section>
  );
}
