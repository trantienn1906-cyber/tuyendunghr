import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../api';
import {
  JOB_CATEGORIES,
  JOB_STATUS_LABELS,
  formatDateVi,
  type Job,
  type JobCategory,
  type JobStatus,
} from '../../types';

interface AdminJobsProps {
  jobs: Job[];
  isAdmin: boolean;
  onRefresh: () => void;
}

const emptyForm = {
  code: '',
  title: '',
  category: 'HR' as JobCategory,
  location: 'TP.HCM (Quận 3)',
  employmentType: 'Toàn thời gian',
  experience: '1 – 2 năm',
  salaryMin: 12000000,
  salaryMax: 20000000,
  salaryDisplay: '12 – 20 triệu/tháng',
  probationSalary: '10 – 16 triệu/tháng',
  officialSalary: '12 – 20 triệu/tháng',
  commissionBonus: 'Thưởng KPI theo tháng + lương tháng 13',
  workShift: '08:30 – 17:30 (nghỉ trưa 12:00 – 13:00)',
  daysOffPerMonth: '6 ngày/tháng',
  workMode: 'Offline',
  headcount: 1,
  deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  description: '',
  requirements: '',
  benefits: '',
  status: 'OPEN' as JobStatus,
  isFeatured: false,
};

export function AdminJobs({ jobs, isAdmin, onRefresh }: AdminJobsProps) {
  const [filterCat, setFilterCat] = useState<'ALL' | JobCategory>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const visibleJobs = filterCat === 'ALL' ? jobs : jobs.filter((j) => j.category === filterCat);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (job: Job) => {
    setEditingId(job.id);
    setForm({
      code: job.code,
      title: job.title,
      category: job.category,
      location: job.location,
      employmentType: job.employmentType,
      experience: job.experience,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      salaryDisplay: job.salaryDisplay,
      probationSalary: job.probationSalary || '',
      officialSalary: job.officialSalary || '',
      commissionBonus: job.commissionBonus || '',
      workShift: job.workShift || '',
      daysOffPerMonth: job.daysOffPerMonth || '',
      workMode: job.workMode || 'Offline',
      headcount: job.headcount,
      deadline: job.deadline,
      description: job.description,
      requirements: job.requirements,
      benefits: job.benefits,
      status: job.status,
      isFeatured: job.isFeatured,
    });
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        salaryMin: Number(form.salaryMin) || 0,
        salaryMax: Number(form.salaryMax) || 0,
        headcount: Number(form.headcount) || 1,
      };
      if (editingId) {
        await apiRequest(`/api/jobs/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/jobs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu bài tuyển dụng.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (job: Job, status: JobStatus) => {
    try {
      await apiRequest(`/api/jobs/${job.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi trạng thái.');
    }
  };

  const handleDelete = async (job: Job) => {
    if (!window.confirm(`Bạn chắc chắn muốn xóa bài "${job.title}" và toàn bộ hồ sơ liên quan?`)) return;
    try {
      await apiRequest(`/api/jobs/${job.id}`, { method: 'DELETE' });
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa bài tuyển dụng.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setFilterCat('ALL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              filterCat === 'ALL' ? 'bg-[var(--brand)] text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            Tất cả ({jobs.length})
          </button>
          {JOB_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                filterCat === cat ? 'bg-[var(--brand)] text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Đăng bài tuyển dụng
        </button>
      </div>

      {error && !modalOpen && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-4 py-3">Vị trí / Mã tin</th>
              <th className="px-4 py-3">Phòng ban</th>
              <th className="px-4 py-3">Mức lương</th>
              <th className="px-4 py-3 text-right">CV</th>
              <th className="px-4 py-3">Hạn nộp</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleJobs.map((job) => (
              <tr key={job.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900 dark:text-white">{job.title}</p>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {job.code} · {job.location} · Tuyển {job.headcount}
                  </p>
                </td>
                <td className="px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {job.category}
                </td>
                <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                  {job.salaryDisplay}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                  {job.applicationCount}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {formatDateVi(job.deadline)}
                </td>
                <td className="px-4 py-3">
                  <select
                    value={job.status}
                    onChange={(e) => handleQuickStatus(job, e.target.value as JobStatus)}
                    className={`rounded-md border border-slate-200 bg-transparent px-2 py-1 text-xs font-semibold dark:border-slate-700 ${JOB_STATUS_LABELS[job.status]?.colorClass || ''}`}
                  >
                    <option value="OPEN" className="text-slate-900">Đang tuyển</option>
                    <option value="PAUSED" className="text-slate-900">Tạm dừng</option>
                    <option value="CLOSED" className="text-slate-900">Đã đóng</option>
                  </select>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(job)}
                      title="Chỉnh sửa"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[var(--brand-text)] dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDelete(job)}
                        title="Xóa"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create/Edit Job Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingId ? 'Chỉnh sửa bài tuyển dụng' : 'Đăng bài tuyển dụng mới'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-4">
              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Tiêu đề vị trí *</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Phòng ban *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as JobCategory })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {JOB_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mức lương hiển thị *</label>
                  <input
                    required
                    value={form.salaryDisplay}
                    onChange={(e) => setForm({ ...form, salaryDisplay: e.target.value })}
                    placeholder="15 – 25 triệu/tháng"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Địa điểm *</label>
                  <input
                    required
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Hạn nộp *</label>
                  <input
                    type="date"
                    required
                    value={form.deadline}
                    onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Số lượng</label>
                  <input
                    type="number"
                    min={1}
                    value={form.headcount}
                    onChange={(e) => setForm({ ...form, headcount: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Kinh nghiệm</label>
                  <input
                    value={form.experience}
                    onChange={(e) => setForm({ ...form, experience: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Lương tối đa (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000000}
                    value={form.salaryMax}
                    onChange={(e) => setForm({ ...form, salaryMax: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Trạng thái</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as JobStatus })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="OPEN">Đang tuyển</option>
                    <option value="PAUSED">Tạm dừng</option>
                    <option value="CLOSED">Đã đóng</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Lương thử việc</label>
                  <input
                    value={form.probationSalary}
                    onChange={(e) => setForm({ ...form, probationSalary: e.target.value })}
                    placeholder="85% lương chính thức"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Lương chính thức</label>
                  <input
                    value={form.officialSalary}
                    onChange={(e) => setForm({ ...form, officialSalary: e.target.value })}
                    placeholder="14 – 22 triệu/tháng"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Hình thức làm việc</label>
                  <select
                    value={form.workMode}
                    onChange={(e) => setForm({ ...form, workMode: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="Offline">Offline</option>
                    <option value="Online">Online</option>
                    <option value="Hybrid (Online & Offline)">Hybrid (Online & Offline)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Ca làm việc & giờ nghỉ</label>
                  <input
                    value={form.workShift}
                    onChange={(e) => setForm({ ...form, workShift: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Số ngày nghỉ trong tháng</label>
                  <input
                    value={form.daysOffPerMonth}
                    onChange={(e) => setForm({ ...form, daysOffPerMonth: e.target.value })}
                    placeholder="6 ngày/tháng"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Hoa hồng, KPI, thưởng</label>
                <input
                  value={form.commissionBonus}
                  onChange={(e) => setForm({ ...form, commissionBonus: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Mô tả công việc *</label>
                <textarea
                  rows={3}
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Yêu cầu ứng viên (mỗi ý 1 dòng) *</label>
                <textarea
                  rows={3}
                  required
                  value={form.requirements}
                  onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Quyền lợi (mỗi ý 1 dòng) *</label>
                <textarea
                  rows={2}
                  required
                  value={form.benefits}
                  onChange={(e) => setForm({ ...form, benefits: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                  className="rounded border-slate-300"
                />
                Hiển thị ưu tiên ở đầu trang chủ
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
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
                  className="rounded-lg bg-[var(--brand)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu bài tuyển dụng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
