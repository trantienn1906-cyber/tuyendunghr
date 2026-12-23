import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import 'dotenv/config';

import {
  db,
  initDatabase,
  needsAdminSetup,
  UPLOAD_DIR,
} from './server/db.ts';
import {
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashSessionToken,
  getSessionExpiryIso,
  extractTokenFromRequest,
  setSessionCookie,
  clearSessionCookie,
  isSameOriginOrCustomHeader,
  sanitizeExternalUrl,
  normalizeUsername,
  normalizeTelegramUsername,
  generateTrackingCode,
  createRateLimiter,
} from './server/auth.ts';

type UserRole = 'ADMIN' | 'HR' | 'CANDIDATE';

interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  email: string;
  telegramPhone: string;
  telegramUsername: string;
  role: UserRole;
  status: 'ACTIVE' | 'LOCKED';
  createdAt: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  authSource?: 'bearer' | 'cookie';
  sessionTokenHash?: string;
}

initDatabase();

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers (never set X-Frame-Options so AI Studio iframe preview works properly)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const authRateLimit = createRateLimiter(25, 15 * 60 * 1000);
const trackRateLimit = createRateLimiter(40, 10 * 60 * 1000);
const applyRateLimit = createRateLimiter(20, 15 * 60 * 1000);

const CATEGORIES = ['HR', 'SALE', 'TELESALE', 'SEO', 'IT'] as const;
const JOB_STATUSES = ['OPEN', 'PAUSED', 'CLOSED'] as const;
const APP_STATUSES = ['NEW', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED'] as const;
const INTERVIEW_STATUSES = ['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
const INTERVIEW_RESULTS = ['PENDING', 'PASSED', 'FAILED'] as const;
const INTERVIEW_MODES = ['Trực tiếp', 'Trực tuyến'] as const;

const STATUS_LABELS: Record<string, string> = {
  NEW: 'Mới nộp',
  SCREENING: 'Đang sàng lọc',
  INTERVIEW: 'Hẹn phỏng vấn',
  OFFER: 'Mời nhận việc',
  HIRED: 'Đã nhận việc',
  REJECTED: 'Từ chối',
};

const ALLOWED_CV_EXTS = new Set(['.pdf', '.doc', '.docx', '.txt']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function validateCvMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) return false;
  if (ext === '.pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (ext === '.docx') {
    return buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  if (ext === '.doc') {
    return buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  }
  if (ext === '.txt') {
    return !buffer.includes(0x00);
  }
  return false;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string') return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function loadUserByRow(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    username: String(row.username),
    fullName: String(row.full_name),
    phone: String(row.phone || ''),
    email: String(row.email || ''),
    telegramPhone: String(row.telegram_phone || ''),
    telegramUsername: String(row.telegram_username || ''),
    role: row.role as UserRole,
    status: row.status as 'ACTIVE' | 'LOCKED',
    createdAt: String(row.created_at),
  };
}

function attachAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const { token, source } = extractTokenFromRequest(req);
  if (!token || !source) {
    next();
    return;
  }
  const tokenHash = hashSessionToken(token);
  const now = new Date().toISOString();
  const row = db.prepare(`
    SELECT u.id, u.username, u.full_name, u.phone, u.email, u.role, u.status, u.created_at, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `).get(tokenHash) as Record<string, unknown> | undefined;

  if (!row || String(row.expires_at) < now || row.status !== 'ACTIVE') {
    if (row) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    }
    next();
    return;
  }

  req.user = loadUserByRow(row);
  req.authSource = source;
  req.sessionTokenHash = tokenHash;
  next();
}

function verifyCookieCsrf(req: AuthedRequest, res: Response, next: NextFunction): void {
  const isMutation = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE';
  if (isMutation && req.authSource === 'cookie' && !isSameOriginOrCustomHeader(req)) {
    res.status(403).json({ error: 'Yêu cầu không hợp lệ (kiểm tra bảo mật CSRF thất bại).' });
    return;
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    return;
  }
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Bạn không có quyền truy cập chức năng này.' });
      return;
    }
    next();
  };
}

function issueSession(res: Response, userId: string, rememberMe = false): string {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date().toISOString();
  const expiresAt = getSessionExpiryIso(rememberMe);

  // Clean up expired sessions opportunistically
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    tokenHash,
    userId,
    expiresAt,
    now
  );
  setSessionCookie(res, rawToken, rememberMe);
  return rawToken;
}

function mapJobRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    code: String(row.code),
    title: String(row.title),
    category: String(row.category),
    location: String(row.location),
    employmentType: String(row.employment_type),
    experience: String(row.experience),
    salaryMin: Number(row.salary_min || 0),
    salaryMax: Number(row.salary_max || 0),
    salaryDisplay: String(row.salary_display),
    probationSalary: String(row.probation_salary || ''),
    officialSalary: String(row.official_salary || ''),
    commissionBonus: String(row.commission_bonus || ''),
    workShift: String(row.work_shift || ''),
    daysOffPerMonth: String(row.days_off_per_month || ''),
    workMode: String(row.work_mode || 'Offline'),
    headcount: Number(row.headcount || 1),
    deadline: String(row.deadline),
    description: String(row.description),
    requirements: String(row.requirements),
    benefits: String(row.benefits),
    status: String(row.status),
    isFeatured: Boolean(row.is_featured),
    applicationCount: Number(row.application_count || 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapApplicationRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    trackingCode: String(row.tracking_code),
    jobId: String(row.job_id),
    jobTitle: row.job_title ? String(row.job_title) : '',
    jobCode: row.job_code ? String(row.job_code) : '',
    jobCategory: row.job_category ? String(row.job_category) : '',
    jobLocation: row.job_location ? String(row.job_location) : '',
    userId: row.user_id ? String(row.user_id) : null,
    fullName: String(row.full_name),
    dateOfBirth: String(row.date_of_birth || ''),
    phone: String(row.phone),
    telegramUsername: String(row.telegram_username || ''),
    email: String(row.email || ''),
    experienceSummary: String(row.experience_summary || ''),
    expectedSalary: String(row.expected_salary || ''),
    coverLetter: String(row.cover_letter || ''),
    cvUrl: String(row.cv_url || ''),
    cvFileName: String(row.cv_file_name || ''),
    hasUploadedCv: Boolean(row.cv_storage_name),
    status: String(row.status),
    adminNote: String(row.admin_note || ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapInterviewRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    applicationId: String(row.application_id),
    trackingCode: row.tracking_code ? String(row.tracking_code) : '',
    candidateName: row.candidate_name ? String(row.candidate_name) : '',
    candidatePhone: row.candidate_phone ? String(row.candidate_phone) : '',
    jobTitle: row.job_title ? String(row.job_title) : '',
    jobCategory: row.job_category ? String(row.job_category) : '',
    roundName: String(row.round_name),
    scheduledAt: String(row.scheduled_at),
    durationMinutes: Number(row.duration_minutes || 45),
    mode: String(row.mode),
    locationOrLink: String(row.location_or_link),
    interviewerName: String(row.interviewer_name),
    notes: String(row.notes || ''),
    status: String(row.status),
    result: String(row.result),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

app.use('/api', attachAuth);
app.use('/api', verifyCookieCsrf);

// ==================== HEALTH & AUTH ====================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/auth/setup-status', (_req, res) => {
  res.json({ needsAdminSetup: needsAdminSetup() });
});

const setupAdminSchema = z.object({
  username: z.string().trim().min(3, 'Tên đăng nhập tối thiểu 3 ký tự').max(40).regex(/^[a-zA-Z0-9._-]+$/, 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang'),
  password: z.string().min(8, 'Mật khẩu quản trị tối thiểu 8 ký tự').max(128),
  fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự').max(80),
  phone: z.string().trim().max(20).optional().default(''),
});

app.post('/api/auth/setup-admin', (req, res) => {
  if (!authRateLimit(`setup:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.' });
    return;
  }
  const parsed = setupAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ.' });
    return;
  }

  const normalized = normalizeUsername(parsed.data.username);
  const now = new Date().toISOString();
  const userId = crypto.randomUUID();

  try {
    db.exec('BEGIN IMMEDIATE;');
    const adminCount = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'ADMIN'").get() as { cnt: number };
    if (adminCount.cnt > 0) {
      db.exec('ROLLBACK;');
      res.status(409).json({ error: 'Tài khoản quản trị đã được thiết lập trước đó.' });
      return;
    }

    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(normalized) as { id: string } | undefined;
    if (exists) {
      db.exec('ROLLBACK;');
      res.status(409).json({ error: 'Tên đăng nhập này đã tồn tại.' });
      return;
    }

    db.prepare(`
      INSERT INTO users (id, username, password_hash, full_name, phone, email, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, '', 'ADMIN', 'ACTIVE', ?, ?)
    `).run(userId, normalized, hashPassword(parsed.data.password), parsed.data.fullName, parsed.data.phone || '', now, now);
    db.exec('COMMIT;');
  } catch (err) {
    try { db.exec('ROLLBACK;'); } catch { /* ignore */ }
    console.error('Setup admin failed:', err);
    res.status(500).json({ error: 'Không thể khởi tạo tài khoản quản trị.' });
    return;
  }

  const token = issueSession(res, userId);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
  res.status(201).json({ user: loadUserByRow(row), token });
});

const registerSchema = z.object({
  username: z.string().trim().min(3, 'Tên đăng nhập tối thiểu 3 ký tự').max(40).regex(/^[a-zA-Z0-9._-]+$/, 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự').max(128),
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ và tên').max(80),
  phone: z.string().trim().max(20).optional().default(''),
  telegramPhone: z.string().trim().min(8, 'Vui lòng nhập số điện thoại Telegram hợp lệ').max(24).regex(/^[0-9+\-\s()]+$/, 'Số điện thoại Telegram không hợp lệ'),
  telegramUsername: z.string().trim().min(2, 'Vui lòng nhập username Telegram').max(64),
  acceptPrivacy: z.boolean().refine((v) => v === true, 'Vui lòng đồng ý với chính sách bảo mật.'),
  email: z.string().trim().max(120).optional().default(''),
});

app.post('/api/auth/register', (req, res) => {
  if (!authRateLimit(`reg:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Quá nhiều yêu cầu đăng ký. Vui lòng thử lại sau.' });
    return;
  }
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin đăng ký chưa hợp lệ.' });
    return;
  }

  const normalized = normalizeUsername(parsed.data.username);
  const cleanTgUsername = normalizeTelegramUsername(parsed.data.telegramUsername);
  if (cleanTgUsername.length < 2) {
    res.status(400).json({ error: 'Username Telegram không hợp lệ.' });
    return;
  }

  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(normalized) as { id: string } | undefined;
  if (exists) {
    res.status(409).json({ error: 'Tên đăng nhập đã được sử dụng. Vui lòng chọn tên khác.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const phoneVal = parsed.data.phone || parsed.data.telegramPhone;
  db.prepare(`
    INSERT INTO users (
      id, username, password_hash, full_name, phone, email,
      telegram_phone, telegram_username, privacy_accepted_at,
      role, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CANDIDATE', 'ACTIVE', ?, ?)
  `).run(
    id,
    normalized,
    hashPassword(parsed.data.password),
    parsed.data.fullName,
    phoneVal,
    parsed.data.email || '',
    parsed.data.telegramPhone,
    cleanTgUsername,
    now,
    now,
    now
  );

  const token = issueSession(res, id, true);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ user: loadUserByRow(row), token });
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập').max(60),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu').max(128),
  rememberMe: z.boolean().optional().default(true),
});

app.post('/api/auth/login', (req, res) => {
  if (!authRateLimit(`login:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Quá nhiều lần đăng nhập. Vui lòng thử lại sau ít phút.' });
    return;
  }
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Vui lòng nhập đầy đủ thông tin.' });
    return;
  }

  const normalized = normalizeUsername(parsed.data.username);
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(normalized) as Record<string, unknown> | undefined;
  if (!row || !verifyPassword(parsed.data.password, String(row.password_hash))) {
    res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
    return;
  }
  if (row.status !== 'ACTIVE') {
    res.status(403).json({ error: 'Tài khoản này đang bị khóa. Vui lòng liên hệ quản trị viên.' });
    return;
  }

  const token = issueSession(res, String(row.id), parsed.data.rememberMe);
  res.json({ user: loadUserByRow(row), token });
});

app.post('/api/auth/logout', (req: AuthedRequest, res) => {
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req: AuthedRequest, res) => {
  res.json({ user: req.user || null, needsAdminSetup: needsAdminSetup() });
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(20).optional(),
  telegramPhone: z.string().trim().max(24).optional(),
  telegramUsername: z.string().trim().max(64).optional(),
  email: z.string().trim().max(120).optional(),
  currentPassword: z.string().max(128).optional(),
  newPassword: z.string().min(6).max(128).optional(),
});

app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu cập nhật không hợp lệ.' });
    return;
  }

  const user = req.user!;
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    return;
  }

  let newHash = String(row.password_hash);
  if (parsed.data.newPassword) {
    if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, newHash)) {
      res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
      return;
    }
    newHash = hashPassword(parsed.data.newPassword);
  }

  const now = new Date().toISOString();
  const nextTgUser = parsed.data.telegramUsername !== undefined
    ? normalizeTelegramUsername(parsed.data.telegramUsername)
    : String(row.telegram_username || '');

  db.prepare(`
    UPDATE users
    SET full_name = ?, phone = ?, email = ?, telegram_phone = ?, telegram_username = ?, password_hash = ?, updated_at = ?
    WHERE id = ?
  `).run(
    parsed.data.fullName ?? String(row.full_name),
    parsed.data.phone ?? String(row.phone || ''),
    parsed.data.email ?? String(row.email || ''),
    parsed.data.telegramPhone ?? String(row.telegram_phone || ''),
    nextTgUser,
    newHash,
    now,
    user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown>;
  res.json({ user: loadUserByRow(updated) });
});

// ==================== SETTINGS ====================

app.get('/api/settings/public', (_req, res) => {
  const row = db.prepare("SELECT value FROM site_settings WHERE key = 'general'").get() as { value: string } | undefined;
  if (!row) {
    res.json({ settings: null });
    return;
  }
  try {
    res.json({ settings: JSON.parse(row.value) });
  } catch {
    res.json({ settings: null });
  }
});

const settingsSchema = z.object({
  companyName: z.string().trim().min(2).max(80),
  heroHeadline: z.string().trim().min(5).max(160),
  heroSubtitle: z.string().trim().min(10).max(400),
  hotline: z.string().trim().min(6).max(30),
  contactEmail: z.string().trim().max(120),
  address: z.string().trim().min(5).max(240),
  workingHours: z.string().trim().min(3).max(100),
  defaultAccent: z.enum(['blue', 'navy', 'cyan', 'indigo', 'emerald', 'slate']),
  kpiTargets: z.object({
    monthlyCvTarget: z.number().int().min(1).max(10000),
    monthlyInterviewTarget: z.number().int().min(1).max(10000),
    monthlyHiredTarget: z.number().int().min(1).max(1000),
    targetConversionRate: z.number().min(1).max(100),
  }),
  benefits: z.array(z.object({
    title: z.string().trim().min(2).max(80),
    description: z.string().trim().min(5).max(300),
  })).min(1).max(8),
});

app.patch('/api/settings', requireRole('ADMIN'), (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Cấu hình không hợp lệ.' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO site_settings (key, value, updated_at)
    VALUES ('general', ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(JSON.stringify(parsed.data), now);
  res.json({ settings: parsed.data });
});

// ==================== JOBS ====================

app.get('/api/jobs', (req: AuthedRequest, res) => {
  const isStaff = req.user && (req.user.role === 'ADMIN' || req.user.role === 'HR');
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim().toUpperCase() : '';
  const location = typeof req.query.location === 'string' ? req.query.location.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
  const employmentType = typeof req.query.employmentType === 'string' ? req.query.employmentType.trim() : '';

  const where: string[] = [];
  const params: (string | number)[] = [];

  if (!isStaff) {
    where.push("j.status = 'OPEN'");
  } else if (status && (JOB_STATUSES as readonly string[]).includes(status)) {
    where.push('j.status = ?');
    params.push(status);
  }

  if (category && category !== 'ALL' && (CATEGORIES as readonly string[]).includes(category)) {
    where.push('j.category = ?');
    params.push(category);
  }
  if (location) {
    where.push('j.location LIKE ?');
    params.push(`%${location}%`);
  }
  if (employmentType) {
    where.push('j.employment_type = ?');
    params.push(employmentType);
  }
  if (q) {
    where.push('(j.title LIKE ? OR j.code LIKE ? OR j.description LIKE ? OR j.location LIKE ? OR j.category LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT j.*, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS application_count
    FROM jobs j
    ${whereSql}
    ORDER BY j.is_featured DESC, j.created_at DESC
  `).all(...params) as Record<string, unknown>[];

  res.json({ jobs: rows.map(mapJobRow) });
});

app.get('/api/jobs/:id', (req: AuthedRequest, res) => {
  const row = db.prepare(`
    SELECT j.*, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS application_count
    FROM jobs j
    WHERE j.id = ?
  `).get(req.params.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy vị trí tuyển dụng.' });
    return;
  }
  const isStaff = req.user && (req.user.role === 'ADMIN' || req.user.role === 'HR');
  if (!isStaff && row.status !== 'OPEN') {
    res.status(404).json({ error: 'Vị trí tuyển dụng này đã đóng.' });
    return;
  }
  res.json({ job: mapJobRow(row) });
});

const jobSchema = z.object({
  code: z.string().trim().min(2).max(30).optional(),
  title: z.string().trim().min(4, 'Tiêu đề tối thiểu 4 ký tự').max(140),
  category: z.enum(CATEGORIES),
  location: z.string().trim().min(2).max(100),
  employmentType: z.string().trim().min(2).max(60).default('Toàn thời gian'),
  experience: z.string().trim().min(2).max(80).default('1 năm kinh nghiệm'),
  salaryMin: z.number().int().min(0).max(500000000).default(0),
  salaryMax: z.number().int().min(0).max(500000000).default(0),
  salaryDisplay: z.string().trim().min(2).max(80),
  probationSalary: z.string().trim().max(120).optional().default(''),
  officialSalary: z.string().trim().max(120).optional().default(''),
  commissionBonus: z.string().trim().max(300).optional().default(''),
  workShift: z.string().trim().max(160).optional().default('08:30 – 17:30 (nghỉ trưa 12:00 – 13:00)'),
  daysOffPerMonth: z.string().trim().max(100).optional().default('6 ngày/tháng'),
  workMode: z.string().trim().max(60).optional().default('Offline'),
  headcount: z.number().int().min(1).max(200).default(1),
  deadline: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Hạn nộp theo định dạng YYYY-MM-DD'),
  description: z.string().trim().min(10).max(4000),
  requirements: z.string().trim().min(5).max(3000),
  benefits: z.string().trim().min(5).max(3000),
  status: z.enum(JOB_STATUSES).default('OPEN'),
  isFeatured: z.boolean().default(false),
});

app.post('/api/jobs', requireRole('ADMIN', 'HR'), (req: AuthedRequest, res) => {
  const parsed = jobSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin bài tuyển dụng chưa hợp lệ.' });
    return;
  }
  const d = parsed.data;
  const id = crypto.randomUUID();
  const code = d.code && d.code.length >= 2
    ? d.code.toUpperCase()
    : `CND-${d.category.slice(0, 2)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();

  try {
    db.prepare(`
      INSERT INTO jobs (
        id, code, title, category, location, employment_type, experience,
        salary_min, salary_max, salary_display,
        probation_salary, official_salary, commission_bonus, work_shift, days_off_per_month, work_mode,
        headcount, deadline, description, requirements, benefits, status, is_featured, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, code, d.title, d.category, d.location, d.employmentType, d.experience,
      d.salaryMin, d.salaryMax, d.salaryDisplay,
      d.probationSalary, d.officialSalary, d.commissionBonus, d.workShift, d.daysOffPerMonth, d.workMode,
      d.headcount, d.deadline, d.description, d.requirements, d.benefits, d.status, d.isFeatured ? 1 : 0,
      req.user!.id, now, now
    );
  } catch (err) {
    const message = String(err);
    if (message.includes('UNIQUE')) {
      res.status(409).json({ error: 'Mã bài tuyển dụng đã tồn tại.' });
      return;
    }
    throw err;
  }

  const row = db.prepare(`
    SELECT j.*, 0 AS application_count FROM jobs j WHERE j.id = ?
  `).get(id) as Record<string, unknown>;
  res.status(201).json({ job: mapJobRow(row) });
});

app.patch('/api/jobs/:id', requireRole('ADMIN', 'HR'), (req: AuthedRequest, res) => {
  const existing = db.prepare('SELECT * FROM jobs WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy bài tuyển dụng.' });
    return;
  }
  const parsed = jobSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu cập nhật chưa hợp lệ.' });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE jobs SET
      title = ?, category = ?, location = ?, employment_type = ?, experience = ?,
      salary_min = ?, salary_max = ?, salary_display = ?,
      probation_salary = ?, official_salary = ?, commission_bonus = ?, work_shift = ?, days_off_per_month = ?, work_mode = ?,
      headcount = ?, deadline = ?, description = ?, requirements = ?, benefits = ?, status = ?, is_featured = ?, updated_at = ?
    WHERE id = ?
  `).run(
    d.title ?? String(existing.title),
    d.category ?? String(existing.category),
    d.location ?? String(existing.location),
    d.employmentType ?? String(existing.employment_type),
    d.experience ?? String(existing.experience),
    d.salaryMin ?? Number(existing.salary_min),
    d.salaryMax ?? Number(existing.salary_max),
    d.salaryDisplay ?? String(existing.salary_display),
    d.probationSalary ?? String(existing.probation_salary || ''),
    d.officialSalary ?? String(existing.official_salary || ''),
    d.commissionBonus ?? String(existing.commission_bonus || ''),
    d.workShift ?? String(existing.work_shift || ''),
    d.daysOffPerMonth ?? String(existing.days_off_per_month || ''),
    d.workMode ?? String(existing.work_mode || 'Offline'),
    d.headcount ?? Number(existing.headcount),
    d.deadline ?? String(existing.deadline),
    d.description ?? String(existing.description),
    d.requirements ?? String(existing.requirements),
    d.benefits ?? String(existing.benefits),
    d.status ?? String(existing.status),
    d.isFeatured !== undefined ? (d.isFeatured ? 1 : 0) : Number(existing.is_featured),
    now,
    req.params.id
  );

  const updated = db.prepare(`
    SELECT j.*, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS application_count
    FROM jobs j WHERE j.id = ?
  `).get(req.params.id) as Record<string, unknown>;
  res.json({ job: mapJobRow(updated) });
});

app.delete('/api/jobs/:id', requireRole('ADMIN'), (req, res) => {
  const existing = db.prepare('SELECT id FROM jobs WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy bài tuyển dụng.' });
    return;
  }
  db.prepare('DELETE FROM jobs WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ==================== APPLICATIONS & CV UPLOAD ====================

const createAppSchema = z.object({
  jobId: z.string().trim().min(1, 'Vui lòng chọn vị trí ứng tuyển'),
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ tên đầy đủ').max(100),
  dateOfBirth: z.string().trim().max(20).optional().default(''),
  phone: z.string().trim().min(8, 'Số điện thoại không hợp lệ').max(20).regex(/^[0-9+\-\s()]+$/, 'Số điện thoại chỉ chứa chữ số'),
  telegramUsername: z.string().trim().max(64).optional().default(''),
  email: z.string().trim().max(120).optional().default(''),
  experienceSummary: z.string().trim().max(1000).optional().default(''),
  expectedSalary: z.string().trim().max(80).optional().default(''),
  coverLetter: z.string().trim().max(2000).optional().default(''),
  cvUrl: z.string().trim().max(500).optional().default(''),
});

app.post('/api/applications', (req: AuthedRequest, res, next) => {
  upload.single('cvFile')(req, res, (err: unknown) => {
    if (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tải file CV.';
      res.status(400).json({ error: msg.includes('File too large') ? 'File CV vượt quá giới hạn 5 MB.' : msg });
      return;
    }
    next();
  });
}, (req: AuthedRequest, res) => {
  if (!applyRateLimit(`apply:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Bạn đã gửi quá nhiều hồ sơ trong thời gian ngắn.' });
    return;
  }

  const parsed = createAppSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin ứng tuyển chưa hợp lệ.' });
    return;
  }

  const d = parsed.data;
  const cleanTg = normalizeTelegramUsername(d.telegramUsername || '');
  const job = db.prepare("SELECT id, title, status FROM jobs WHERE id = ?").get(d.jobId) as { id: string; title: string; status: string } | undefined;
  if (!job || job.status !== 'OPEN') {
    res.status(404).json({ error: 'Vị trí tuyển dụng này hiện không còn nhận hồ sơ.' });
    return;
  }

  let safeCvUrl = '';
  if (d.cvUrl) {
    const validated = sanitizeExternalUrl(d.cvUrl);
    if (!validated) {
      res.status(400).json({ error: 'Liên kết CV phải bắt đầu bằng https:// hoặc http://.' });
      return;
    }
    safeCvUrl = validated;
  }

  let cvFileName = '';
  let cvStorageName = '';
  let cvMimeType = '';

  const file = (req as Request & { file?: Express.Multer.File }).file;
  if (file) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_CV_EXTS.has(ext)) {
      res.status(400).json({ error: 'Chỉ hỗ trợ tải lên file CV định dạng PDF, DOC, DOCX hoặc TXT.' });
      return;
    }
    if (!validateCvMagicBytes(file.buffer, ext)) {
      res.status(400).json({ error: 'Nội dung file CV không hợp lệ hoặc không đúng định dạng.' });
      return;
    }
    cvStorageName = `${crypto.randomUUID()}${ext}`;
    const dest = path.resolve(UPLOAD_DIR, cvStorageName);
    if (!dest.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Đường dẫn tệp không hợp lệ.' });
      return;
    }
    fs.writeFileSync(dest, file.buffer);
    cvFileName = path.basename(file.originalname).slice(0, 140);
    cvMimeType = file.mimetype || 'application/octet-stream';
  }

  if (!cvStorageName && !safeCvUrl && !d.experienceSummary) {
    res.status(400).json({ error: 'Vui lòng đính kèm file CV, nhập link CV hoặc tóm tắt kinh nghiệm.' });
    return;
  }

  const appId = crypto.randomUUID();
  const trackingCode = generateTrackingCode();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO applications (
      id, tracking_code, job_id, user_id, full_name, date_of_birth, phone, telegram_username, email,
      experience_summary, expected_salary, cover_letter, cv_url,
      cv_file_name, cv_storage_name, cv_mime_type, status, admin_note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NEW', '', ?, ?)
  `).run(
    appId, trackingCode, d.jobId, req.user?.id || null,
    d.fullName, d.dateOfBirth || '', d.phone, cleanTg, d.email || '', d.experienceSummary || '',
    d.expectedSalary || '', d.coverLetter || '', safeCvUrl,
    cvFileName, cvStorageName, cvMimeType, now, now
  );

  db.prepare(`
    INSERT INTO application_logs (id, application_id, old_status, new_status, note, changed_by_name, created_at)
    VALUES (?, ?, NULL, 'NEW', ?, ?, ?)
  `).run(crypto.randomUUID(), appId, 'Hồ sơ ứng tuyển đã được tiếp nhận thành công.', d.fullName, now);

  res.status(201).json({
    id: appId,
    trackingCode,
    jobTitle: job.title,
    status: 'NEW',
    createdAt: now,
  });
});

app.get('/api/applications/mine', requireAuth, (req: AuthedRequest, res) => {
  const rows = db.prepare(`
    SELECT a.*, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
    FROM applications a
    JOIN jobs j ON j.id = a.job_id
    WHERE a.user_id = ?
    ORDER BY a.created_at DESC
  `).all(req.user!.id) as Record<string, unknown>[];

  const enriched = rows.map((row) => {
    const appObj = mapApplicationRow(row);
    const logs = db.prepare(`
      SELECT id, old_status AS oldStatus, new_status AS newStatus, note, changed_by_name AS changedByName, created_at AS createdAt
      FROM application_logs WHERE application_id = ? ORDER BY created_at ASC
    `).all(appObj.id);
    const interviews = db.prepare(`
      SELECT i.*, a.tracking_code, a.full_name AS candidate_name, j.title AS job_title, j.category AS job_category
      FROM interviews i
      JOIN applications a ON a.id = i.application_id
      JOIN jobs j ON j.id = a.job_id
      WHERE i.application_id = ?
      ORDER BY i.scheduled_at DESC
    `).all(appObj.id) as Record<string, unknown>[];
    return {
      ...appObj,
      logs,
      interviews: interviews.map(mapInterviewRow),
    };
  });

  res.json({ applications: enriched });
});

const trackSchema = z.object({
  trackingCode: z.string().trim().min(4).max(30),
  phoneLast4: z.string().trim().regex(/^\d{4}$/, 'Vui lòng nhập đúng 4 số cuối của số điện thoại ứng tuyển'),
});

app.post('/api/applications/track', (req, res) => {
  if (!trackRateLimit(`track:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Bạn tra cứu quá nhanh. Vui lòng thử lại sau.' });
    return;
  }
  const parsed = trackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin tra cứu chưa đúng.' });
    return;
  }

  const row = db.prepare(`
    SELECT a.*, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
    FROM applications a
    JOIN jobs j ON j.id = a.job_id
    WHERE UPPER(a.tracking_code) = ?
  `).get(parsed.data.trackingCode.toUpperCase()) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ với mã này.' });
    return;
  }

  const digits = String(row.phone || '').replace(/\D/g, '');
  if (!digits.endsWith(parsed.data.phoneLast4)) {
    res.status(404).json({ error: 'Mã hồ sơ hoặc 4 số cuối điện thoại không khớp.' });
    return;
  }

  const logs = db.prepare(`
    SELECT id, old_status AS oldStatus, new_status AS newStatus, note, created_at AS createdAt
    FROM application_logs WHERE application_id = ? ORDER BY created_at ASC
  `).all(String(row.id));

  const interviews = db.prepare(`
    SELECT round_name AS roundName, scheduled_at AS scheduledAt, duration_minutes AS durationMinutes,
           mode, location_or_link AS locationOrLink, status, result
    FROM interviews WHERE application_id = ? ORDER BY scheduled_at DESC
  `).all(String(row.id));

  res.json({
    application: {
      trackingCode: String(row.tracking_code),
      fullName: String(row.full_name),
      jobTitle: String(row.job_title),
      jobCategory: String(row.job_category),
      jobLocation: String(row.job_location),
      status: String(row.status),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      logs,
      interviews,
    },
  });
});

app.get('/api/applications', requireRole('ADMIN', 'HR'), (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim().toUpperCase() : '';
  const jobId = typeof req.query.jobId === 'string' ? req.query.jobId.trim() : '';

  const where: string[] = [];
  const params: string[] = [];

  if (status && status !== 'ALL' && (APP_STATUSES as readonly string[]).includes(status)) {
    where.push('a.status = ?');
    params.push(status);
  }
  if (category && category !== 'ALL' && (CATEGORIES as readonly string[]).includes(category)) {
    where.push('j.category = ?');
    params.push(category);
  }
  if (jobId) {
    where.push('a.job_id = ?');
    params.push(jobId);
  }
  if (q) {
    where.push('(a.full_name LIKE ? OR a.phone LIKE ? OR a.tracking_code LIKE ? OR j.title LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT a.*, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
    FROM applications a
    JOIN jobs j ON j.id = a.job_id
    ${whereSql}
    ORDER BY a.created_at DESC
  `).all(...params) as Record<string, unknown>[];

  res.json({ applications: rows.map(mapApplicationRow) });
});

app.get('/api/applications/:id', requireAuth, (req: AuthedRequest, res) => {
  const row = db.prepare(`
    SELECT a.*, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
    FROM applications a
    JOIN jobs j ON j.id = a.job_id
    WHERE a.id = ?
  `).get(req.params.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
    return;
  }

  const isStaff = req.user!.role === 'ADMIN' || req.user!.role === 'HR';
  if (!isStaff && row.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Bạn không có quyền xem hồ sơ này.' });
    return;
  }

  const logs = db.prepare(`
    SELECT id, old_status AS oldStatus, new_status AS newStatus, note, changed_by_name AS changedByName, created_at AS createdAt
    FROM application_logs WHERE application_id = ? ORDER BY created_at ASC
  `).all(req.params.id);

  const interviews = db.prepare(`
    SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
           j.title AS job_title, j.category AS job_category
    FROM interviews i
    JOIN applications a ON a.id = i.application_id
    JOIN jobs j ON j.id = a.job_id
    WHERE i.application_id = ?
    ORDER BY i.scheduled_at DESC
  `).all(req.params.id) as Record<string, unknown>[];

  res.json({
    application: {
      ...mapApplicationRow(row),
      logs,
      interviews: interviews.map(mapInterviewRow),
    },
  });
});

app.get('/api/applications/:id/cv', requireAuth, (req: AuthedRequest, res) => {
  const row = db.prepare('SELECT id, user_id, cv_file_name, cv_storage_name, cv_mime_type FROM applications WHERE id = ?')
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
    return;
  }
  const isStaff = req.user!.role === 'ADMIN' || req.user!.role === 'HR';
  if (!isStaff && row.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Bạn không có quyền tải tệp CV này.' });
    return;
  }

  const storageName = String(row.cv_storage_name || '');
  if (!storageName) {
    res.status(404).json({ error: 'Hồ sơ này không có tệp CV đính kèm.' });
    return;
  }

  const resolvedPath = path.resolve(UPLOAD_DIR, path.basename(storageName));
  if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Tệp CV không còn tồn tại trên máy chủ.' });
    return;
  }

  const safeDownloadName = String(row.cv_file_name || 'cv.pdf').replace(/["\r\n]/g, '_');
  res.setHeader('Content-Type', String(row.cv_mime_type || 'application/octet-stream'));
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeDownloadName)}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolvedPath);
});

const updateAppStatusSchema = z.object({
  status: z.enum(APP_STATUSES),
  note: z.string().trim().max(1000).optional().default(''),
  adminNote: z.string().trim().max(1000).optional(),
});

app.patch('/api/applications/:id/status', requireRole('ADMIN', 'HR'), (req: AuthedRequest, res) => {
  const existing = db.prepare('SELECT id, status, admin_note FROM applications WHERE id = ?').get(req.params.id) as { id: string; status: string; admin_note: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
    return;
  }

  const parsed = updateAppStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Trạng thái không hợp lệ.' });
    return;
  }

  const now = new Date().toISOString();
  const nextAdminNote = parsed.data.adminNote !== undefined ? parsed.data.adminNote : existing.admin_note;

  db.prepare(`
    UPDATE applications SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?
  `).run(parsed.data.status, nextAdminNote, now, req.params.id);

  const logNote = parsed.data.note || `Chuyển trạng thái từ ${STATUS_LABELS[existing.status] || existing.status} sang ${STATUS_LABELS[parsed.data.status] || parsed.data.status}.`;
  db.prepare(`
    INSERT INTO application_logs (id, application_id, old_status, new_status, note, changed_by_name, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), req.params.id, existing.status, parsed.data.status, logNote, req.user!.fullName, now);

  const updated = db.prepare(`
    SELECT a.*, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
    FROM applications a JOIN jobs j ON j.id = a.job_id WHERE a.id = ?
  `).get(req.params.id) as Record<string, unknown>;

  res.json({ application: mapApplicationRow(updated) });
});

app.delete('/api/applications/:id', requireRole('ADMIN'), (req, res) => {
  const row = db.prepare('SELECT cv_storage_name FROM applications WHERE id = ?').get(req.params.id) as { cv_storage_name: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
    return;
  }
  db.prepare('DELETE FROM applications WHERE id = ?').run(req.params.id);
  if (row.cv_storage_name) {
    const filePath = path.resolve(UPLOAD_DIR, path.basename(row.cv_storage_name));
    if (filePath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch { /* ignore */ }
    }
  }
  res.json({ ok: true });
});

// ==================== INTERVIEWS ====================

app.get('/api/interviews', requireAuth, (req: AuthedRequest, res) => {
  const isStaff = req.user!.role === 'ADMIN' || req.user!.role === 'HR';
  const rows = isStaff
    ? (db.prepare(`
        SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
               j.title AS job_title, j.category AS job_category
        FROM interviews i
        JOIN applications a ON a.id = i.application_id
        JOIN jobs j ON j.id = a.job_id
        ORDER BY i.scheduled_at DESC
      `).all() as Record<string, unknown>[])
    : (db.prepare(`
        SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
               j.title AS job_title, j.category AS job_category
        FROM interviews i
        JOIN applications a ON a.id = i.application_id
        JOIN jobs j ON j.id = a.job_id
        WHERE a.user_id = ?
        ORDER BY i.scheduled_at DESC
      `).all(req.user!.id) as Record<string, unknown>[]);

  res.json({ interviews: rows.map(mapInterviewRow) });
});

const createInterviewSchema = z.object({
  applicationId: z.string().trim().min(1),
  roundName: z.string().trim().min(2).max(120).default('Vòng 1 - Phỏng vấn chuyên môn'),
  scheduledAt: z.string().trim().min(10).max(40),
  durationMinutes: z.number().int().min(10).max(240).default(45),
  mode: z.enum(INTERVIEW_MODES).default('Trực tiếp'),
  locationOrLink: z.string().trim().min(3).max(300),
  interviewerName: z.string().trim().min(2).max(120),
  notes: z.string().trim().max(1000).optional().default(''),
});

app.post('/api/interviews', requireRole('ADMIN', 'HR'), (req: AuthedRequest, res) => {
  const parsed = createInterviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin lịch phỏng vấn chưa hợp lệ.' });
    return;
  }

  const d = parsed.data;
  const appRow = db.prepare('SELECT id, status FROM applications WHERE id = ?').get(d.applicationId) as { id: string; status: string } | undefined;
  if (!appRow) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ ứng viên.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO interviews (
      id, application_id, round_name, scheduled_at, duration_minutes,
      mode, location_or_link, interviewer_name, notes, status, result, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', 'PENDING', ?, ?, ?)
  `).run(
    id, d.applicationId, d.roundName, d.scheduledAt, d.durationMinutes,
    d.mode, d.locationOrLink, d.interviewerName, d.notes || '', req.user!.id, now, now
  );

  if (appRow.status === 'NEW' || appRow.status === 'SCREENING') {
    db.prepare("UPDATE applications SET status = 'INTERVIEW', updated_at = ? WHERE id = ?").run(now, d.applicationId);
    db.prepare(`
      INSERT INTO application_logs (id, application_id, old_status, new_status, note, changed_by_name, created_at)
      VALUES (?, ?, ?, 'INTERVIEW', ?, ?, ?)
    `).run(crypto.randomUUID(), d.applicationId, appRow.status, `Đã xếp lịch phỏng vấn: ${d.roundName} (${d.mode}).`, req.user!.fullName, now);
  }

  const created = db.prepare(`
    SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
           j.title AS job_title, j.category AS job_category
    FROM interviews i
    JOIN applications a ON a.id = i.application_id
    JOIN jobs j ON j.id = a.job_id
    WHERE i.id = ?
  `).get(id) as Record<string, unknown>;

  res.status(201).json({ interview: mapInterviewRow(created) });
});

const updateInterviewSchema = z.object({
  roundName: z.string().trim().min(2).max(120).optional(),
  scheduledAt: z.string().trim().min(10).max(40).optional(),
  durationMinutes: z.number().int().min(10).max(240).optional(),
  mode: z.enum(INTERVIEW_MODES).optional(),
  locationOrLink: z.string().trim().min(3).max(300).optional(),
  interviewerName: z.string().trim().min(2).max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
  status: z.enum(INTERVIEW_STATUSES).optional(),
  result: z.enum(INTERVIEW_RESULTS).optional(),
});

app.patch('/api/interviews/:id', requireRole('ADMIN', 'HR'), (req, res) => {
  const existing = db.prepare('SELECT * FROM interviews WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy lịch phỏng vấn.' });
    return;
  }
  const parsed = updateInterviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu cập nhật chưa hợp lệ.' });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE interviews SET
      round_name = ?, scheduled_at = ?, duration_minutes = ?, mode = ?,
      location_or_link = ?, interviewer_name = ?, notes = ?, status = ?, result = ?, updated_at = ?
    WHERE id = ?
  `).run(
    d.roundName ?? String(existing.round_name),
    d.scheduledAt ?? String(existing.scheduled_at),
    d.durationMinutes ?? Number(existing.duration_minutes),
    d.mode ?? String(existing.mode),
    d.locationOrLink ?? String(existing.location_or_link),
    d.interviewerName ?? String(existing.interviewer_name),
    d.notes ?? String(existing.notes || ''),
    d.status ?? String(existing.status),
    d.result ?? String(existing.result),
    now,
    req.params.id
  );

  const updated = db.prepare(`
    SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
           j.title AS job_title, j.category AS job_category
    FROM interviews i
    JOIN applications a ON a.id = i.application_id
    JOIN jobs j ON j.id = a.job_id
    WHERE i.id = ?
  `).get(req.params.id) as Record<string, unknown>;

  res.json({ interview: mapInterviewRow(updated) });
});

app.delete('/api/interviews/:id', requireRole('ADMIN', 'HR'), (req, res) => {
  db.prepare('DELETE FROM interviews WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ==================== ADMIN USERS ====================

app.get('/api/admin/users', requireRole('ADMIN'), (_req, res) => {
  const rows = db.prepare(`
    SELECT id, username, full_name, phone, email, telegram_phone, telegram_username, role, status, created_at, updated_at
    FROM users
    ORDER BY
      CASE role WHEN 'ADMIN' THEN 1 WHEN 'HR' THEN 2 ELSE 3 END,
      created_at DESC
  `).all() as Record<string, unknown>[];

  res.json({ users: rows.map(loadUserByRow) });
});

const createUserSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(6).max(128),
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(20).optional().default(''),
  email: z.string().trim().max(120).optional().default(''),
  role: z.enum(['ADMIN', 'HR', 'CANDIDATE']).default('HR'),
});

app.post('/api/admin/users', requireRole('ADMIN'), (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu tài khoản không hợp lệ.' });
    return;
  }
  const normalized = normalizeUsername(parsed.data.username);
  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(normalized);
  if (exists) {
    res.status(409).json({ error: 'Tên đăng nhập đã tồn tại.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, username, password_hash, full_name, phone, email, role, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
  `).run(
    id, normalized, hashPassword(parsed.data.password),
    parsed.data.fullName, parsed.data.phone || '', parsed.data.email || '',
    parsed.data.role, now, now
  );
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ user: loadUserByRow(row) });
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().max(120).optional(),
  role: z.enum(['ADMIN', 'HR', 'CANDIDATE']).optional(),
  status: z.enum(['ACTIVE', 'LOCKED']).optional(),
  newPassword: z.string().min(6).max(128).optional(),
});

app.patch('/api/admin/users/:id', requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!target) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    return;
  }
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu cập nhật chưa hợp lệ.' });
    return;
  }
  const d = parsed.data;
  if (req.params.id === req.user!.id && d.status === 'LOCKED') {
    res.status(400).json({ error: 'Không thể tự khóa tài khoản đang đăng nhập.' });
    return;
  }
  if (target.role === 'ADMIN' && (d.role && d.role !== 'ADMIN' || d.status === 'LOCKED')) {
    const activeAdmins = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE'").get() as { cnt: number };
    if (activeAdmins.cnt <= 1) {
      res.status(400).json({ error: 'Phải giữ lại ít nhất 1 tài khoản Admin đang hoạt động.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const nextHash = d.newPassword ? hashPassword(d.newPassword) : String(target.password_hash);
  db.prepare(`
    UPDATE users SET full_name = ?, phone = ?, email = ?, role = ?, status = ?, password_hash = ?, updated_at = ?
    WHERE id = ?
  `).run(
    d.fullName ?? String(target.full_name),
    d.phone ?? String(target.phone || ''),
    d.email ?? String(target.email || ''),
    d.role ?? String(target.role),
    d.status ?? String(target.status),
    nextHash,
    now,
    req.params.id
  );

  if (d.status === 'LOCKED') {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.params.id);
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as Record<string, unknown>;
  res.json({ user: loadUserByRow(updated) });
});

app.delete('/api/admin/users/:id', requireRole('ADMIN'), (req: AuthedRequest, res) => {
  if (req.params.id === req.user!.id) {
    res.status(400).json({ error: 'Không thể tự xóa tài khoản đang đăng nhập.' });
    return;
  }
  const target = db.prepare('SELECT role FROM users WHERE id = ?').get(req.params.id) as { role: string } | undefined;
  if (!target) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    return;
  }
  if (target.role === 'ADMIN') {
    const admins = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'ADMIN'").get() as { cnt: number };
    if (admins.cnt <= 1) {
      res.status(400).json({ error: 'Không thể xóa tài khoản Admin cuối cùng.' });
      return;
    }
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ==================== DASHBOARD & KPI ====================

app.get('/api/dashboard/stats', requireRole('ADMIN', 'HR'), (_req, res) => {
  const settingsRow = db.prepare("SELECT value FROM site_settings WHERE key = 'general'").get() as { value: string } | undefined;
  let kpiTargets = {
    monthlyCvTarget: 120,
    monthlyInterviewTarget: 45,
    monthlyHiredTarget: 12,
    targetConversionRate: 10,
  };
  if (settingsRow) {
    try {
      const parsed = JSON.parse(settingsRow.value);
      if (parsed?.kpiTargets) kpiTargets = parsed.kpiTargets;
    } catch { /* ignore */ }
  }

  const totalsRow = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM jobs WHERE status = 'OPEN') AS openJobs,
      (SELECT COALESCE(SUM(headcount), 0) FROM jobs WHERE status = 'OPEN') AS openHeadcount,
      (SELECT COUNT(*) FROM applications) AS totalCvs,
      (SELECT COUNT(*) FROM applications WHERE status = 'NEW') AS newCvs,
      (SELECT COUNT(*) FROM applications WHERE status = 'SCREENING') AS screeningCvs,
      (SELECT COUNT(*) FROM applications WHERE status = 'INTERVIEW') AS interviewStageCvs,
      (SELECT COUNT(*) FROM applications WHERE status = 'OFFER') AS offerCvs,
      (SELECT COUNT(*) FROM applications WHERE status = 'HIRED') AS hiredCount,
      (SELECT COUNT(*) FROM applications WHERE status = 'REJECTED') AS rejectedCount,
      (SELECT COUNT(*) FROM interviews) AS totalInterviews,
      (SELECT COUNT(*) FROM interviews WHERE status = 'SCHEDULED') AS upcomingInterviews,
      (SELECT COUNT(*) FROM interviews WHERE result = 'PASSED') AS passedInterviews,
      (SELECT COUNT(*) FROM users WHERE role = 'CANDIDATE') AS candidateUsers
  `).get() as Record<string, number>;

  const totalCvs = Number(totalsRow.totalCvs || 0);
  const hiredCount = Number(totalsRow.hiredCount || 0);
  const conversionRate = totalCvs > 0 ? Number(((hiredCount / totalCvs) * 100).toFixed(1)) : 0;

  const byCategoryRows = db.prepare(`
    SELECT
      j.category,
      COUNT(DISTINCT j.id) AS jobsCount,
      COALESCE(COUNT(a.id), 0) AS cvCount,
      COALESCE(SUM(CASE WHEN a.status = 'INTERVIEW' THEN 1 ELSE 0 END), 0) AS interviewCount,
      COALESCE(SUM(CASE WHEN a.status = 'OFFER' THEN 1 ELSE 0 END), 0) AS offerCount,
      COALESCE(SUM(CASE WHEN a.status = 'HIRED' THEN 1 ELSE 0 END), 0) AS hiredCount
    FROM jobs j
    LEFT JOIN applications a ON a.job_id = j.id
    GROUP BY j.category
  `).all() as Record<string, unknown>[];

  const catMap = new Map(byCategoryRows.map((r) => [String(r.category), r]));
  const byCategory = CATEGORIES.map((cat) => {
    const r = catMap.get(cat);
    return {
      category: cat,
      jobsCount: Number(r?.jobsCount || 0),
      cvCount: Number(r?.cvCount || 0),
      interviewCount: Number(r?.interviewCount || 0),
      offerCount: Number(r?.offerCount || 0),
      hiredCount: Number(r?.hiredCount || 0),
    };
  });

  // Monthly trend over the last 6 months (from real application timestamps)
  const monthlyTrend: { month: string; cvCount: number; hiredCount: number; interviewCount: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`;
    const appRow = db.prepare(`
      SELECT
        COUNT(*) AS cvCount,
        COALESCE(SUM(CASE WHEN status = 'HIRED' THEN 1 ELSE 0 END), 0) AS hiredCount
      FROM applications
      WHERE substr(created_at, 1, 7) = ?
    `).get(key) as { cvCount: number; hiredCount: number };
    const intRow = db.prepare(`
      SELECT COUNT(*) AS interviewCount
      FROM interviews
      WHERE substr(scheduled_at, 1, 7) = ?
    `).get(key) as { interviewCount: number };
    monthlyTrend.push({
      month: label,
      cvCount: Number(appRow.cvCount || 0),
      hiredCount: Number(appRow.hiredCount || 0),
      interviewCount: Number(intRow.interviewCount || 0),
    });
  }

  const upcomingList = db.prepare(`
    SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
           j.title AS job_title, j.category AS job_category
    FROM interviews i
    JOIN applications a ON a.id = i.application_id
    JOIN jobs j ON j.id = a.job_id
    WHERE i.status = 'SCHEDULED'
    ORDER BY i.scheduled_at ASC
    LIMIT 6
  `).all() as Record<string, unknown>[];

  const recentApps = db.prepare(`
    SELECT a.*, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
    FROM applications a
    JOIN jobs j ON j.id = a.job_id
    ORDER BY a.created_at DESC
    LIMIT 6
  `).all() as Record<string, unknown>[];

  res.json({
    totals: {
      openJobs: Number(totalsRow.openJobs || 0),
      openHeadcount: Number(totalsRow.openHeadcount || 0),
      totalCvs,
      newCvs: Number(totalsRow.newCvs || 0),
      screeningCvs: Number(totalsRow.screeningCvs || 0),
      interviewStageCvs: Number(totalsRow.interviewStageCvs || 0),
      offerCvs: Number(totalsRow.offerCvs || 0),
      hiredCount,
      rejectedCount: Number(totalsRow.rejectedCount || 0),
      totalInterviews: Number(totalsRow.totalInterviews || 0),
      upcomingInterviews: Number(totalsRow.upcomingInterviews || 0),
      passedInterviews: Number(totalsRow.passedInterviews || 0),
      candidateUsers: Number(totalsRow.candidateUsers || 0),
      conversionRate,
    },
    kpiTargets,
    byCategory,
    monthlyTrend,
    upcomingInterviews: upcomingList.map(mapInterviewRow),
    recentApplications: recentApps.map(mapApplicationRow),
  });
});

// ==================== VITE / STATIC SERVING ====================

const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`TUYEN DUNG HR - CND running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
