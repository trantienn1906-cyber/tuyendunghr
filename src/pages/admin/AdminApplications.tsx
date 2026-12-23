import { useMemo, useState } from 'react';
import { CalendarPlus, Download, ExternalLink, Eye, Search, Trash2, X } from 'lucide-react';
import { apiRequest, downloadCvFile } from '../../api';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  APP_STATUS_META,
  JOB_CATEGORIES,
  formatDateTimeVi,
  type Application,
  type ApplicationStatus,
} from '../../types';

interface AdminApplicationsProps {
  applications: Application[];
  isAdmin: boolean;
  onRefresh: () => void;
  onScheduleInterview: (app: Application) => void;
}

const ALL_STATUSES: ApplicationStatus[] = ['NEW', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED'];

export function AdminApplications({
  applications,
  isAdmin,
  onRefresh,
  onScheduleInterview,
}: AdminApplicationsProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ApplicationStatus>('ALL');
  const [catFilter, setCatFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<Application | null>(null);
  const [statusDraft, setStatusDraft] = useState<ApplicationStatus>('NEW');
  const [noteDraft, setNoteDraft] = useState('');
  const [adminNoteDraft, setAdminNoteDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Application | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (catFilter !== 'ALL' && a.jobCategory !== catFilter) return false;
      if (!q) return true;
      return (
        a.fullName.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        a.trackingCode.toLowerCase().includes(q) ||
        a.jobTitle.toLowerCase().includes(q)
      );
    });
  }, [applications, statusFilter, catFilter, keyword]);

  const openDetail = (app: Application) => {
    setSelected(app);
    setStatusDraft(app.status);
    setNoteDraft('');
    setAdminNoteDraft(app.adminNote || '');
    setErr('');
  };

  const handleUpdateStatus = async () => {
    if (!selected) return;
    setSaving(true);
    setErr('');
    try {
      const res = await apiRequest<{ application: Application }>(`/api/applications/${selected.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: statusDraft,
          note: noteDraft,
          adminNote: adminNoteDraft,
        }),
      });
      setSelected(res.application);
      setNoteDraft('');
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể cập nhật trạng thái.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErr('');
    try {
      await apiRequest(`/api/applications/${deleteTarget.id}`, { method: 'DELETE' });
      if (selected?.id === deleteTarget.id) setSelected(null);
      setDeleteTarget(null);
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể xóa hồ sơ.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm tên, SĐT, mã hồ sơ..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="ALL">Mọi phòng ban</option>
            {JOB_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ApplicationStatus)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="ALL">Mọi trạng thái ({applications.length})</option>
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>{APP_STATUS_META[s].label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-4 py-3">Ứng viên / Mã CV</th>
              <th className="px-4 py-3">Vị trí ứng tuyển</th>
              <th className="px-4 py-3">Liên hệ</th>
              <th className="px-4 py-3">Ngày nộp</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  Không có hồ sơ ứng viên phù hợp với bộ lọc.
                </td>
              </tr>
            ) : (
              filtered.map((app) => (
                <tr key={app.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-white">{app.fullName}</p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">{app.trackingCode}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">{app.jobTitle}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{app.jobCategory}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    <p>{app.phone}</p>
                    {app.telegramUsername && (
                      <p className="font-mono text-[#229ED9]">@{app.telegramUsername}</p>
                    )}
                    {app.email && <p className="text-slate-400 truncate max-w-[160px]">{app.email}</p>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {formatDateTimeVi(app.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-bold ${APP_STATUS_META[app.status]?.colorClass || ''}`}>
                      {APP_STATUS_META[app.status]?.label || app.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openDetail(app)}
                        title="Xem & xử lý hồ sơ"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[var(--brand-text)] dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onScheduleInterview(app)}
                        title="Xếp lịch phỏng vấn"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/50 cursor-pointer"
                      >
                        <CalendarPlus className="h-4 w-4" />
                      </button>
                      {app.hasUploadedCv && (
                        <button
                          type="button"
                          onClick={() => downloadCvFile(app.id, app.cvFileName)}
                          title="Tải tệp CV"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(app)}
                          title="Xóa hồ sơ"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Candidate Detail Drawer/Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {selected.trackingCode} · {selected.jobCategory}
                </p>
                <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{selected.fullName}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">{selected.jobTitle}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 space-y-5">
              {err && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  {err}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2 dark:bg-slate-950">
                <div>
                  <p className="text-xs text-slate-500">Số điện thoại / Telegram</p>
                  <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {selected.phone}
                    {selected.telegramUsername && (
                      <span className="ml-2 font-mono text-xs text-[#229ED9]">@{selected.telegramUsername}</span>
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Ngày sinh / Email</p>
                  <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {selected.dateOfBirth || '—'}{selected.email ? ` · ${selected.email}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Lương mong muốn</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{selected.expectedSalary || 'Thỏa thuận'}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Tệp CV / Liên kết</p>
                  <div className="mt-0.5 flex flex-wrap gap-2">
                    {selected.hasUploadedCv && (
                      <button
                        type="button"
                        onClick={() => downloadCvFile(selected.id, selected.cvFileName)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {selected.cvFileName}
                      </button>
                    )}
                    {selected.cvUrl && (
                      <a
                        href={selected.cvUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-text)] hover:underline"
                      >
                        Mở link CV
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {!selected.hasUploadedCv && !selected.cvUrl && (
                      <span className="text-xs text-slate-400">Không đính kèm tệp</span>
                    )}
                  </div>
                </div>
              </div>

              {selected.experienceSummary && (
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Tóm tắt kinh nghiệm</p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">{selected.experienceSummary}</p>
                </div>
              )}

              {selected.coverLetter && (
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Lời nhắn của ứng viên</p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">{selected.coverLetter}</p>
                </div>
              )}

              <div className="border-t border-slate-200 pt-5 space-y-3 dark:border-slate-800">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Cập nhật trạng thái tuyển dụng</h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">Trạng thái mới</label>
                    <select
                      value={statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value as ApplicationStatus)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {ALL_STATUSES.map((s) => (
                        <option key={s} value={s}>{APP_STATUS_META[s].label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">Ghi chú gửi vào lịch sử ứng viên</label>
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="VD: Hồ sơ đạt, hẹn phỏng vấn vòng 1..."
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">Ghi chú nội bộ HR (ứng viên không thấy)</label>
                  <textarea
                    rows={2}
                    value={adminNoteDraft}
                    onChange={(e) => setAdminNoteDraft(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => {
                  const current = selected;
                  setSelected(null);
                  onScheduleInterview(current);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white cursor-pointer"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Xếp lịch phỏng vấn
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleUpdateStatus}
                className="rounded-lg bg-[var(--brand)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : 'Lưu trạng thái'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa hồ sơ ứng viên"
        message={
          deleteTarget
            ? `Bạn chắc chắn muốn xóa vĩnh viễn hồ sơ của "${deleteTarget.fullName}" (${deleteTarget.trackingCode})?`
            : ''
        }
        confirmLabel="Xóa hồ sơ"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
