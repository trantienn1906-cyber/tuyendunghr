import { useEffect, useState } from 'react';
import {
  Download,
  Eye,
  FileDown,
  Save,
  Search,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile, fetchAuthenticatedImageUrl } from '../../api';
import { ConfirmModal } from '../../components/ConfirmModal';
import { notifyDataSync } from '../../utils/sync';
import {
  PROFILE_STATUS_META,
  formatDateTimeVi,
  type CandidateProfile,
  type ProfileStatus,
  type RecruitmentZone,
} from '../../types';

interface AdminCandidateFormsProps {
  profiles: CandidateProfile[];
  zones: RecruitmentZone[];
  isAdmin: boolean;
  onRefresh: () => Promise<void> | void;
}

function PortraitThumb({ profileId, name, hasPortrait }: { profileId: string; name: string; hasPortrait: boolean }) {
  const [src, setSrc] = useState<string>('');

  useEffect(() => {
    if (!hasPortrait) return;
    let active = true;
    let blobUrl = '';
    fetchAuthenticatedImageUrl(`/api/candidate-profiles/${encodeURIComponent(profileId)}/portrait`)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        blobUrl = url;
        setSrc(url);
      })
      .catch(() => { /* fallback icon */ });
    return () => {
      active = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [profileId, hasPortrait]);

  if (!src) {
    return (
      <div className="flex h-12 w-10 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-500 dark:border-sky-800 dark:bg-sky-950/60">
        <UserIcon className="h-5 w-5" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={`Ảnh ${name}`}
      className="h-12 w-10 rounded-lg border border-sky-300 object-cover"
    />
  );
}

export function AdminCandidateForms({ profiles, zones, isAdmin, onRefresh }: AdminCandidateFormsProps) {
  const [q, setQ] = useState('');
  const [positionFilter, setPositionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProfileStatus>('ALL');
  const [selected, setSelected] = useState<CandidateProfile | null>(null);
  const [detailPortraitUrl, setDetailPortraitUrl] = useState('');
  const [editStatus, setEditStatus] = useState<ProfileStatus>('NEW');
  const [editNote, setEditNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CandidateProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!selected || !selected.hasPortrait) {
      setDetailPortraitUrl('');
      return;
    }
    let active = true;
    let url = '';
    fetchAuthenticatedImageUrl(`/api/candidate-profiles/${encodeURIComponent(selected.id)}/portrait`)
      .then((u) => {
        if (!active) {
          URL.revokeObjectURL(u);
          return;
        }
        url = u;
        setDetailPortraitUrl(u);
      })
      .catch(() => setDetailPortraitUrl(''));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [selected]);

  const openDetail = (p: CandidateProfile) => {
    setSelected(p);
    setEditStatus(p.status);
    setEditNote(p.adminNote || '');
    setErr('');
  };

  const handleSaveStatus = async () => {
    if (!selected) return;
    setSaving(true);
    setErr('');
    try {
      const res = await apiRequest<{ profile: CandidateProfile }>(
        `/api/candidate-profiles/${encodeURIComponent(selected.id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: editStatus, adminNote: editNote }),
        }
      );
      setSelected(res.profile);
      notifyDataSync('profiles');
      await onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể cập nhật trạng thái.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadDossier = async (p: CandidateProfile) => {
    try {
      await downloadAuthenticatedFile(
        `/api/candidate-profiles/${encodeURIComponent(p.id)}/download`,
        `HO_SO_${p.trackingCode}.html`
      );
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể tải hồ sơ.');
    }
  };

  const handleDownloadPortrait = async (p: CandidateProfile) => {
    try {
      await downloadAuthenticatedFile(
        `/api/candidate-profiles/${encodeURIComponent(p.id)}/portrait?download=1`,
        p.portraitFileName || `${p.trackingCode}.jpg`
      );
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể tải ảnh chân dung.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErr('');
    try {
      await apiRequest(`/api/candidate-profiles/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
      if (selected?.id === deleteTarget.id) setSelected(null);
      setDeleteTarget(null);
      notifyDataSync('profiles');
      await onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể xóa hồ sơ.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const positionOptions = Array.from(
    new Set([
      ...zones.map((z) => z.name),
      ...profiles.map((p) => p.interviewPosition),
    ])
  ).filter(Boolean);

  const filtered = profiles.filter((p) => {
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (positionFilter !== 'ALL' && p.interviewPosition.toUpperCase() !== positionFilter.toUpperCase()) return false;
    if (q.trim()) {
      const term = q.trim().toLowerCase();
      return (
        p.vietnameseName.toLowerCase().includes(term) ||
        p.englishName.toLowerCase().includes(term) ||
        p.trackingCode.toLowerCase().includes(term) ||
        p.candidateSource.toLowerCase().includes(term) ||
        p.interviewPosition.toLowerCase().includes(term)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm tên ứng viên, mã hồ sơ, nguồn..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <div className="sm:col-span-3">
          <select
            value={positionFilter}
            onChange={(e) => setPositionFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="ALL">Tất cả vị trí</option>
            {positionOptions.map((pos) => (
              <option key={pos} value={pos}>{pos}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ProfileStatus)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="ALL">Tất cả trạng thái</option>
            {(Object.keys(PROFILE_STATUS_META) as ProfileStatus[]).map((st) => (
              <option key={st} value={st}>{PROFILE_STATUS_META[st].label}</option>
            ))}
          </select>
        </div>
      </div>

      {err && !selected && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {err}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-4 py-3">Ứng viên</th>
              <th className="px-4 py-3">Vị trí · Nguồn</th>
              <th className="px-4 py-3">Nhà tuyển dụng</th>
              <th className="px-4 py-3">Ngày PV · Gửi</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  Chưa có hồ sơ ứng viên nào khớp bộ lọc.
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const stMeta = PROFILE_STATUS_META[p.status] || PROFILE_STATUS_META.NEW;
                return (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/45">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <PortraitThumb profileId={p.id} name={p.vietnameseName} hasPortrait={p.hasPortrait} />
                        <div>
                          <p className="font-extrabold text-slate-900 dark:text-white">{p.vietnameseName}</p>
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {p.trackingCode}{p.englishName ? ` · ${p.englishName}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-bold text-sky-700 dark:text-sky-300">{p.interviewPosition}</p>
                      <p className="text-slate-500 dark:text-slate-400">Nguồn: {p.candidateSource || '—'}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {p.recruiterUsername}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      <p>PV: {p.interviewDate || '—'}</p>
                      <p className="text-[11px] text-slate-400">{formatDateTimeVi(p.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-bold">
                      <span className={stMeta.colorClass}>{stMeta.label}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(p)}
                          title="Xem chi tiết"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-sky-50 hover:text-sky-700 dark:hover:bg-sky-950/60 cursor-pointer"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadDossier(p)}
                          title="Tải hồ sơ ứng viên"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-sky-50 hover:text-sky-700 dark:hover:bg-sky-950/60 cursor-pointer"
                        >
                          <FileDown className="h-4 w-4" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            title="Xóa hồ sơ"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Profile Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <p className="font-mono text-xs text-sky-600 dark:text-sky-300">
                  {selected.trackingCode} · NTD: {selected.recruiterUsername}
                </p>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {selected.vietnameseName} {selected.englishName ? `(${selected.englishName})` : ''}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {err && (
                <div className="rounded-lg bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                  {err}
                </div>
              )}

              <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                {/* Portrait Column */}
                <div className="md:col-span-4 space-y-3">
                  <div className="overflow-hidden rounded-2xl border-2 border-sky-300 bg-slate-100 aspect-[3/4] flex items-center justify-center dark:border-sky-800 dark:bg-slate-950">
                    {detailPortraitUrl ? (
                      <img
                        src={detailPortraitUrl}
                        alt={`Ảnh chân dung ${selected.vietnameseName}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserIcon className="h-12 w-12 text-slate-400" />
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadDossier(selected)}
                      className="neon-blue-btn inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <FileDown className="h-4 w-4" />
                      Tải hồ sơ ứng viên
                    </button>
                    {selected.hasPortrait && (
                      <button
                        type="button"
                        onClick={() => handleDownloadPortrait(selected)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Tải ảnh chân dung
                      </button>
                    )}
                  </div>
                </div>

                {/* Data Column */}
                <div className="md:col-span-8 space-y-5">
                  <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <InfoRow label="1. Tên tiếng Việt" value={selected.vietnameseName} />
                    <InfoRow label="2. Tên tiếng Anh" value={selected.englishName} />
                    <InfoRow label="3. Ngày/Tháng/Năm sinh" value={selected.dateOfBirth} />
                    <InfoRow label="4. Vị trí phỏng vấn" value={selected.interviewPosition} />
                    <InfoRow label="5. Biết tiếng Trung không?" value={selected.knowsChinese} />
                    <InfoRow label="Liên hệ SĐT / Telegram" value={`${selected.phone || '—'} ${selected.telegramUsername ? `(@${selected.telegramUsername})` : ''}`} />
                    <InfoRow label="7. Hiện tại ở đâu?" value={selected.currentLocation} />
                    <InfoRow label="8. Ngày phỏng vấn" value={selected.interviewDate} />
                    <InfoRow label="9. Nguồn ứng viên" value={selected.candidateSource} />
                    <InfoRow label="Thời gian gửi hồ sơ" value={formatDateTimeVi(selected.createdAt)} />
                  </dl>

                  <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      6. Kinh nghiệm làm việc ({selected.experiences.length})
                    </h4>
                    {selected.experiences.length === 0 ? (
                      <p className="mt-2 text-sm text-slate-500">Không khai báo kinh nghiệm.</p>
                    ) : (
                      <div className="mt-2.5 space-y-2.5">
                        {selected.experiences.map((ex, i) => (
                          <div key={i} className="rounded-xl border border-sky-100 bg-sky-50/50 p-3 text-xs space-y-1 dark:border-sky-900 dark:bg-sky-950/30">
                            <p className="font-bold text-slate-900 dark:text-white">
                              #{i + 1} · {ex.companyName || '—'} ({ex.timeRange || '—'})
                            </p>
                            <p className="text-slate-700 dark:text-slate-300">Vị trí: {ex.position || '—'} · Nơi làm việc: {ex.workLocation || '—'}</p>
                            <p className="text-slate-500 dark:text-slate-400">Lý do nghỉ: {ex.leaveReason || '—'}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <dl className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2 dark:border-slate-800">
                    <InfoRow label="Thành tích gần nhất" value={selected.recentAchievement} />
                    <InfoRow label="Kinh nghiệm TT / Chủ quản" value={selected.supervisorExperience} />
                    <InfoRow label="KPI cá nhân TT / Chủ quản" value={selected.supervisorKpi} />
                    <InfoRow label="Chỉ số bình quân tháng" value={selected.avgMonthlyHires} />
                    <InfoRow label="Chỉ số tháng cao nhất" value={selected.peakMonthlyHires} />
                    <InfoRow label="Ưu điểm ứng viên" value={selected.strengths} />
                    <InfoRow label="Kênh TikTok tuyển dụng" value={selected.hasTiktokChannel} />
                    <InfoRow label="Nhóm/Kênh Telegram" value={selected.hasTelegramChannel} />
                    <InfoRow label="Thời gian nhận việc" value={selected.availableStartDate} />
                    <InfoRow label="HR đã tư vấn KPI QH88" value={selected.hrConsultedQh88Kpi} />
                    <InfoRow label="Nắm hết KPI QH88 chưa?" value={selected.understandsQh88Kpi} />
                  </dl>

                  {/* Update Status Box */}
                  <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 space-y-3 dark:border-sky-800 dark:bg-sky-950/35">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                      Cập nhật trạng thái xét duyệt
                    </h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as ProfileStatus)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {(Object.keys(PROFILE_STATUS_META) as ProfileStatus[]).map((st) => (
                          <option key={st} value={st}>{PROFILE_STATUS_META[st].label}</option>
                        ))}
                      </select>
                      <input
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        placeholder="Ghi chú nội bộ HR..."
                        className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveStatus}
                      disabled={saving}
                      className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving ? 'Đang lưu...' : 'Lưu trạng thái'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa hồ sơ ứng viên"
        message={
          deleteTarget
            ? `Bạn chắc chắn muốn xóa vĩnh viễn hồ sơ ${deleteTarget.trackingCode} (${deleteTarget.vietnameseName})?`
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

function InfoRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/60">
      <dt className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100 break-words">
        {value && value.trim() ? value : '—'}
      </dd>
    </div>
  );
}
