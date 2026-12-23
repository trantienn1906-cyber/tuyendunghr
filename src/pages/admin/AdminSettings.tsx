import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Lock, Save } from 'lucide-react';
import { apiRequest } from '../../api';
import { ACCENT_OPTIONS, useTheme } from '../../contexts/ThemeContext';
import { notifyDataSync } from '../../utils/sync';
import type { AccentKey, PortalConfig, SiteSettings } from '../../types';

interface AdminSettingsProps {
  settings: SiteSettings | null;
  portalConfig: PortalConfig;
  onSaved: (next: SiteSettings) => void;
  onPortalConfigSaved: (next: PortalConfig) => void;
}

export function AdminSettings({ settings, portalConfig, onSaved, onPortalConfigSaved }: AdminSettingsProps) {
  const { setAccent } = useTheme();
  const [form, setForm] = useState<SiteSettings | null>(settings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Portal config state (Admin-only exchange rate & recruiter username)
  const [rateInput, setRateInput] = useState<string>(String(portalConfig.usdtToVndRate || 25500));
  const [recruiterInput, setRecruiterInput] = useState<string>(portalConfig.recruiterUsername || '@hrcnd_admin');
  const [portalSaving, setPortalSaving] = useState(false);
  const [portalMsg, setPortalMsg] = useState('');
  const [portalErr, setPortalErr] = useState('');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    setRateInput(String(portalConfig.usdtToVndRate || 25500));
    setRecruiterInput(portalConfig.recruiterUsername || '@hrcnd_admin');
  }, [portalConfig]);

  const handleSavePortalConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setPortalMsg('');
    setPortalErr('');
    const numRate = Number(rateInput);
    if (!Number.isFinite(numRate) || numRate < 1000) {
      setPortalErr('Tỷ giá USDT/VND phải lớn hơn hoặc bằng 1,000 VND.');
      return;
    }
    const cleanRecruiter = recruiterInput.trim();
    if (cleanRecruiter.length < 2) {
      setPortalErr('Vui lòng nhập Username nhà tuyển dụng hợp lệ.');
      return;
    }
    setPortalSaving(true);
    try {
      const res = await apiRequest<{ config: PortalConfig }>('/api/portal/config', {
        method: 'PATCH',
        body: JSON.stringify({
          usdtToVndRate: Math.round(numRate),
          recruiterUsername: cleanRecruiter.startsWith('@') ? cleanRecruiter : `@${cleanRecruiter}`,
        }),
      });
      onPortalConfigSaved(res.config);
      notifyDataSync('portal');
      setPortalMsg('Đã cập nhật tỷ giá USDT/VND và Username nhà tuyển dụng trên toàn hệ thống.');
    } catch (error) {
      setPortalErr(error instanceof Error ? error.message : 'Không thể cập nhật cấu hình sảnh.');
    } finally {
      setPortalSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const payload: SiteSettings = {
        ...form,
        kpiTargets: {
          monthlyCvTarget: Number(form.kpiTargets.monthlyCvTarget) || 120,
          monthlyInterviewTarget: Number(form.kpiTargets.monthlyInterviewTarget) || 45,
          monthlyHiredTarget: Number(form.kpiTargets.monthlyHiredTarget) || 12,
          targetConversionRate: Number(form.kpiTargets.targetConversionRate) || 10,
        },
      };
      const res = await apiRequest<{ settings: SiteSettings }>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setAccent(res.settings.defaultAccent);
      onSaved(res.settings);
      setMsg('Đã lưu cấu hình hệ thống và mục tiêu KPI thành công.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Không thể lưu cấu hình.');
    } finally {
      setSaving(false);
    }
  };

  const previewRate = Number(rateInput) > 0 ? Number(rateInput) : 25500;

  return (
    <div className="max-w-3xl space-y-6">
      {/* Admin-only Exchange Rate & Recruiter Username Panel */}
      <form
        onSubmit={handleSavePortalConfig}
        className="neon-outline-panel rounded-2xl bg-gradient-to-br from-sky-50/90 to-white p-6 space-y-4 dark:from-[#0d2248] dark:to-slate-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#0f2b5c] dark:text-white flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-sky-600 dark:text-sky-300" />
              Tỷ giá USDT/VND & Username nhà tuyển dụng
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-sky-100/80">
              Chỉ Admin mới có quyền chỉnh sửa. Mọi thay đổi được đồng bộ tự động trên toàn bộ sảnh tuyển dụng và biểu mẫu ứng viên.
            </p>
          </div>
          <Lock className="h-4 w-4 shrink-0 text-sky-500" />
        </div>

        {portalMsg && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {portalMsg}
          </div>
        )}
        {portalErr && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
            {portalErr}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">
              Tỷ giá 1 USDT sang VND *
            </label>
            <input
              type="number"
              required
              min={1000}
              step={1}
              value={rateInput}
              onChange={(e) => setRateInput(e.target.value)}
              className="mt-1 w-full rounded-xl border border-sky-300 bg-white px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 dark:border-sky-700 dark:bg-slate-950 dark:text-white"
            />
            <p className="mt-1 font-mono text-[11px] text-sky-700 dark:text-sky-300 tabular-nums">
              Ví dụ: 1,000 USDT = {new Intl.NumberFormat('vi-VN').format(Math.round(1000 * previewRate))} VND
            </p>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#0f2b5c] dark:text-sky-100">
              Username nhà tuyển dụng hiển thị đầu Form *
            </label>
            <input
              required
              value={recruiterInput}
              onChange={(e) => setRecruiterInput(e.target.value)}
              placeholder="@hrcnd_admin"
              className="mt-1 w-full rounded-xl border border-sky-300 bg-white px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 dark:border-sky-700 dark:bg-slate-950 dark:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-sky-200/70">
              Người dùng thường chỉ xem được, không thể chỉnh sửa.
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={portalSaving}
          className="neon-blue-btn inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {portalSaving ? 'Đang cập nhật...' : 'Lưu tỷ giá & Username NTD'}
        </button>
      </form>

      {!form ? (
        <div className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-900" />
      ) : (
      <form onSubmit={handleSave} className="space-y-6">
        {msg && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            {msg}
          </div>
        )}
        {err && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
            {err}
          </div>
        )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Thông tin trang chủ & Liên hệ</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Tên thương hiệu</label>
            <input
              required
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Màu sắc mặc định</label>
            <select
              value={form.defaultAccent}
              onChange={(e) => setForm({ ...form, defaultAccent: e.target.value as AccentKey })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {ACCENT_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Tiêu đề chính trang chủ</label>
          <input
            required
            value={form.heroHeadline}
            onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mô tả giới thiệu</label>
          <textarea
            rows={2}
            required
            value={form.heroSubtitle}
            onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Hotline tuyển dụng</label>
            <input
              required
              value={form.hotline}
              onChange={(e) => setForm({ ...form, hotline: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Email liên hệ</label>
            <input
              type="email"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Địa chỉ văn phòng</label>
            <input
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Giờ làm việc</label>
            <input
              required
              value={form.workingHours}
              onChange={(e) => setForm({ ...form, workingHours: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Chỉ tiêu KPI tuyển dụng hằng tháng</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mục tiêu CV</label>
            <input
              type="number"
              min={1}
              value={form.kpiTargets.monthlyCvTarget}
              onChange={(e) => setForm({ ...form, kpiTargets: { ...form.kpiTargets, monthlyCvTarget: Number(e.target.value) } })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Phỏng vấn</label>
            <input
              type="number"
              min={1}
              value={form.kpiTargets.monthlyInterviewTarget}
              onChange={(e) => setForm({ ...form, kpiTargets: { ...form.kpiTargets, monthlyInterviewTarget: Number(e.target.value) } })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Nhận việc</label>
            <input
              type="number"
              min={1}
              value={form.kpiTargets.monthlyHiredTarget}
              onChange={(e) => setForm({ ...form, kpiTargets: { ...form.kpiTargets, monthlyHiredTarget: Number(e.target.value) } })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Tỷ lệ đạt (%)</label>
            <input
              type="number"
              min={1}
              max={100}
              value={form.kpiTargets.targetConversionRate}
              onChange={(e) => setForm({ ...form, kpiTargets: { ...form.kpiTargets, targetConversionRate: Number(e.target.value) } })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-60 cursor-pointer"
      >
        <Save className="h-4 w-4" />
        {saving ? 'Đang lưu...' : 'Lưu cài đặt & KPI'}
      </button>
      </form>
      )}
    </div>
  );
}
