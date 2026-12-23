import React, { useState } from 'react';
import { KeyRound, Lock, Plus, Trash2, Unlock, X } from 'lucide-react';
import { apiRequest } from '../../api';
import { ConfirmModal } from '../../components/ConfirmModal';
import { ROLE_LABELS, formatDateVi, type RecruitmentZone, type User, type UserRole } from '../../types';

interface AdminUsersProps {
  users: User[];
  zones: RecruitmentZone[];
  currentUserId: string;
  onRefresh: () => void;
}

export function AdminUsers({ users, zones, currentUserId, onRefresh }: AdminUsersProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [zoneUser, setZoneUser] = useState<User | null>(null);
  const [zoneDraftAll, setZoneDraftAll] = useState(true);
  const [zoneDraftList, setZoneDraftList] = useState<string[]>([]);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('HR');
  const [createAllZones, setCreateAllZones] = useState(true);
  const [createZoneList, setCreateZoneList] = useState<string[]>([]);
  const [newPassword, setNewPassword] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openZoneModal = (u: User) => {
    const raw = (u.assignedZones || 'ALL').trim();
    if (!raw || raw.toUpperCase() === 'ALL') {
      setZoneDraftAll(true);
      setZoneDraftList([]);
    } else {
      setZoneDraftAll(false);
      setZoneDraftList(raw.split(',').map((s) => s.trim()).filter(Boolean));
    }
    setZoneUser(u);
    setErr('');
  };

  const toggleInList = (list: string[], code: string) =>
    list.includes(code) ? list.filter((c) => c !== code) : [...list, code];

  const handleSaveZones = async () => {
    if (!zoneUser) return;
    setSaving(true);
    setErr('');
    try {
      const assignedZones = zoneDraftAll || zoneDraftList.length === 0 ? 'ALL' : zoneDraftList.join(',');
      await apiRequest(`/api/admin/users/${zoneUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedZones }),
      });
      setZoneUser(null);
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể cập nhật khu vực phụ trách.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      const assignedZones = role === 'HR' && !createAllZones && createZoneList.length > 0
        ? createZoneList.join(',')
        : 'ALL';
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ username, fullName, phone, email, password, role, assignedZones }),
      });
      setModalOpen(false);
      setUsername('');
      setFullName('');
      setPhone('');
      setEmail('');
      setPassword('');
      setCreateAllZones(true);
      setCreateZoneList([]);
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

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErr('');
    try {
      await apiRequest(`/api/admin/users/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể xóa tài khoản.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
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
                <td className="px-4 py-3 space-y-1.5">
                  <select
                    value={u.role}
                    onChange={(e) => handleChangeRole(u, e.target.value as UserRole)}
                    className="rounded-md border border-slate-200 bg-transparent px-2 py-1 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-200"
                  >
                    {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                      <option key={r} value={r} className="text-slate-900">{ROLE_LABELS[r]}</option>
                    ))}
                  </select>
                  {u.role === 'HR' && (
                    <button
                      type="button"
                      onClick={() => openZoneModal(u)}
                      className="block font-mono text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-300 cursor-pointer"
                    >
                      Khu vực: {u.assignedZones && u.assignedZones.toUpperCase() !== 'ALL' ? u.assignedZones : 'Tất cả (ALL)'}
                    </button>
                  )}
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
                          onClick={() => setDeleteTarget(u)}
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
              {role === 'HR' && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2 dark:border-sky-800 dark:bg-sky-950/35">
                  <p className="text-xs font-bold text-slate-800 dark:text-sky-100">Phân quyền khu vực phụ trách</p>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createAllZones}
                      onChange={(e) => setCreateAllZones(e.target.checked)}
                      className="h-3.5 w-3.5 accent-sky-600"
                    />
                    Tất cả khu vực (ALL)
                  </label>
                  {!createAllZones && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      {zones.map((z) => (
                        <label key={z.id} className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={createZoneList.includes(z.code)}
                            onChange={() => setCreateZoneList((prev) => toggleInList(prev, z.code))}
                            className="h-3.5 w-3.5 accent-sky-600"
                          />
                          {z.name}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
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

      {/* Zone Assignment Modal */}
      {zoneUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Phân quyền khu vực</h3>
                <p className="text-xs text-slate-500">Nhà tuyển dụng: @{zoneUser.username}</p>
              </div>
              <button type="button" onClick={() => setZoneUser(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            {err && <p className="text-xs text-rose-600">{err}</p>}
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={zoneDraftAll}
                onChange={(e) => setZoneDraftAll(e.target.checked)}
                className="h-4 w-4 accent-sky-600"
              />
              Phụ trách tất cả khu vực (ALL)
            </label>
            {!zoneDraftAll && (
              <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2 dark:border-slate-800">
                {zones.map((z) => (
                  <label key={z.id} className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={zoneDraftList.includes(z.code)}
                      onChange={() => setZoneDraftList((prev) => toggleInList(prev, z.code))}
                      className="h-4 w-4 accent-sky-600"
                    />
                    {z.name}
                  </label>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setZoneUser(null)} className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer">Hủy</button>
              <button type="button" disabled={saving} onClick={handleSaveZones} className="neon-blue-btn rounded-lg px-4 py-2 text-xs font-bold text-white cursor-pointer">{saving ? 'Đang lưu...' : 'Lưu phân quyền'}</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa tài khoản"
        message={
          deleteTarget
            ? `Bạn chắc chắn muốn xóa vĩnh viễn tài khoản @${deleteTarget.username} (${deleteTarget.fullName})?`
            : ''
        }
        confirmLabel="Xóa tài khoản"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
