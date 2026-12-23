import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { apiRequest } from '../../api';
import { ACCENT_OPTIONS, useTheme } from '../../contexts/ThemeContext';
import type { AccentKey, SiteSettings } from '../../types';

interface AdminSettingsProps {
  settings: SiteSettings | null;
  onSaved: (next: SiteSettings) => void;
}

export function AdminSettings({ settings, onSaved }: AdminSettingsProps) {
  const { setAccent } = useTheme();
  const [form, setForm] = useState<SiteSettings | null>(settings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  if (!form) {
    return <div className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-900" />;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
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

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-6">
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
  );
}
