import React, { useEffect, useState } from 'react';
import { CalendarPlus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../api';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  INTERVIEW_RESULT_LABELS,
  INTERVIEW_STATUS_LABELS,
  formatDateTimeVi,
  type Application,
  type Interview,
  type InterviewMode,
  type InterviewResult,
  type InterviewStatus,
} from '../../types';

interface AdminInterviewsProps {
  interviews: Interview[];
  applications: Application[];
  preselectedApp: Application | null;
  onClearPreselected: () => void;
  onRefresh: () => void;
}

export function AdminInterviews({
  interviews,
  applications,
  preselectedApp,
  onClearPreselected,
  onRefresh,
}: AdminInterviewsProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [applicationId, setApplicationId] = useState('');
  const [roundName, setRoundName] = useState('Vòng 1 - Phỏng vấn chuyên môn');
  const [scheduledAt, setScheduledAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [mode, setMode] = useState<InterviewMode>('Trực tiếp');
  const [locationOrLink, setLocationOrLink] = useState('Phòng họp A2, Tầng 12 CND Tower, Q.3, TP.HCM');
  const [interviewerName, setInterviewerName] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (preselectedApp) {
      setApplicationId(preselectedApp.id);
      const tomorrow = new Date(Date.now() + 86400000);
      tomorrow.setHours(10, 0, 0, 0);
      setScheduledAt(tomorrow.toISOString().slice(0, 16));
      setModalOpen(true);
      onClearPreselected();
    }
  }, [preselectedApp, onClearPreselected]);

  const openNew = () => {
    setApplicationId(applications[0]?.id || '');
    const tomorrow = new Date(Date.now() + 86400000);
    tomorrow.setHours(10, 0, 0, 0);
    setScheduledAt(tomorrow.toISOString().slice(0, 16));
    setRoundName('Vòng 1 - Phỏng vấn chuyên môn');
    setMode('Trực tiếp');
    setLocationOrLink('Phòng họp A2, Tầng 12 CND Tower, Q.3, TP.HCM');
    setInterviewerName('');
    setNotes('');
    setErr('');
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      const isoDate = new Date(scheduledAt).toISOString();
      await apiRequest('/api/interviews', {
        method: 'POST',
        body: JSON.stringify({
          applicationId,
          roundName,
          scheduledAt: isoDate,
          durationMinutes: Number(durationMinutes) || 45,
          mode,
          locationOrLink,
          interviewerName,
          notes,
        }),
      });
      setModalOpen(false);
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể tạo lịch phỏng vấn.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (id: string, patch: { status?: InterviewStatus; result?: InterviewResult }) => {
    try {
      await apiRequest(`/api/interviews/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể cập nhật lịch phỏng vấn.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setDeleting(true);
    setErr('');
    try {
      await apiRequest(`/api/interviews/${deleteTargetId}`, { method: 'DELETE' });
      setDeleteTargetId(null);
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể xóa lịch phỏng vấn.');
      setDeleteTargetId(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Quản lý lịch hẹn phỏng vấn, hình thức trực tiếp/trực tuyến và đánh giá kết quả từng vòng.
        </p>
        <button
          type="button"
          onClick={openNew}
          disabled={applications.length === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50 cursor-pointer"
        >
          <CalendarPlus className="h-4 w-4" />
          Tạo lịch phỏng vấn
        </button>
      </div>

      {err && !modalOpen && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {err}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-4 py-3">Ứng viên / Vị trí</th>
              <th className="px-4 py-3">Vòng & Thời gian</th>
              <th className="px-4 py-3">Hình thức & Địa điểm</th>
              <th className="px-4 py-3">Người phỏng vấn</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3">Kết quả</th>
              <th className="px-4 py-3 text-right">Xóa</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {interviews.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  Chưa có lịch phỏng vấn nào.
                </td>
              </tr>
            ) : (
              interviews.map((iv) => (
                <tr key={iv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-white">{iv.candidateName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{iv.jobCategory} · {iv.jobTitle}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-slate-800 dark:text-slate-200">{iv.roundName}</p>
                    <p className="font-mono text-[var(--brand-text)] tabular-nums">
                      {formatDateTimeVi(iv.scheduledAt)} ({iv.durationMinutes}p)
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-[200px]">
                    <p className="font-semibold">{iv.mode}</p>
                    <p className="truncate text-slate-500 dark:text-slate-400">{iv.locationOrLink}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">{iv.interviewerName}</td>
                  <td className="px-4 py-3">
                    <select
                      value={iv.status}
                      onChange={(e) => handleUpdate(iv.id, { status: e.target.value as InterviewStatus })}
                      className="rounded-md border border-slate-200 bg-transparent px-2 py-1 text-xs font-medium text-slate-800 dark:border-slate-700 dark:text-slate-200"
                    >
                      {(Object.keys(INTERVIEW_STATUS_LABELS) as InterviewStatus[]).map((s) => (
                        <option key={s} value={s} className="text-slate-900">{INTERVIEW_STATUS_LABELS[s]}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={iv.result}
                      onChange={(e) => handleUpdate(iv.id, { result: e.target.value as InterviewResult })}
                      className={`rounded-md border border-slate-200 bg-transparent px-2 py-1 text-xs font-semibold dark:border-slate-700 ${INTERVIEW_RESULT_LABELS[iv.result].colorClass}`}
                    >
                      {(Object.keys(INTERVIEW_RESULT_LABELS) as InterviewResult[]).map((r) => (
                        <option key={r} value={r} className="text-slate-900">{INTERVIEW_RESULT_LABELS[r].label}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(iv.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Tạo lịch phỏng vấn mới</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {err && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  {err}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Chọn ứng viên *</label>
                <select
                  required
                  value={applicationId}
                  onChange={(e) => setApplicationId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {applications.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} — {a.jobTitle} ({a.trackingCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Vòng phỏng vấn *</label>
                  <input
                    required
                    value={roundName}
                    onChange={(e) => setRoundName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Người phỏng vấn *</label>
                  <input
                    required
                    value={interviewerName}
                    onChange={(e) => setInterviewerName(e.target.value)}
                    placeholder="VD: Chị Lan (HR Manager)"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Thời gian hẹn *</label>
                  <input
                    type="datetime-local"
                    required
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Thời lượng (phút)</label>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Hình thức</label>
                  <select
                    value={mode}
                    onChange={(e) => {
                      const m = e.target.value as InterviewMode;
                      setMode(m);
                      setLocationOrLink(m === 'Trực tuyến' ? 'https://meet.google.com/' : 'Phòng họp A2, Tầng 12 CND Tower, Q.3, TP.HCM');
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="Trực tiếp">Trực tiếp</option>
                    <option value="Trực tuyến">Trực tuyến</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Địa điểm / Link họp *</label>
                  <input
                    required
                    value={locationOrLink}
                    onChange={(e) => setLocationOrLink(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Ghi chú chuẩn bị</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer">
                  Hủy
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-[var(--brand)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-60 cursor-pointer">
                  {saving ? 'Đang lưu...' : 'Xác nhận lịch hẹn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTargetId)}
        title="Xóa lịch phỏng vấn"
        message="Bạn chắc chắn muốn xóa lịch phỏng vấn này?"
        confirmLabel="Xóa lịch hẹn"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
