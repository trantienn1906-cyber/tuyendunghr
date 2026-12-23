import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Upload, X } from 'lucide-react';
import { apiRequest } from '../api';
import { useAuth } from '../contexts/AuthContext';
import { TelegramIcon } from './TelegramIcon';
import type { Job } from '../types';

interface ApplyModalProps {
  job: Job | null;
  allJobs: Job[];
  onClose: () => void;
  onSubmitted: () => void;
}

export function ApplyModal({ job, allJobs, onClose, onSubmitted }: ApplyModalProps) {
  const { user } = useAuth();
  const [selectedJobId, setSelectedJobId] = useState('');
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [telegramUsername, setTelegramUsername] = useState('');
  const [email, setEmail] = useState('');
  const [expectedSalary, setExpectedSalary] = useState('');
  const [experienceSummary, setExperienceSummary] = useState('');
  const [cvUrl, setCvUrl] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successCode, setSuccessCode] = useState<string | null>(null);

  useEffect(() => {
    if (job) {
      setSelectedJobId(job.id);
      setFullName(user?.fullName || '');
      setDateOfBirth('');
      setPhone(user?.telegramPhone || user?.phone || '');
      setTelegramUsername((user?.telegramUsername || '').replace(/^@+/, ''));
      setEmail(user?.email || '');
      setExpectedSalary('');
      setExperienceSummary('');
      setCvUrl('');
      setCoverLetter('');
      setCvFile(null);
      setError('');
      setSuccessCode(null);
    }
  }, [job, user]);

  if (!job) return null;

  const activeJob = allJobs.find((j) => j.id === selectedJobId) || job;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('jobId', activeJob.id);
      formData.append('fullName', fullName);
      formData.append('dateOfBirth', dateOfBirth);
      formData.append('phone', phone);
      formData.append('telegramUsername', telegramUsername.replace(/^@+/, ''));
      formData.append('email', email);
      formData.append('expectedSalary', expectedSalary);
      formData.append('experienceSummary', experienceSummary);
      formData.append('cvUrl', cvUrl);
      formData.append('coverLetter', coverLetter);
      if (cvFile) {
        formData.append('cvFile', cvFile);
      }

      const res = await apiRequest<{ trackingCode: string }>('/api/applications', {
        method: 'POST',
        body: formData,
      });
      setSuccessCode(res.trackingCode);
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi hồ sơ ứng tuyển.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900 animate-page-in">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Biểu mẫu ứng tuyển · {activeJob.category}
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              Điền thông tin CV
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="btn-bounce flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {successCode ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600 dark:text-emerald-400" />
            <h3 className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white">
              Gửi hồ sơ thành công!
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Cảm ơn bạn đã ứng tuyển vị trí <span className="font-semibold">{activeJob.title}</span>. Phòng Nhân sự HR - CND sẽ liên hệ qua điện thoại hoặc Telegram sớm nhất.
            </p>
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs text-slate-500 dark:text-slate-400">Mã tra cứu hồ sơ của bạn</p>
              <p className="mt-1 font-mono text-2xl font-bold tracking-wider text-[var(--brand-text)] tabular-nums">
                {successCode}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {user
                  ? 'Hồ sơ đã được lưu trực tiếp trong mục Hồ sơ của tôi.'
                  : 'Hãy lưu lại mã này cùng 4 số cuối điện thoại để tra cứu tiến độ ứng tuyển.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-bounce mt-6 rounded-xl bg-[var(--brand)] px-7 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
            >
              Hoàn tất
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Vị trí ứng tuyển *
              </label>
              <select
                required
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {allJobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    [{j.category}] {j.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Họ và tên *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nguyễn Thị Lan"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ngày sinh *
                </label>
                <input
                  type="date"
                  required
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Số điện thoại *
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
                    <TelegramIcon className="h-4 w-4" />
                  </span>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0901234567"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Username Telegram *
                </label>
                <div className="mt-1.5 flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[var(--brand)] focus-within:ring-2 focus-within:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950">
                  <span className="select-none border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-[#229ED9] dark:border-slate-800 dark:bg-slate-900">
                    @
                  </span>
                  <input
                    type="text"
                    required
                    value={telegramUsername}
                    onChange={(e) => setTelegramUsername(e.target.value.replace(/^@+/, ''))}
                    placeholder="ten_telegram"
                    className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-900 focus:outline-none dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mức lương mong muốn
                </label>
                <input
                  type="text"
                  value={expectedSalary}
                  onChange={(e) => setExpectedSalary(e.target.value)}
                  placeholder="Ví dụ: 18 triệu"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email liên hệ (không bắt buộc)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Có thể bỏ trống"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Kinh nghiệm làm việc *
              </label>
              <textarea
                rows={3}
                required
                value={experienceSummary}
                onChange={(e) => setExperienceSummary(e.target.value)}
                placeholder="Số năm kinh nghiệm, công việc từng đảm nhận, thành tựu nổi bật..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tải lên tệp CV (PDF, DOC, DOCX, TXT · tối đa 5 MB)
              </label>
              <label className="btn-bounce mt-1.5 flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3.5 text-sm hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]/50 dark:border-slate-700 dark:bg-slate-950">
                <div className="flex items-center gap-3 min-w-0">
                  {cvFile ? (
                    <FileText className="h-5 w-5 shrink-0 text-[var(--brand-text)]" />
                  ) : (
                    <Upload className="h-5 w-5 shrink-0 text-slate-400" />
                  )}
                  <span className="truncate text-slate-700 dark:text-slate-200">
                    {cvFile ? cvFile.name : 'Chọn tệp CV từ máy tính hoặc điện thoại'}
                  </span>
                </div>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt"
                  className="hidden"
                  onChange={(e) => setCvFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Hoặc đường dẫn CV / Portfolio (tùy chọn)
              </label>
              <input
                type="url"
                value={cvUrl}
                onChange={(e) => setCvUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-bounce rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-bounce rounded-xl bg-[var(--brand)] px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[var(--brand-hover)] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Đang gửi hồ sơ...' : 'GỬI HỒ SƠ'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
