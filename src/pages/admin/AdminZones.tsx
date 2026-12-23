import React, { useState } from 'react';
import { Eye, Pencil, Plus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../api';
import { ConfirmModal } from '../../components/ConfirmModal';
import { notifyDataSync } from '../../utils/sync';
import {
  ZONE_AVATAR_OPTIONS,
  formatUsdt,
  formatVnd,
  getZoneAvatarUrl,
  type PortalConfig,
  type RecruitmentZone,
  type ZoneAvatarKey,
} from '../../types';

interface AdminZonesProps {
  zones: RecruitmentZone[];
  portalConfig: PortalConfig;
  onRefresh: () => Promise<void> | void;
  onPreviewZone?: (zone: RecruitmentZone) => void;
}

interface ZoneFormState {
  id?: string;
  code: string;
  name: string;
  shortSubtitle: string;
  avatarKey: ZoneAvatarKey;
  sortOrder: number;
  isPrimaryGrid: boolean;
  ageRequirement: string;
  baseSalaryUsdt: number;
  baseSalaryNote: string;
  bonusUsdt: number;
  bonusText: string;
  allowanceUsdt: number;
  allowanceText: string;
  daysOff: string;
  offSchedule: string;
  requirements: string;
  description: string;
  isActive: boolean;
}

const DEFAULT_FORM: ZoneFormState = {
  code: '',
  name: '',
  shortSubtitle: '',
  avatarKey: 'hr',
  sortOrder: 6,
  isPrimaryGrid: false,
  ageRequirement: '18 – 35 tuổi',
  baseSalaryUsdt: 800,
  baseSalaryNote: 'Lương cứng nhận đủ theo ngày công',
  bonusUsdt: 200,
  bonusText: 'Thưởng KPI và hiệu suất theo tháng',
  allowanceUsdt: 100,
  allowanceText: 'Phụ cấp chuyên cần & thiết bị',
  daysOff: '4 ngày / tháng',
  offSchedule: 'Đăng ký OFF linh hoạt trước 2 ngày',
  requirements: 'Chăm chỉ, có tinh thần trách nhiệm\nThành thạo máy tính hoặc điện thoại',
  description: 'Triển khai công việc theo hướng dẫn quản lý\nBáo cáo kết quả định kỳ hằng ngày',
  isActive: true,
};

export function AdminZones({ zones, portalConfig, onRefresh, onPreviewZone }: AdminZonesProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ZoneFormState>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<RecruitmentZone | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openCreate = () => {
    setErr('');
    setForm({
      ...DEFAULT_FORM,
      sortOrder: zones.length + 1,
    });
    setModalOpen(true);
  };

  const openEdit = (z: RecruitmentZone) => {
    setErr('');
    setForm({
      id: z.id,
      code: z.code,
      name: z.name,
      shortSubtitle: z.shortSubtitle,
      avatarKey: (['hr', 'sale', 'seo', 'telesale', 'it'].includes(z.avatarKey) ? z.avatarKey : 'hr') as ZoneAvatarKey,
      sortOrder: z.sortOrder,
      isPrimaryGrid: z.isPrimaryGrid,
      ageRequirement: z.ageRequirement,
      baseSalaryUsdt: z.baseSalaryUsdt,
      baseSalaryNote: z.baseSalaryNote,
      bonusUsdt: z.bonusUsdt,
      bonusText: z.bonusText,
      allowanceUsdt: z.allowanceUsdt,
      allowanceText: z.allowanceText,
      daysOff: z.daysOff,
      offSchedule: z.offSchedule,
      requirements: z.requirements,
      description: z.description,
      isActive: z.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        shortSubtitle: form.shortSubtitle.trim(),
        avatarKey: form.avatarKey,
        sortOrder: Number(form.sortOrder) || 1,
        isPrimaryGrid: form.isPrimaryGrid,
        ageRequirement: form.ageRequirement.trim(),
        baseSalaryUsdt: Number(form.baseSalaryUsdt) || 0,
        baseSalaryNote: form.baseSalaryNote.trim(),
        bonusUsdt: Number(form.bonusUsdt) || 0,
        bonusText: form.bonusText.trim(),
        allowanceUsdt: Number(form.allowanceUsdt) || 0,
        allowanceText: form.allowanceText.trim(),
        daysOff: form.daysOff.trim(),
        offSchedule: form.offSchedule.trim(),
        requirements: form.requirements.trim(),
        description: form.description.trim(),
        isActive: form.isActive,
      };
      if (form.id) {
        await apiRequest(`/api/zones/${form.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/zones', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      notifyDataSync('zones');
      await onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể lưu khu vực tuyển dụng.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErr('');
    try {
      await apiRequest(`/api/zones/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      notifyDataSync('zones');
      await onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể xóa khu vực.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Quản lý tất cả khu vực tuyển dụng tại sảnh (mặc định 5 khu vực và có thể mở rộng không giới hạn). Tỷ giá quy đổi hiện tại: <strong className="font-mono text-sky-700 dark:text-sky-300">1 USDT = {new Intl.NumberFormat('vi-VN').format(portalConfig.usdtToVndRate)} VND</strong>.
        </p>
        <button
          type="button"
          onClick={openCreate}
          className="neon-blue-btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Thêm khu vực mới
        </button>
      </div>

      {err && !modalOpen && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {zones.map((z) => (
          <div
            key={z.id}
            className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row dark:border-slate-800 dark:bg-slate-900"
          >
            <img
              src={getZoneAvatarUrl(z.avatarKey)}
              alt={z.name}
              referrerPolicy="no-referrer"
              className="h-24 w-24 shrink-0 rounded-xl object-cover border border-sky-200 dark:border-sky-800"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {z.name}
                </h3>
                <span
                  className={`text-xs font-bold ${
                    z.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {z.isActive ? 'Đang hiển thị' : 'Đang ẩn'}
                </span>
              </div>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Mã: {z.code} · Thứ tự: {z.sortOrder} · {z.isPrimaryGrid ? 'Ô chính 2×2' : 'Khu vực phụ / mở rộng'} · {z.profileCount} hồ sơ
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-200 tabular-nums">
                Lương CB: <strong className="font-mono">{formatUsdt(z.baseSalaryUsdt)}</strong> ({formatVnd(z.baseSalaryUsdt, portalConfig.usdtToVndRate)})
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Tuổi: {z.ageRequirement} · Nghỉ: {z.daysOff}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                {onPreviewZone && (
                  <button
                    type="button"
                    onClick={() => onPreviewZone(z)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-950/50 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Xem
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(z)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Chỉnh sửa
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(z)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {form.id ? `Chỉnh sửa khu vực: ${form.name}` : 'Thêm khu vực tuyển dụng mới'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5">
              {err && (
                <p className="rounded-lg bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                  {err}
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Tên khu vực *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Ví dụ: CSKH ONLINE"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mã khu vực *</label>
                  <input
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="Ví dụ: CSKH_ONLINE"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Thứ tự hiển thị</label>
                  <input
                    type="number"
                    min={1}
                    value={form.sortOrder}
                    onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mô tả ngắn trên thẻ sảnh</label>
                <input
                  required
                  value={form.shortSubtitle}
                  onChange={(e) => setForm({ ...form, shortSubtitle: e.target.value })}
                  placeholder="Tóm tắt hấp dẫn trong 1 dòng..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {/* 3D Avatar Picker */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Chọn nhân vật 3D / robot đại diện
                </label>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                  {ZONE_AVATAR_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setForm({ ...form, avatarKey: opt.key })}
                      className={`overflow-hidden rounded-xl border-2 p-1 text-center transition cursor-pointer ${
                        form.avatarKey === opt.key
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/60'
                          : 'border-slate-200 hover:border-sky-300 dark:border-slate-700'
                      }`}
                    >
                      <img
                        src={getZoneAvatarUrl(opt.key)}
                        alt={opt.label}
                        referrerPolicy="no-referrer"
                        className="aspect-square w-full rounded-lg object-cover"
                      />
                      <p className="mt-1 truncate text-[10px] font-bold text-slate-700 dark:text-slate-200">
                        {opt.label.replace('Robot & ', '').replace('Robot ', '')}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Lương cơ bản (USDT) *</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={form.baseSalaryUsdt}
                    onChange={(e) => setForm({ ...form, baseSalaryUsdt: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <p className="mt-1 font-mono text-[11px] text-sky-600 dark:text-sky-400">
                    ≈ {formatVnd(form.baseSalaryUsdt, portalConfig.usdtToVndRate)}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Tiền thưởng (USDT)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.bonusUsdt}
                    onChange={(e) => setForm({ ...form, bonusUsdt: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <p className="mt-1 font-mono text-[11px] text-sky-600 dark:text-sky-400">
                    ≈ {formatVnd(form.bonusUsdt, portalConfig.usdtToVndRate)}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Phụ cấp (USDT)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.allowanceUsdt}
                    onChange={(e) => setForm({ ...form, allowanceUsdt: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <p className="mt-1 font-mono text-[11px] text-sky-600 dark:text-sky-400">
                    ≈ {formatVnd(form.allowanceUsdt, portalConfig.usdtToVndRate)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Ghi chú lương cơ bản</label>
                  <input
                    value={form.baseSalaryNote}
                    onChange={(e) => setForm({ ...form, baseSalaryNote: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Chi tiết thưởng</label>
                  <input
                    value={form.bonusText}
                    onChange={(e) => setForm({ ...form, bonusText: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Chi tiết phụ cấp</label>
                  <input
                    value={form.allowanceText}
                    onChange={(e) => setForm({ ...form, allowanceText: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Độ tuổi yêu cầu *</label>
                  <input
                    required
                    value={form.ageRequirement}
                    onChange={(e) => setForm({ ...form, ageRequirement: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Ngày nghỉ *</label>
                  <input
                    required
                    value={form.daysOff}
                    onChange={(e) => setForm({ ...form, daysOff: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Lịch OFF *</label>
                  <input
                    required
                    value={form.offSchedule}
                    onChange={(e) => setForm({ ...form, offSchedule: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Yêu cầu công việc (mỗi dòng 1 ý)</label>
                  <textarea
                    rows={4}
                    required
                    value={form.requirements}
                    onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mô tả công việc (mỗi dòng 1 ý)</label>
                  <textarea
                    rows={4}
                    required
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPrimaryGrid}
                    onChange={(e) => setForm({ ...form, isPrimaryGrid: e.target.checked })}
                    className="h-4 w-4 accent-sky-600"
                  />
                  Hiển thị trong lưới chính 2×2
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-4 w-4 accent-sky-600"
                  />
                  Hiển thị công khai tại Sảnh tuyển dụng
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="neon-blue-btn rounded-xl px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Đang lưu...' : form.id ? 'Lưu thay đổi' : 'Tạo khu vực'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa khu vực tuyển dụng"
        message={
          deleteTarget
            ? `Bạn chắc chắn muốn xóa khu vực "${deleteTarget.name}"? Thay đổi sẽ được đồng bộ ngay trên sảnh ứng viên.`
            : ''
        }
        confirmLabel="Xóa khu vực"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
