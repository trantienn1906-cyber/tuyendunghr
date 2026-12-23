import React, { useState } from 'react';
import { KeyRound, Lock, Plus, Trash2, Unlock, X } from 'lucide-react';
import { apiRequest } from '../../api';
import { ROLE_LABELS, formatDateVi, type User, type UserRole } from '../../types';

interface AdminUsersProps {
  users: User[];
  currentUserId: string;
  onRefresh: () => void;
}

export function AdminUsers({ users, currentUserId, onRefresh }: AdminUsersProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('HR');
  const [newPassword, setNewPassword] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ username, fullName, phone, email, password, role }),
      });
      setModalOpen(false);
      setUsername('');
      setFullName('');
      setPhone('');
      setEmail('');
      setPassword('');
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể tạo tài khoản.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangeRole = async (u: User, nextRole: UserRole) => {
    setErr('');
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể đổi quyền.');
    }
  };

  const handleToggleLock = async (u: User) => {
    setErr('');
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: u.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE' }),
      });
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể cập nhật trạng thái tài khoản.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser) return;
    setErr('');
    setSaving(true);
    try {
      await apiRequest(`/api/admin/users/${resetUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ newPassword }),
      });
      setResetUser(null);
      setNewPassword('');
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể đặt lại mật khẩu.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: User) => {
    if (!window.confirm(`Xóa tài khoản @${u.username}?`)) return;
    setErr('');
    try {
      await apiRequest(`/api/admin/users/${u.id}`, { method: 'DELETE' });
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể xóa tài khoản.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Quản lý tài khoản Quản trị viên, Nhân sự (HR) và Ứng viên. Mật khẩu được băm an toàn bằng scrypt.
        </p>
        <button
          type="button"
          onClick={() => { setErr(''); setModalOpen(true); }}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Tạo tài khoản
        </button>
      </div>

      {err && !modalOpen && !resetUser && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {err}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[740px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-4 py-3">Tài khoản</th>
              <th className="px-4 py-3">Liên hệ</th>
              <th className="px-4 py-3">Phân quyền</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3">Ngày tạo</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900 dark:text-white">{u.fullName}</p>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">@{u.username}</p>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <p>{u.telegramPhone || u.phone || '—'}</p>
                  {u.telegramUsername && (
                    <p className="font-mono text-[#229ED9]">@{u.telegramUsername}</p>
                  )}
                  {u.email && <p className="text-slate-400">{u.email}</p>}
                </td>
                <td className="px-4 py-3">
                  <select
                    value={u.role}
                    onChange={(e) => handleChangeRole(u, e.target.value as UserRole)}
                    className="rounded-md border border-slate-200 bg-transparent px-2 py-1 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-200"
                  >
                    {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                      <option key={r} value={r} className="text-slate-900">{ROLE_LABELS[r]}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-xs font-semibold">
                  <span className={u.status === 'ACTIVE' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>
                    {u.status === 'ACTIVE' ? 'Hoạt động' : 'Đang khóa'}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatDateVi(u.createdAt)}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => { setResetUser(u); setNewPassword(''); setErr(''); }}
                      title="Đặt lại mật khẩu"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[var(--brand-text)] dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <KeyRound className="h-4 w-4" />
                    </button>
                    {u.id !== currentUserId && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleLock(u)}
                          title={u.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa'}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/50 cursor-pointer"
                        >
                          {u.status === 'ACTIVE' ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(u)}
                          title="Xóa tài khoản"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create User Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Tạo tài khoản mới</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{err}</p>}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Họ và tên *</label>
                <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Tên đăng nhập *</label>
                  <input required value={username} onChange={(e) => setUsername(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Phân quyền</label>
                  <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                    <option value="HR">Nhân sự (HR)</option>
                    <option value="ADMIN">Quản trị viên</option>
                    <option value="CANDIDATE">Ứng viên</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Số điện thoại</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Email</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mật khẩu *</label>
                <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer">Hủy</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-[var(--brand)] px-5 py-2 text-xs font-semibold text-white cursor-pointer">{saving ? 'Đang tạo...' : 'Tạo tài khoản'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Đặt lại mật khẩu</h3>
            <p className="mt-1 text-xs text-slate-500">Tài khoản: @{resetUser.username}</p>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              {err && <p className="text-xs text-rose-600">{err}</p>}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mật khẩu mới</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetUser(null)} className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer">Hủy</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white cursor-pointer">{saving ? 'Đang lưu...' : 'Cập nhật'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
