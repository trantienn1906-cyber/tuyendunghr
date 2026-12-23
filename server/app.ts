import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { z } from 'zod';

import {
  DbConfigError,
  UPLOAD_DIR,
  ensureInitialized,
  execute,
  getDbMode,
  isUniqueConstraintError,
  needsAdminSetup,
  queryAll,
  queryGet,
  withTransaction,
} from './database.ts';
import {
  clearSessionCookie,
  createRateLimiter,
  extractTokenFromRequest,
  generateSessionToken,
  generateTrackingCode,
  getSessionExpiryIso,
  hashPassword,
  hashSessionToken,
  isSameOriginOrCustomHeader,
  normalizeTelegramUsername,
  normalizeUsername,
  sanitizeExternalUrl,
  setSessionCookie,
  verifyPassword,
} from './auth.ts';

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
  assignedZones: string;
  createdAt: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  authSource?: 'bearer' | 'cookie';
  sessionTokenHash?: string;
}

const ADMIN_SETUP_LOCK_KEY = 708090123;

const app = express();
app.set('trust proxy', 1);
app.set('etag', false);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers (never set X-Frame-Options so iframe previews continue working)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Prevent browser/CDN caching for all API responses so Admin edits/deletions reflect immediately on User side
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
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

function asyncHandler(fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as AuthedRequest, res, next)).catch(next);
  };
}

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
  return req.socket?.remoteAddress || 'unknown';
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
    assignedZones: String(row.assigned_zones || 'ALL'),
    createdAt: String(row.created_at),
  };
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
    isFeatured: Number(row.is_featured || 0) === 1 || row.is_featured === true,
    applicationCount: Number(row.application_count || 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapApplicationRow(row: Record<string, unknown>) {
  const hasCvFlag = row.has_cv_data;
  const hasUploadedCv = Boolean(
    hasCvFlag === true ||
    Number(hasCvFlag || 0) === 1 ||
    (row.cv_storage_name && String(row.cv_storage_name).length > 0)
  );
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
    hasUploadedCv,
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

function mapLogRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    oldStatus: row.old_status === null || row.old_status === undefined ? null : String(row.old_status),
    newStatus: String(row.new_status),
    note: String(row.note),
    changedByName: row.changed_by_name !== undefined ? String(row.changed_by_name) : undefined,
    createdAt: String(row.created_at),
  };
}

const APP_SELECT_COLS = `
  a.id, a.tracking_code, a.job_id, a.user_id, a.full_name, a.date_of_birth, a.phone,
  a.telegram_username, a.email, a.experience_summary, a.expected_salary, a.cover_letter,
  a.cv_url, a.cv_file_name, a.cv_storage_name, a.cv_mime_type,
  CASE WHEN a.cv_data IS NOT NULL OR (a.cv_storage_name IS NOT NULL AND a.cv_storage_name <> '') THEN 1 ELSE 0 END AS has_cv_data,
  a.status, a.admin_note, a.created_at, a.updated_at
`;

async function issueSession(req: Request, res: Response, userId: string, rememberMe = false): Promise<string> {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date().toISOString();
  const expiresAt = getSessionExpiryIso(rememberMe);

  await execute('DELETE FROM sessions WHERE expires_at < ?', [now]);
  await execute(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    [tokenHash, userId, expiresAt, now]
  );
  setSessionCookie(res, rawToken, rememberMe, req);
  return rawToken;
}

// Health check stays available even before DB initialization completes
app.get('/api/health', asyncHandler(async (_req, res) => {
  const dbMode = getDbMode();
  if (dbMode === 'missing') {
    res.status(503).json({
      ok: false,
      configured: false,
      dbMode,
      error: 'Chưa cấu hình biến môi trường DATABASE_URL trên Vercel.',
      time: new Date().toISOString(),
    });
    return;
  }
  await ensureInitialized();
  res.json({ ok: true, configured: true, dbMode, time: new Date().toISOString() });
}));

// Ensure DB schema/seed runs once per cold start for all other /api routes
app.use('/api', asyncHandler(async (_req, _res, next) => {
  await ensureInitialized();
  next();
}));

const attachAuth = asyncHandler(async (req, _res, next) => {
  const { token, source } = extractTokenFromRequest(req);
  if (!token || !source) {
    next();
    return;
  }
  const tokenHash = hashSessionToken(token);
  const now = new Date().toISOString();
  const row = await queryGet<Record<string, unknown>>(
    `SELECT u.id, u.username, u.full_name, u.phone, u.email, u.telegram_phone, u.telegram_username,
            u.role, u.status, u.assigned_zones, u.created_at, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    [tokenHash]
  );

  if (!row || String(row.expires_at) < now || row.status !== 'ACTIVE') {
    if (row) {
      await execute('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
    }
    next();
    return;
  }

  req.user = loadUserByRow(row);
  req.authSource = source;
  req.sessionTokenHash = tokenHash;
  next();
});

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

app.use('/api', attachAuth);
app.use('/api', verifyCookieCsrf);

// ==================== AUTH ====================

app.get('/api/auth/setup-status', asyncHandler(async (_req, res) => {
  res.json({ needsAdminSetup: await needsAdminSetup() });
}));

const setupAdminSchema = z.object({
  username: z.string().trim().min(3, 'Tên đăng nhập tối thiểu 3 ký tự').max(40).regex(/^[a-zA-Z0-9._-]+$/, 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang'),
  password: z.string().min(8, 'Mật khẩu quản trị tối thiểu 8 ký tự').max(128),
  fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự').max(80),
  phone: z.string().trim().max(20).optional().default(''),
});

app.post('/api/auth/setup-admin', asyncHandler(async (req, res) => {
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
  const passwordHash = hashPassword(parsed.data.password);

  const outcome = await withTransaction<'CREATED' | 'ADMIN_EXISTS' | 'USER_EXISTS'>(async (tx) => {
    const adminCount = await tx.queryGet<{ cnt: string | number }>("SELECT COUNT(*) AS cnt FROM users WHERE role = 'ADMIN'");
    if (Number(adminCount?.cnt || 0) > 0) {
      return 'ADMIN_EXISTS';
    }
    const exists = await tx.queryGet<{ id: string }>('SELECT id FROM users WHERE username = ?', [normalized]);
    if (exists) {
      return 'USER_EXISTS';
    }
    await tx.execute(
      `INSERT INTO users (id, username, password_hash, full_name, phone, email, role, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, '', 'ADMIN', 'ACTIVE', ?, ?)`,
      [userId, normalized, passwordHash, parsed.data.fullName, parsed.data.phone || '', now, now]
    );
    return 'CREATED';
  }, ADMIN_SETUP_LOCK_KEY);

  if (outcome === 'ADMIN_EXISTS') {
    res.status(409).json({ error: 'Tài khoản quản trị đã được thiết lập trước đó.' });
    return;
  }
  if (outcome === 'USER_EXISTS') {
    res.status(409).json({ error: 'Tên đăng nhập này đã tồn tại.' });
    return;
  }

  const token = await issueSession(req, res, userId, true);
  const row = await queryGet<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [userId]);
  res.status(201).json({ user: loadUserByRow(row!), token });
}));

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

app.post('/api/auth/register', asyncHandler(async (req, res) => {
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

  const exists = await queryGet<{ id: string }>('SELECT id FROM users WHERE username = ?', [normalized]);
  if (exists) {
    res.status(409).json({ error: 'Tên đăng nhập đã được sử dụng. Vui lòng chọn tên khác.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const phoneVal = parsed.data.phone || parsed.data.telegramPhone;

  try {
    await execute(
      `INSERT INTO users (
        id, username, password_hash, full_name, phone, email,
        telegram_phone, telegram_username, privacy_accepted_at,
        role, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CANDIDATE', 'ACTIVE', ?, ?)`,
      [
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
        now,
      ]
    );
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      res.status(409).json({ error: 'Tên đăng nhập đã được sử dụng. Vui lòng chọn tên khác.' });
      return;
    }
    throw err;
  }

  const token = await issueSession(req, res, id, true);
  const row = await queryGet<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [id]);
  res.status(201).json({ user: loadUserByRow(row!), token });
}));

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập').max(60),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu').max(128),
  rememberMe: z.boolean().optional().default(true),
});

app.post('/api/auth/login', asyncHandler(async (req, res) => {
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
  const row = await queryGet<Record<string, unknown>>('SELECT * FROM users WHERE username = ?', [normalized]);
  if (!row || !verifyPassword(parsed.data.password, String(row.password_hash))) {
    res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
    return;
  }
  if (row.status !== 'ACTIVE') {
    res.status(403).json({ error: 'Tài khoản này đang bị khóa. Vui lòng liên hệ quản trị viên.' });
    return;
  }

  const token = await issueSession(req, res, String(row.id), parsed.data.rememberMe);
  res.json({ user: loadUserByRow(row), token });
}));

app.post('/api/auth/logout', asyncHandler(async (req, res) => {
  if (req.sessionTokenHash) {
    await execute('DELETE FROM sessions WHERE token_hash = ?', [req.sessionTokenHash]);
  }
  clearSessionCookie(res, req);
  res.json({ ok: true });
}));

app.get('/api/auth/me', asyncHandler(async (req, res) => {
  res.json({ user: req.user || null, needsAdminSetup: await needsAdminSetup() });
}));

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(20).optional(),
  telegramPhone: z.string().trim().max(24).optional(),
  telegramUsername: z.string().trim().max(64).optional(),
  email: z.string().trim().max(120).optional(),
  currentPassword: z.string().max(128).optional(),
  newPassword: z.string().min(6).max(128).optional(),
});

app.patch('/api/auth/profile', requireAuth, asyncHandler(async (req, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu cập nhật không hợp lệ.' });
    return;
  }

  const user = req.user!;
  const row = await queryGet<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [user.id]);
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

  await execute(
    `UPDATE users
     SET full_name = ?, phone = ?, email = ?, telegram_phone = ?, telegram_username = ?, password_hash = ?, updated_at = ?
     WHERE id = ?`,
    [
      parsed.data.fullName ?? String(row.full_name),
      parsed.data.phone ?? String(row.phone || ''),
      parsed.data.email ?? String(row.email || ''),
      parsed.data.telegramPhone ?? String(row.telegram_phone || ''),
      nextTgUser,
      newHash,
      now,
      user.id,
    ]
  );

  const updated = await queryGet<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [user.id]);
  res.json({ user: loadUserByRow(updated!) });
}));

// ==================== SETTINGS ====================

app.get('/api/settings/public', asyncHandler(async (_req, res) => {
  const row = await queryGet<{ value: string }>("SELECT value FROM site_settings WHERE key = 'general'");
  if (!row) {
    res.json({ settings: null });
    return;
  }
  try {
    res.json({ settings: JSON.parse(row.value) });
  } catch {
    res.json({ settings: null });
  }
}));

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

app.patch('/api/settings', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Cấu hình không hợp lệ.' });
    return;
  }
  const now = new Date().toISOString();
  await execute(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES ('general', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [JSON.stringify(parsed.data), now]
  );
  res.json({ settings: parsed.data });
}));

// ==================== JOBS ====================

app.get('/api/jobs', asyncHandler(async (req, res) => {
  const scope = typeof req.query.scope === 'string' ? req.query.scope.trim().toLowerCase() : '';
  const isStaff = scope !== 'public' && Boolean(req.user && (req.user.role === 'ADMIN' || req.user.role === 'HR'));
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
    where.push('LOWER(j.location) LIKE LOWER(?)');
    params.push(`%${location}%`);
  }
  if (employmentType) {
    where.push('j.employment_type = ?');
    params.push(employmentType);
  }
  if (q) {
    where.push('(LOWER(j.title) LIKE LOWER(?) OR LOWER(j.code) LIKE LOWER(?) OR LOWER(j.description) LIKE LOWER(?) OR LOWER(j.location) LIKE LOWER(?) OR LOWER(j.category) LIKE LOWER(?))');
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT j.*, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS application_count
     FROM jobs j
     ${whereSql}
     ORDER BY j.is_featured DESC, j.created_at DESC`,
    params
  );

  res.json({ jobs: rows.map(mapJobRow) });
}));

app.get('/api/jobs/:id', asyncHandler(async (req, res) => {
  const row = await queryGet<Record<string, unknown>>(
    `SELECT j.*, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS application_count
     FROM jobs j
     WHERE j.id = ?`,
    [req.params.id]
  );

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
}));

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

app.post('/api/jobs', requireRole('ADMIN', 'HR'), asyncHandler(async (req, res) => {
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
    await execute(
      `INSERT INTO jobs (
        id, code, title, category, location, employment_type, experience,
        salary_min, salary_max, salary_display,
        probation_salary, official_salary, commission_bonus, work_shift, days_off_per_month, work_mode,
        headcount, deadline, description, requirements, benefits, status, is_featured, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, code, d.title, d.category, d.location, d.employmentType, d.experience,
        d.salaryMin, d.salaryMax, d.salaryDisplay,
        d.probationSalary, d.officialSalary, d.commissionBonus, d.workShift, d.daysOffPerMonth, d.workMode,
        d.headcount, d.deadline, d.description, d.requirements, d.benefits, d.status, d.isFeatured ? 1 : 0,
        req.user!.id, now, now,
      ]
    );
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      res.status(409).json({ error: 'Mã bài tuyển dụng đã tồn tại.' });
      return;
    }
    throw err;
  }

  const row = await queryGet<Record<string, unknown>>('SELECT j.*, 0 AS application_count FROM jobs j WHERE j.id = ?', [id]);
  res.status(201).json({ job: mapJobRow(row!) });
}));

app.patch('/api/jobs/:id', requireRole('ADMIN', 'HR'), asyncHandler(async (req, res) => {
  const existing = await queryGet<Record<string, unknown>>('SELECT * FROM jobs WHERE id = ?', [req.params.id]);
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

  await execute(
    `UPDATE jobs SET
      title = ?, category = ?, location = ?, employment_type = ?, experience = ?,
      salary_min = ?, salary_max = ?, salary_display = ?,
      probation_salary = ?, official_salary = ?, commission_bonus = ?, work_shift = ?, days_off_per_month = ?, work_mode = ?,
      headcount = ?, deadline = ?, description = ?, requirements = ?, benefits = ?, status = ?, is_featured = ?, updated_at = ?
     WHERE id = ?`,
    [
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
      req.params.id,
    ]
  );

  const updated = await queryGet<Record<string, unknown>>(
    `SELECT j.*, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS application_count
     FROM jobs j WHERE j.id = ?`,
    [req.params.id]
  );
  res.json({ job: mapJobRow(updated!) });
}));

app.delete('/api/jobs/:id', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const existing = await queryGet('SELECT id FROM jobs WHERE id = ?', [req.params.id]);
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy bài tuyển dụng.' });
    return;
  }
  await execute('DELETE FROM jobs WHERE id = ?', [req.params.id]);
  res.json({ ok: true, id: req.params.id });
}));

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

app.post('/api/applications', (req: Request, res: Response, next: NextFunction) => {
  upload.single('cvFile')(req, res, (err: unknown) => {
    if (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tải file CV.';
      res.status(400).json({ error: msg.includes('File too large') ? 'File CV vượt quá giới hạn 5 MB.' : msg });
      return;
    }
    next();
  });
}, asyncHandler(async (req, res) => {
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
  const job = await queryGet<{ id: string; title: string; status: string }>(
    'SELECT id, title, status FROM jobs WHERE id = ?',
    [d.jobId]
  );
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
  let cvData: Buffer | null = null;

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
    // Store CV bytes directly in the database so uploads persist across Vercel serverless invocations
    cvData = file.buffer;
    cvStorageName = `db:${crypto.randomUUID()}${ext}`;
    cvFileName = path.basename(file.originalname).slice(0, 140);
    cvMimeType = file.mimetype || 'application/octet-stream';
  }

  if (!cvData && !safeCvUrl && !d.experienceSummary) {
    res.status(400).json({ error: 'Vui lòng đính kèm file CV, nhập link CV hoặc tóm tắt kinh nghiệm.' });
    return;
  }

  const appId = crypto.randomUUID();
  const trackingCode = generateTrackingCode();
  const now = new Date().toISOString();

  await execute(
    `INSERT INTO applications (
      id, tracking_code, job_id, user_id, full_name, date_of_birth, phone, telegram_username, email,
      experience_summary, expected_salary, cover_letter, cv_url,
      cv_file_name, cv_storage_name, cv_mime_type, cv_data, status, admin_note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NEW', '', ?, ?)`,
    [
      appId, trackingCode, d.jobId, req.user?.id || null,
      d.fullName, d.dateOfBirth || '', d.phone, cleanTg, d.email || '', d.experienceSummary || '',
      d.expectedSalary || '', d.coverLetter || '', safeCvUrl,
      cvFileName, cvStorageName, cvMimeType, cvData, now, now,
    ]
  );

  await execute(
    `INSERT INTO application_logs (id, application_id, old_status, new_status, note, changed_by_name, created_at)
     VALUES (?, ?, NULL, 'NEW', ?, ?, ?)`,
    [crypto.randomUUID(), appId, 'Hồ sơ ứng tuyển đã được tiếp nhận thành công.', d.fullName, now]
  );

  res.status(201).json({
    id: appId,
    trackingCode,
    jobTitle: job.title,
    status: 'NEW',
    createdAt: now,
  });
}));

app.get('/api/applications/mine', requireAuth, asyncHandler(async (req, res) => {
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT ${APP_SELECT_COLS}, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
     FROM applications a
     JOIN jobs j ON j.id = a.job_id
     WHERE a.user_id = ?
     ORDER BY a.created_at DESC`,
    [req.user!.id]
  );

  const enriched = await Promise.all(
    rows.map(async (row) => {
      const appObj = mapApplicationRow(row);
      const logsRows = await queryAll<Record<string, unknown>>(
        `SELECT id, old_status, new_status, note, changed_by_name, created_at
         FROM application_logs WHERE application_id = ? ORDER BY created_at ASC`,
        [appObj.id]
      );
      const interviews = await queryAll<Record<string, unknown>>(
        `SELECT i.*, a.tracking_code, a.full_name AS candidate_name, j.title AS job_title, j.category AS job_category
         FROM interviews i
         JOIN applications a ON a.id = i.application_id
         JOIN jobs j ON j.id = a.job_id
         WHERE i.application_id = ?
         ORDER BY i.scheduled_at DESC`,
        [appObj.id]
      );
      return {
        ...appObj,
        logs: logsRows.map(mapLogRow),
        interviews: interviews.map(mapInterviewRow),
      };
    })
  );

  res.json({ applications: enriched });
}));

const trackSchema = z.object({
  trackingCode: z.string().trim().min(4).max(30),
  phoneLast4: z.string().trim().regex(/^\d{4}$/, 'Vui lòng nhập đúng 4 số cuối của số điện thoại ứng tuyển'),
});

app.post('/api/applications/track', asyncHandler(async (req, res) => {
  if (!trackRateLimit(`track:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Bạn tra cứu quá nhanh. Vui lòng thử lại sau.' });
    return;
  }
  const parsed = trackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin tra cứu chưa đúng.' });
    return;
  }

  const row = await queryGet<Record<string, unknown>>(
    `SELECT ${APP_SELECT_COLS}, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
     FROM applications a
     JOIN jobs j ON j.id = a.job_id
     WHERE UPPER(a.tracking_code) = ?`,
    [parsed.data.trackingCode.toUpperCase()]
  );

  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ với mã này.' });
    return;
  }

  const digits = String(row.phone || '').replace(/\D/g, '');
  if (!digits.endsWith(parsed.data.phoneLast4)) {
    res.status(404).json({ error: 'Mã hồ sơ hoặc 4 số cuối điện thoại không khớp.' });
    return;
  }

  const logsRows = await queryAll<Record<string, unknown>>(
    `SELECT id, old_status, new_status, note, created_at
     FROM application_logs WHERE application_id = ? ORDER BY created_at ASC`,
    [String(row.id)]
  );

  const interviewRows = await queryAll<Record<string, unknown>>(
    `SELECT round_name, scheduled_at, duration_minutes, mode, location_or_link, status, result
     FROM interviews WHERE application_id = ? ORDER BY scheduled_at DESC`,
    [String(row.id)]
  );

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
      logs: logsRows.map(mapLogRow),
      interviews: interviewRows.map((iv) => ({
        roundName: String(iv.round_name),
        scheduledAt: String(iv.scheduled_at),
        durationMinutes: Number(iv.duration_minutes || 45),
        mode: String(iv.mode),
        locationOrLink: String(iv.location_or_link),
        status: String(iv.status),
        result: String(iv.result),
      })),
    },
  });
}));

app.get('/api/applications', requireRole('ADMIN', 'HR'), asyncHandler(async (req, res) => {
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
    where.push('(LOWER(a.full_name) LIKE LOWER(?) OR LOWER(a.phone) LIKE LOWER(?) OR LOWER(a.tracking_code) LIKE LOWER(?) OR LOWER(j.title) LIKE LOWER(?))');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT ${APP_SELECT_COLS}, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
     FROM applications a
     JOIN jobs j ON j.id = a.job_id
     ${whereSql}
     ORDER BY a.created_at DESC`,
    params
  );

  res.json({ applications: rows.map(mapApplicationRow) });
}));

app.get('/api/applications/:id', requireAuth, asyncHandler(async (req, res) => {
  const row = await queryGet<Record<string, unknown>>(
    `SELECT ${APP_SELECT_COLS}, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
     FROM applications a
     JOIN jobs j ON j.id = a.job_id
     WHERE a.id = ?`,
    [req.params.id]
  );

  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
    return;
  }

  const isStaff = req.user!.role === 'ADMIN' || req.user!.role === 'HR';
  if (!isStaff && row.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Bạn không có quyền xem hồ sơ này.' });
    return;
  }

  const logsRows = await queryAll<Record<string, unknown>>(
    `SELECT id, old_status, new_status, note, changed_by_name, created_at
     FROM application_logs WHERE application_id = ? ORDER BY created_at ASC`,
    [req.params.id]
  );

  const interviews = await queryAll<Record<string, unknown>>(
    `SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
            j.title AS job_title, j.category AS job_category
     FROM interviews i
     JOIN applications a ON a.id = i.application_id
     JOIN jobs j ON j.id = a.job_id
     WHERE i.application_id = ?
     ORDER BY i.scheduled_at DESC`,
    [req.params.id]
  );

  res.json({
    application: {
      ...mapApplicationRow(row),
      logs: logsRows.map(mapLogRow),
      interviews: interviews.map(mapInterviewRow),
    },
  });
}));

app.get('/api/applications/:id/cv', requireAuth, asyncHandler(async (req, res) => {
  const row = await queryGet<Record<string, unknown>>(
    'SELECT id, user_id, cv_file_name, cv_storage_name, cv_mime_type, cv_data FROM applications WHERE id = ?',
    [req.params.id]
  );

  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
    return;
  }
  const isStaff = req.user!.role === 'ADMIN' || req.user!.role === 'HR';
  if (!isStaff && row.user_id !== req.user!.id) {
    res.status(403).json({ error: 'Bạn không có quyền tải tệp CV này.' });
    return;
  }

  const safeDownloadName = String(row.cv_file_name || 'cv.pdf').replace(/["\r\n]/g, '_');
  const mimeType = String(row.cv_mime_type || 'application/octet-stream');

  // Primary source: binary CV stored in DB (works on both Vercel PostgreSQL and local SQLite)
  if (row.cv_data) {
    const buffer = Buffer.isBuffer(row.cv_data)
      ? row.cv_data
      : Buffer.from(row.cv_data as Uint8Array);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeDownloadName)}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
    return;
  }

  // Legacy fallback for previously uploaded local disk files
  const storageName = String(row.cv_storage_name || '');
  if (!storageName || storageName.startsWith('db:')) {
    res.status(404).json({ error: 'Hồ sơ này không có tệp CV đính kèm.' });
    return;
  }

  const resolvedPath = path.resolve(UPLOAD_DIR, path.basename(storageName));
  if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Tệp CV không còn tồn tại trên máy chủ.' });
    return;
  }

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeDownloadName)}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolvedPath);
}));

const updateAppStatusSchema = z.object({
  status: z.enum(APP_STATUSES),
  note: z.string().trim().max(1000).optional().default(''),
  adminNote: z.string().trim().max(1000).optional(),
});

app.patch('/api/applications/:id/status', requireRole('ADMIN', 'HR'), asyncHandler(async (req, res) => {
  const existing = await queryGet<{ id: string; status: string; admin_note: string }>(
    'SELECT id, status, admin_note FROM applications WHERE id = ?',
    [req.params.id]
  );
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

  await execute(
    'UPDATE applications SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?',
    [parsed.data.status, nextAdminNote, now, req.params.id]
  );

  const logNote = parsed.data.note || `Chuyển trạng thái từ ${STATUS_LABELS[existing.status] || existing.status} sang ${STATUS_LABELS[parsed.data.status] || parsed.data.status}.`;
  await execute(
    `INSERT INTO application_logs (id, application_id, old_status, new_status, note, changed_by_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), req.params.id, existing.status, parsed.data.status, logNote, req.user!.fullName, now]
  );

  const updated = await queryGet<Record<string, unknown>>(
    `SELECT ${APP_SELECT_COLS}, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
     FROM applications a JOIN jobs j ON j.id = a.job_id WHERE a.id = ?`,
    [req.params.id]
  );

  res.json({ application: mapApplicationRow(updated!) });
}));

app.delete('/api/applications/:id', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const row = await queryGet<{ cv_storage_name: string }>('SELECT cv_storage_name FROM applications WHERE id = ?', [req.params.id]);
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
    return;
  }
  await execute('DELETE FROM applications WHERE id = ?', [req.params.id]);
  if (row.cv_storage_name && !row.cv_storage_name.startsWith('db:')) {
    const filePath = path.resolve(UPLOAD_DIR, path.basename(row.cv_storage_name));
    if (filePath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch { /* ignore */ }
    }
  }
  res.json({ ok: true });
}));

// ==================== INTERVIEWS ====================

app.get('/api/interviews', requireAuth, asyncHandler(async (req, res) => {
  const isStaff = req.user!.role === 'ADMIN' || req.user!.role === 'HR';
  const rows = isStaff
    ? await queryAll<Record<string, unknown>>(
        `SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
                j.title AS job_title, j.category AS job_category
         FROM interviews i
         JOIN applications a ON a.id = i.application_id
         JOIN jobs j ON j.id = a.job_id
         ORDER BY i.scheduled_at DESC`
      )
    : await queryAll<Record<string, unknown>>(
        `SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
                j.title AS job_title, j.category AS job_category
         FROM interviews i
         JOIN applications a ON a.id = i.application_id
         JOIN jobs j ON j.id = a.job_id
         WHERE a.user_id = ?
         ORDER BY i.scheduled_at DESC`,
        [req.user!.id]
      );

  res.json({ interviews: rows.map(mapInterviewRow) });
}));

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

app.post('/api/interviews', requireRole('ADMIN', 'HR'), asyncHandler(async (req, res) => {
  const parsed = createInterviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin lịch phỏng vấn chưa hợp lệ.' });
    return;
  }

  const d = parsed.data;
  const appRow = await queryGet<{ id: string; status: string }>('SELECT id, status FROM applications WHERE id = ?', [d.applicationId]);
  if (!appRow) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ ứng viên.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await execute(
    `INSERT INTO interviews (
      id, application_id, round_name, scheduled_at, duration_minutes,
      mode, location_or_link, interviewer_name, notes, status, result, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', 'PENDING', ?, ?, ?)`,
    [
      id, d.applicationId, d.roundName, d.scheduledAt, d.durationMinutes,
      d.mode, d.locationOrLink, d.interviewerName, d.notes || '', req.user!.id, now, now,
    ]
  );

  if (appRow.status === 'NEW' || appRow.status === 'SCREENING') {
    await execute("UPDATE applications SET status = 'INTERVIEW', updated_at = ? WHERE id = ?", [now, d.applicationId]);
    await execute(
      `INSERT INTO application_logs (id, application_id, old_status, new_status, note, changed_by_name, created_at)
       VALUES (?, ?, ?, 'INTERVIEW', ?, ?, ?)`,
      [crypto.randomUUID(), d.applicationId, appRow.status, `Đã xếp lịch phỏng vấn: ${d.roundName} (${d.mode}).`, req.user!.fullName, now]
    );
  }

  const created = await queryGet<Record<string, unknown>>(
    `SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
            j.title AS job_title, j.category AS job_category
     FROM interviews i
     JOIN applications a ON a.id = i.application_id
     JOIN jobs j ON j.id = a.job_id
     WHERE i.id = ?`,
    [id]
  );

  res.status(201).json({ interview: mapInterviewRow(created!) });
}));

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

app.patch('/api/interviews/:id', requireRole('ADMIN', 'HR'), asyncHandler(async (req, res) => {
  const existing = await queryGet<Record<string, unknown>>('SELECT * FROM interviews WHERE id = ?', [req.params.id]);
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

  await execute(
    `UPDATE interviews SET
      round_name = ?, scheduled_at = ?, duration_minutes = ?, mode = ?,
      location_or_link = ?, interviewer_name = ?, notes = ?, status = ?, result = ?, updated_at = ?
     WHERE id = ?`,
    [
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
      req.params.id,
    ]
  );

  const updated = await queryGet<Record<string, unknown>>(
    `SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
            j.title AS job_title, j.category AS job_category
     FROM interviews i
     JOIN applications a ON a.id = i.application_id
     JOIN jobs j ON j.id = a.job_id
     WHERE i.id = ?`,
    [req.params.id]
  );

  res.json({ interview: mapInterviewRow(updated!) });
}));

app.delete('/api/interviews/:id', requireRole('ADMIN', 'HR'), asyncHandler(async (req, res) => {
  await execute('DELETE FROM interviews WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

// ==================== ADMIN USERS ====================

app.get('/api/admin/users', requireRole('ADMIN'), asyncHandler(async (_req, res) => {
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT id, username, full_name, phone, email, telegram_phone, telegram_username, role, status, assigned_zones, created_at, updated_at
     FROM users
     ORDER BY
       CASE role WHEN 'ADMIN' THEN 1 WHEN 'HR' THEN 2 ELSE 3 END,
       created_at DESC`
  );

  res.json({ users: rows.map(loadUserByRow) });
}));

const createUserSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(6).max(128),
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(20).optional().default(''),
  email: z.string().trim().max(120).optional().default(''),
  role: z.enum(['ADMIN', 'HR', 'CANDIDATE']).default('HR'),
  assignedZones: z.string().trim().max(300).optional().default('ALL'),
});

app.post('/api/admin/users', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu tài khoản không hợp lệ.' });
    return;
  }
  const normalized = normalizeUsername(parsed.data.username);
  const exists = await queryGet('SELECT id FROM users WHERE username = ?', [normalized]);
  if (exists) {
    res.status(409).json({ error: 'Tên đăng nhập đã tồn tại.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await execute(
    `INSERT INTO users (id, username, password_hash, full_name, phone, email, role, status, assigned_zones, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
    [
      id, normalized, hashPassword(parsed.data.password),
      parsed.data.fullName, parsed.data.phone || '', parsed.data.email || '',
      parsed.data.role, parsed.data.assignedZones || 'ALL', now, now,
    ]
  );
  const row = await queryGet<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [id]);
  res.status(201).json({ user: loadUserByRow(row!) });
}));

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().max(120).optional(),
  role: z.enum(['ADMIN', 'HR', 'CANDIDATE']).optional(),
  status: z.enum(['ACTIVE', 'LOCKED']).optional(),
  assignedZones: z.string().trim().max(300).optional(),
  newPassword: z.string().min(6).max(128).optional(),
});

app.patch('/api/admin/users/:id', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const target = await queryGet<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [req.params.id]);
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
  if (target.role === 'ADMIN' && ((d.role && d.role !== 'ADMIN') || d.status === 'LOCKED')) {
    const activeAdmins = await queryGet<{ cnt: string | number }>("SELECT COUNT(*) AS cnt FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE'");
    if (Number(activeAdmins?.cnt || 0) <= 1) {
      res.status(400).json({ error: 'Phải giữ lại ít nhất 1 tài khoản Admin đang hoạt động.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const nextHash = d.newPassword ? hashPassword(d.newPassword) : String(target.password_hash);
  await execute(
    `UPDATE users SET full_name = ?, phone = ?, email = ?, role = ?, status = ?, assigned_zones = ?, password_hash = ?, updated_at = ?
     WHERE id = ?`,
    [
      d.fullName ?? String(target.full_name),
      d.phone ?? String(target.phone || ''),
      d.email ?? String(target.email || ''),
      d.role ?? String(target.role),
      d.status ?? String(target.status),
      d.assignedZones ?? String(target.assigned_zones || 'ALL'),
      nextHash,
      now,
      req.params.id,
    ]
  );

  if (d.status === 'LOCKED') {
    await execute('DELETE FROM sessions WHERE user_id = ?', [req.params.id]);
  }

  const updated = await queryGet<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', [req.params.id]);
  res.json({ user: loadUserByRow(updated!) });
}));

app.delete('/api/admin/users/:id', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  if (req.params.id === req.user!.id) {
    res.status(400).json({ error: 'Không thể tự xóa tài khoản đang đăng nhập.' });
    return;
  }
  const target = await queryGet<{ role: string }>('SELECT role FROM users WHERE id = ?', [req.params.id]);
  if (!target) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    return;
  }
  if (target.role === 'ADMIN') {
    const admins = await queryGet<{ cnt: string | number }>("SELECT COUNT(*) AS cnt FROM users WHERE role = 'ADMIN'");
    if (Number(admins?.cnt || 0) <= 1) {
      res.status(400).json({ error: 'Không thể xóa tài khoản Admin cuối cùng.' });
      return;
    }
  }
  await execute('DELETE FROM users WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

// ==================== DASHBOARD & KPI ====================

app.get('/api/dashboard/stats', requireRole('ADMIN', 'HR'), asyncHandler(async (_req, res) => {
  const settingsRow = await queryGet<{ value: string }>("SELECT value FROM site_settings WHERE key = 'general'");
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

  const totalsRow = (await queryGet<Record<string, string | number>>(`
    SELECT
      (SELECT COUNT(*) FROM jobs WHERE status = 'OPEN') AS open_jobs,
      (SELECT COALESCE(SUM(headcount), 0) FROM jobs WHERE status = 'OPEN') AS open_headcount,
      (SELECT COUNT(*) FROM applications) AS total_cvs,
      (SELECT COUNT(*) FROM applications WHERE status = 'NEW') AS new_cvs,
      (SELECT COUNT(*) FROM applications WHERE status = 'SCREENING') AS screening_cvs,
      (SELECT COUNT(*) FROM applications WHERE status = 'INTERVIEW') AS interview_stage_cvs,
      (SELECT COUNT(*) FROM applications WHERE status = 'OFFER') AS offer_cvs,
      (SELECT COUNT(*) FROM applications WHERE status = 'HIRED') AS hired_count,
      (SELECT COUNT(*) FROM applications WHERE status = 'REJECTED') AS rejected_count,
      (SELECT COUNT(*) FROM interviews) AS total_interviews,
      (SELECT COUNT(*) FROM interviews WHERE status = 'SCHEDULED') AS upcoming_interviews,
      (SELECT COUNT(*) FROM interviews WHERE result = 'PASSED') AS passed_interviews,
      (SELECT COUNT(*) FROM users WHERE role = 'CANDIDATE') AS candidate_users
  `)) || {};

  const totalCvs = Number(totalsRow.total_cvs || 0);
  const hiredCount = Number(totalsRow.hired_count || 0);
  const conversionRate = totalCvs > 0 ? Number(((hiredCount / totalCvs) * 100).toFixed(1)) : 0;

  const byCategoryRows = await queryAll<Record<string, unknown>>(`
    SELECT
      j.category,
      COUNT(DISTINCT j.id) AS jobs_count,
      COALESCE(COUNT(a.id), 0) AS cv_count,
      COALESCE(SUM(CASE WHEN a.status = 'INTERVIEW' THEN 1 ELSE 0 END), 0) AS interview_count,
      COALESCE(SUM(CASE WHEN a.status = 'OFFER' THEN 1 ELSE 0 END), 0) AS offer_count,
      COALESCE(SUM(CASE WHEN a.status = 'HIRED' THEN 1 ELSE 0 END), 0) AS hired_count
    FROM jobs j
    LEFT JOIN applications a ON a.job_id = j.id
    GROUP BY j.category
  `);

  const catMap = new Map(byCategoryRows.map((r) => [String(r.category), r]));
  const byCategory = CATEGORIES.map((cat) => {
    const r = catMap.get(cat);
    return {
      category: cat,
      jobsCount: Number(r?.jobs_count || 0),
      cvCount: Number(r?.cv_count || 0),
      interviewCount: Number(r?.interview_count || 0),
      offerCount: Number(r?.offer_count || 0),
      hiredCount: Number(r?.hired_count || 0),
    };
  });

  const monthlyTrend: { month: string; cvCount: number; hiredCount: number; interviewCount: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`;
    const appRow = await queryGet<{ cv_count: string | number; hired_count: string | number }>(
      `SELECT
         COUNT(*) AS cv_count,
         COALESCE(SUM(CASE WHEN status = 'HIRED' THEN 1 ELSE 0 END), 0) AS hired_count
       FROM applications
       WHERE SUBSTR(created_at, 1, 7) = ?`,
      [key]
    );
    const intRow = await queryGet<{ interview_count: string | number }>(
      `SELECT COUNT(*) AS interview_count
       FROM interviews
       WHERE SUBSTR(scheduled_at, 1, 7) = ?`,
      [key]
    );
    monthlyTrend.push({
      month: label,
      cvCount: Number(appRow?.cv_count || 0),
      hiredCount: Number(appRow?.hired_count || 0),
      interviewCount: Number(intRow?.interview_count || 0),
    });
  }

  const upcomingList = await queryAll<Record<string, unknown>>(
    `SELECT i.*, a.tracking_code, a.full_name AS candidate_name, a.phone AS candidate_phone,
            j.title AS job_title, j.category AS job_category
     FROM interviews i
     JOIN applications a ON a.id = i.application_id
     JOIN jobs j ON j.id = a.job_id
     WHERE i.status = 'SCHEDULED'
     ORDER BY i.scheduled_at ASC
     LIMIT 6`
  );

  const recentApps = await queryAll<Record<string, unknown>>(
    `SELECT ${APP_SELECT_COLS}, j.title AS job_title, j.code AS job_code, j.category AS job_category, j.location AS job_location
     FROM applications a
     JOIN jobs j ON j.id = a.job_id
     ORDER BY a.created_at DESC
     LIMIT 6`
  );

  res.json({
    totals: {
      openJobs: Number(totalsRow.open_jobs || 0),
      openHeadcount: Number(totalsRow.open_headcount || 0),
      totalCvs,
      newCvs: Number(totalsRow.new_cvs || 0),
      screeningCvs: Number(totalsRow.screening_cvs || 0),
      interviewStageCvs: Number(totalsRow.interview_stage_cvs || 0),
      offerCvs: Number(totalsRow.offer_cvs || 0),
      hiredCount,
      rejectedCount: Number(totalsRow.rejected_count || 0),
      totalInterviews: Number(totalsRow.total_interviews || 0),
      upcomingInterviews: Number(totalsRow.upcoming_interviews || 0),
      passedInterviews: Number(totalsRow.passed_interviews || 0),
      candidateUsers: Number(totalsRow.candidate_users || 0),
      conversionRate,
    },
    kpiTargets,
    byCategory,
    monthlyTrend,
    upcomingInterviews: upcomingList.map(mapInterviewRow),
    recentApplications: recentApps.map(mapApplicationRow),
  });
}));

// ==================== PORTAL CONFIG (USDT/VND RATE & RECRUITER USERNAME) ====================

interface PortalConfig {
  usdtToVndRate: number;
  recruiterUsername: string;
  updatedAt: string;
}

async function getPortalConfig(): Promise<PortalConfig> {
  const row = await queryGet<{ value: string; updated_at: string }>(
    "SELECT value, updated_at FROM site_settings WHERE key = 'portal_config'"
  );
  if (row) {
    try {
      const parsed = JSON.parse(row.value) as Partial<PortalConfig>;
      return {
        usdtToVndRate: Number(parsed.usdtToVndRate) > 0 ? Number(parsed.usdtToVndRate) : 25500,
        recruiterUsername: typeof parsed.recruiterUsername === 'string' && parsed.recruiterUsername.trim()
          ? parsed.recruiterUsername.trim()
          : '@hrcnd_admin',
        updatedAt: String(parsed.updatedAt || row.updated_at || new Date().toISOString()),
      };
    } catch {
      // fall through to default
    }
  }
  return {
    usdtToVndRate: 25500,
    recruiterUsername: '@hrcnd_admin',
    updatedAt: new Date().toISOString(),
  };
}

app.get('/api/portal/config', asyncHandler(async (_req, res) => {
  res.json({ config: await getPortalConfig() });
}));

const portalConfigSchema = z.object({
  usdtToVndRate: z.number().finite().min(1000, 'Tỷ giá USDT/VND phải lớn hơn 1,000').max(1000000),
  recruiterUsername: z.string().trim().min(2, 'Username nhà tuyển dụng tối thiểu 2 ký tự').max(80),
});

app.patch('/api/portal/config', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const parsed = portalConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Cấu hình không hợp lệ.' });
    return;
  }
  const now = new Date().toISOString();
  const next: PortalConfig = {
    usdtToVndRate: Math.round(parsed.data.usdtToVndRate),
    recruiterUsername: parsed.data.recruiterUsername.startsWith('@')
      ? parsed.data.recruiterUsername
      : `@${parsed.data.recruiterUsername}`,
    updatedAt: now,
  };
  await execute(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES ('portal_config', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [JSON.stringify(next), now]
  );
  res.json({ config: next });
}));

// ==================== RECRUITMENT ZONES ====================

function mapZoneRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    shortSubtitle: String(row.short_subtitle || ''),
    avatarKey: String(row.avatar_key || 'hr'),
    sortOrder: Number(row.sort_order || 1),
    isPrimaryGrid: Number(row.is_primary_grid || 0) === 1 || row.is_primary_grid === true,
    ageRequirement: String(row.age_requirement || ''),
    baseSalaryUsdt: Number(row.base_salary_usdt || 0),
    baseSalaryNote: String(row.base_salary_note || ''),
    bonusUsdt: Number(row.bonus_usdt || 0),
    bonusText: String(row.bonus_text || ''),
    allowanceUsdt: Number(row.allowance_usdt || 0),
    allowanceText: String(row.allowance_text || ''),
    daysOff: String(row.days_off || ''),
    offSchedule: String(row.off_schedule || ''),
    requirements: String(row.requirements || ''),
    description: String(row.description || ''),
    isActive: Number(row.is_active ?? 1) === 1 || row.is_active === true,
    profileCount: Number(row.profile_count || 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

const zoneSchema = z.object({
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/, 'Mã khu vực chỉ gồm chữ, số, dấu gạch ngang/dưới').optional(),
  name: z.string().trim().min(2, 'Tên khu vực tối thiểu 2 ký tự').max(80),
  shortSubtitle: z.string().trim().max(240).optional().default(''),
  avatarKey: z.enum(['hr', 'sale', 'seo', 'telesale', 'it']).default('hr'),
  sortOrder: z.number().int().min(1).max(999).default(10),
  isPrimaryGrid: z.boolean().default(false),
  ageRequirement: z.string().trim().min(1, 'Vui lòng nhập độ tuổi yêu cầu').max(80),
  baseSalaryUsdt: z.number().finite().min(0).max(1000000),
  baseSalaryNote: z.string().trim().max(240).optional().default(''),
  bonusUsdt: z.number().finite().min(0).max(1000000).default(0),
  bonusText: z.string().trim().max(500).optional().default(''),
  allowanceUsdt: z.number().finite().min(0).max(1000000).default(0),
  allowanceText: z.string().trim().max(500).optional().default(''),
  daysOff: z.string().trim().max(160).optional().default(''),
  offSchedule: z.string().trim().max(260).optional().default(''),
  requirements: z.string().trim().max(4000).optional().default(''),
  description: z.string().trim().max(4000).optional().default(''),
  isActive: z.boolean().default(true),
});

app.get('/api/zones', asyncHandler(async (req, res) => {
  const scope = typeof req.query.scope === 'string' ? req.query.scope.trim().toLowerCase() : '';
  const isStaff = scope !== 'public' && Boolean(req.user && (req.user.role === 'ADMIN' || req.user.role === 'HR'));
  const whereSql = isStaff ? '' : 'WHERE z.is_active = 1';
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT z.*, (SELECT COUNT(*) FROM candidate_profiles p WHERE p.zone_id = z.id OR UPPER(p.interview_position) = UPPER(z.name)) AS profile_count
     FROM recruitment_zones z
     ${whereSql}
     ORDER BY z.is_primary_grid DESC, z.sort_order ASC, z.created_at ASC`
  );
  res.json({ zones: rows.map(mapZoneRow) });
}));

app.get('/api/zones/:id', asyncHandler(async (req, res) => {
  const row = await queryGet<Record<string, unknown>>(
    `SELECT z.*, (SELECT COUNT(*) FROM candidate_profiles p WHERE p.zone_id = z.id OR UPPER(p.interview_position) = UPPER(z.name)) AS profile_count
     FROM recruitment_zones z WHERE z.id = ?`,
    [req.params.id]
  );
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy khu vực tuyển dụng.' });
    return;
  }
  const isStaff = req.user && (req.user.role === 'ADMIN' || req.user.role === 'HR');
  if (!isStaff && Number(row.is_active ?? 1) !== 1 && row.is_active !== true) {
    res.status(404).json({ error: 'Khu vực tuyển dụng này đang tạm đóng.' });
    return;
  }
  res.json({ zone: mapZoneRow(row) });
}));

app.post('/api/zones', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const parsed = zoneSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin khu vực chưa hợp lệ.' });
    return;
  }
  const d = parsed.data;
  const id = `zone-${crypto.randomUUID()}`;
  const rawCode = d.code || d.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_');
  const code = rawCode.replace(/^_+|_+$/g, '').toUpperCase().slice(0, 36) || `ZONE_${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();

  try {
    await execute(
      `INSERT INTO recruitment_zones (
        id, code, name, short_subtitle, avatar_key, sort_order, is_primary_grid,
        age_requirement, base_salary_usdt, base_salary_note, bonus_usdt, bonus_text,
        allowance_usdt, allowance_text, days_off, off_schedule, requirements, description,
        is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, code, d.name, d.shortSubtitle, d.avatarKey, d.sortOrder, d.isPrimaryGrid ? 1 : 0,
        d.ageRequirement, d.baseSalaryUsdt, d.baseSalaryNote, d.bonusUsdt, d.bonusText,
        d.allowanceUsdt, d.allowanceText, d.daysOff, d.offSchedule, d.requirements, d.description,
        d.isActive ? 1 : 0, now, now,
      ]
    );
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      res.status(409).json({ error: 'Mã khu vực tuyển dụng đã tồn tại.' });
      return;
    }
    throw err;
  }

  const row = await queryGet<Record<string, unknown>>('SELECT z.*, 0 AS profile_count FROM recruitment_zones z WHERE z.id = ?', [id]);
  res.status(201).json({ zone: mapZoneRow(row!) });
}));

app.patch('/api/zones/:id', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const existing = await queryGet<Record<string, unknown>>('SELECT * FROM recruitment_zones WHERE id = ?', [req.params.id]);
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy khu vực tuyển dụng.' });
    return;
  }
  const parsed = zoneSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu cập nhật khu vực chưa hợp lệ.' });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();

  await execute(
    `UPDATE recruitment_zones SET
      name = ?, short_subtitle = ?, avatar_key = ?, sort_order = ?, is_primary_grid = ?,
      age_requirement = ?, base_salary_usdt = ?, base_salary_note = ?, bonus_usdt = ?, bonus_text = ?,
      allowance_usdt = ?, allowance_text = ?, days_off = ?, off_schedule = ?, requirements = ?, description = ?,
      is_active = ?, updated_at = ?
     WHERE id = ?`,
    [
      d.name ?? String(existing.name),
      d.shortSubtitle ?? String(existing.short_subtitle || ''),
      d.avatarKey ?? String(existing.avatar_key || 'hr'),
      d.sortOrder ?? Number(existing.sort_order || 1),
      d.isPrimaryGrid !== undefined ? (d.isPrimaryGrid ? 1 : 0) : Number(existing.is_primary_grid || 0),
      d.ageRequirement ?? String(existing.age_requirement || ''),
      d.baseSalaryUsdt ?? Number(existing.base_salary_usdt || 0),
      d.baseSalaryNote ?? String(existing.base_salary_note || ''),
      d.bonusUsdt ?? Number(existing.bonus_usdt || 0),
      d.bonusText ?? String(existing.bonus_text || ''),
      d.allowanceUsdt ?? Number(existing.allowance_usdt || 0),
      d.allowanceText ?? String(existing.allowance_text || ''),
      d.daysOff ?? String(existing.days_off || ''),
      d.offSchedule ?? String(existing.off_schedule || ''),
      d.requirements ?? String(existing.requirements || ''),
      d.description ?? String(existing.description || ''),
      d.isActive !== undefined ? (d.isActive ? 1 : 0) : Number(existing.is_active ?? 1),
      now,
      req.params.id,
    ]
  );

  const row = await queryGet<Record<string, unknown>>(
    `SELECT z.*, (SELECT COUNT(*) FROM candidate_profiles p WHERE p.zone_id = z.id OR UPPER(p.interview_position) = UPPER(z.name)) AS profile_count
     FROM recruitment_zones z WHERE z.id = ?`,
    [req.params.id]
  );
  res.json({ zone: mapZoneRow(row!) });
}));

app.delete('/api/zones/:id', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const existing = await queryGet('SELECT id FROM recruitment_zones WHERE id = ?', [req.params.id]);
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy khu vực tuyển dụng.' });
    return;
  }
  await execute('DELETE FROM recruitment_zones WHERE id = ?', [req.params.id]);
  res.json({ ok: true, id: req.params.id });
}));

// ==================== CANDIDATE SUMMARY PROFILES (TÓM TẮT ỨNG VIÊN - HR CND) ====================

const PROFILE_STATUSES = ['NEW', 'REVIEWING', 'INTERVIEW', 'PASSED', 'HIRED', 'REJECTED'] as const;
const PROFILE_STATUS_LABELS: Record<string, string> = {
  NEW: 'Mới gửi',
  REVIEWING: 'Đang xem xét',
  INTERVIEW: 'Hẹn phỏng vấn',
  PASSED: 'Đậu phỏng vấn',
  HIRED: 'Đã nhận việc',
  REJECTED: 'Từ chối',
};

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
function validatePortraitImageMagic(buffer: Buffer, ext: string): string | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if ((ext === '.jpg' || ext === '.jpeg') && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (ext === '.png' && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  // WEBP: RIFF....WEBP
  if (
    ext === '.webp' &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseUserAllowedZones(user?: AuthUser): 'ALL' | Set<string> {
  if (!user) return new Set();
  if (user.role === 'ADMIN') return 'ALL';
  const raw = (user.assignedZones || 'ALL').trim();
  if (!raw || raw.toUpperCase() === 'ALL') return 'ALL';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
  );
}

function canStaffAccessProfile(user: AuthUser, row: Record<string, unknown>): boolean {
  if (user.role === 'ADMIN') return true;
  if (user.role !== 'HR') return false;
  const allowed = parseUserAllowedZones(user);
  if (allowed === 'ALL') return true;
  const pos = String(row.interview_position || '').trim().toUpperCase();
  const zCode = String(row.zone_code || '').trim().toUpperCase();
  return allowed.has(pos) || (zCode.length > 0 && allowed.has(zCode));
}

interface WorkExperienceItem {
  timeRange: string;
  companyName: string;
  position: string;
  workLocation: string;
  leaveReason: string;
}

function mapCandidateProfileRow(row: Record<string, unknown>) {
  let experiences: WorkExperienceItem[] = [];
  try {
    const parsed = JSON.parse(String(row.experiences_json || '[]'));
    if (Array.isArray(parsed)) {
      experiences = parsed.map((item) => ({
        timeRange: String(item?.timeRange || ''),
        companyName: String(item?.companyName || ''),
        position: String(item?.position || ''),
        workLocation: String(item?.workLocation || ''),
        leaveReason: String(item?.leaveReason || ''),
      }));
    }
  } catch {
    experiences = [];
  }

  return {
    id: String(row.id),
    trackingCode: String(row.tracking_code),
    userId: row.user_id ? String(row.user_id) : null,
    zoneId: row.zone_id ? String(row.zone_id) : null,
    zoneCode: row.zone_code ? String(row.zone_code) : '',
    interviewPosition: String(row.interview_position || ''),
    recruiterUsername: String(row.recruiter_username || ''),
    vietnameseName: String(row.vietnamese_name || ''),
    englishName: String(row.english_name || ''),
    dateOfBirth: String(row.date_of_birth || ''),
    knowsChinese: String(row.knows_chinese || 'Không'),
    experiences,
    recentAchievement: String(row.recent_achievement || ''),
    supervisorExperience: String(row.supervisor_experience || ''),
    supervisorKpi: String(row.supervisor_kpi || ''),
    avgMonthlyHires: String(row.avg_monthly_hires || ''),
    peakMonthlyHires: String(row.peak_monthly_hires || ''),
    strengths: String(row.strengths || ''),
    hasTiktokChannel: String(row.has_tiktok_channel || ''),
    hasTelegramChannel: String(row.has_telegram_channel || ''),
    availableStartDate: String(row.available_start_date || ''),
    hrConsultedQh88Kpi: String(row.hr_consulted_qh88_kpi || ''),
    understandsQh88Kpi: String(row.understands_qh88_kpi || ''),
    currentLocation: String(row.current_location || ''),
    interviewDate: String(row.interview_date || ''),
    candidateSource: String(row.candidate_source || ''),
    phone: String(row.phone || ''),
    telegramUsername: String(row.telegram_username || ''),
    portraitFileName: String(row.portrait_file_name || ''),
    hasPortrait: Boolean(Number(row.has_portrait || 0) === 1 || row.has_portrait === true),
    status: String(row.status || 'NEW'),
    adminNote: String(row.admin_note || ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

const PROFILE_SELECT_COLS = `
  p.id, p.tracking_code, p.user_id, p.zone_id, p.interview_position, p.recruiter_username,
  p.vietnamese_name, p.english_name, p.date_of_birth, p.knows_chinese, p.experiences_json,
  p.recent_achievement, p.supervisor_experience, p.supervisor_kpi, p.avg_monthly_hires,
  p.peak_monthly_hires, p.strengths, p.has_tiktok_channel, p.has_telegram_channel,
  p.available_start_date, p.hr_consulted_qh88_kpi, p.understands_qh88_kpi,
  p.current_location, p.interview_date, p.candidate_source, p.phone, p.telegram_username,
  p.portrait_file_name, p.portrait_mime_type,
  CASE WHEN p.portrait_data IS NOT NULL THEN 1 ELSE 0 END AS has_portrait,
  p.status, p.admin_note, p.created_at, p.updated_at,
  z.code AS zone_code
`;

const candidateProfileSchema = z.object({
  vietnameseName: z.string().trim().min(2, 'Vui lòng nhập Tên tiếng Việt').max(120),
  englishName: z.string().trim().max(120).optional().default(''),
  dateOfBirth: z.string().trim().min(4, 'Vui lòng nhập Ngày/Tháng/Năm sinh').max(40),
  interviewPosition: z.string().trim().min(2, 'Vui lòng chọn Vị trí phỏng vấn').max(80),
  zoneId: z.string().trim().max(100).optional().default(''),
  knowsChinese: z.string().trim().max(40).optional().default('Không'),
  experiencesJson: z.string().max(15000).optional().default('[]'),
  recentAchievement: z.string().trim().max(1500).optional().default(''),
  supervisorExperience: z.string().trim().max(500).optional().default(''),
  supervisorKpi: z.string().trim().max(500).optional().default(''),
  avgMonthlyHires: z.string().trim().max(200).optional().default(''),
  peakMonthlyHires: z.string().trim().max(200).optional().default(''),
  strengths: z.string().trim().max(1200).optional().default(''),
  hasTiktokChannel: z.string().trim().max(400).optional().default(''),
  hasTelegramChannel: z.string().trim().max(400).optional().default(''),
  availableStartDate: z.string().trim().max(200).optional().default(''),
  hrConsultedQh88Kpi: z.string().trim().max(200).optional().default(''),
  understandsQh88Kpi: z.string().trim().max(200).optional().default(''),
  currentLocation: z.string().trim().min(2, 'Vui lòng nhập nơi ở hiện tại').max(240),
  interviewDate: z.string().trim().min(4, 'Vui lòng chọn ngày phỏng vấn').max(40),
  candidateSource: z.string().trim().min(1, 'Vui lòng nhập nguồn ứng viên').max(200),
  phone: z.string().trim().max(30).optional().default(''),
  telegramUsername: z.string().trim().max(80).optional().default(''),
});

app.post('/api/candidate-profiles', (req: Request, res: Response, next: NextFunction) => {
  upload.single('portrait')(req, res, (err: unknown) => {
    if (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tải ảnh chân dung.';
      res.status(400).json({ error: msg.includes('File too large') ? 'Ảnh chân dung vượt quá giới hạn 5 MB.' : msg });
      return;
    }
    next();
  });
}, asyncHandler(async (req, res) => {
  if (!applyRateLimit(`profile:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Bạn đã gửi quá nhiều hồ sơ trong thời gian ngắn.' });
    return;
  }

  const parsed = candidateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin hồ sơ chưa hợp lệ.' });
    return;
  }

  const file = (req as Request & { file?: Express.Multer.File }).file;
  if (!file) {
    res.status(400).json({ error: 'Vui lòng tải lên ảnh chân dung ứng viên (JPG, PNG hoặc WEBP).' });
    return;
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_IMAGE_EXTS.has(ext)) {
    res.status(400).json({ error: 'Chỉ chấp nhận ảnh chân dung định dạng JPG, PNG hoặc WEBP.' });
    return;
  }
  const detectedMime = validatePortraitImageMagic(file.buffer, ext);
  if (!detectedMime) {
    res.status(400).json({ error: 'Tệp ảnh chân dung không hợp lệ hoặc bị hỏng.' });
    return;
  }

  const d = parsed.data;
  const vietnameseNameUpper = d.vietnameseName.toLocaleUpperCase('vi-VN');
  const portalCfg = await getPortalConfig();

  let experiences: WorkExperienceItem[] = [];
  try {
    const rawExps = JSON.parse(d.experiencesJson);
    if (Array.isArray(rawExps)) {
      experiences = rawExps.slice(0, 20).map((it) => ({
        timeRange: String(it?.timeRange || '').trim().slice(0, 120),
        companyName: String(it?.companyName || '').trim().slice(0, 180),
        position: String(it?.position || '').trim().slice(0, 160),
        workLocation: String(it?.workLocation || '').trim().slice(0, 240),
        leaveReason: String(it?.leaveReason || '').trim().slice(0, 300),
      }));
    }
  } catch {
    experiences = [];
  }

  let matchedZoneId: string | null = null;
  if (d.zoneId) {
    const zRow = await queryGet<{ id: string }>('SELECT id FROM recruitment_zones WHERE id = ?', [d.zoneId]);
    if (zRow) matchedZoneId = zRow.id;
  }
  if (!matchedZoneId) {
    const zRow = await queryGet<{ id: string }>(
      'SELECT id FROM recruitment_zones WHERE UPPER(name) = UPPER(?)',
      [d.interviewPosition]
    );
    if (zRow) matchedZoneId = zRow.id;
  }

  const id = crypto.randomUUID();
  const trackingCode = generateTrackingCode();
  const now = new Date().toISOString();
  const safeFileName = path.basename(file.originalname || `portrait${ext}`).slice(0, 140);

  await execute(
    `INSERT INTO candidate_profiles (
      id, tracking_code, user_id, zone_id, interview_position, recruiter_username,
      vietnamese_name, english_name, date_of_birth, knows_chinese, experiences_json,
      recent_achievement, supervisor_experience, supervisor_kpi, avg_monthly_hires,
      peak_monthly_hires, strengths, has_tiktok_channel, has_telegram_channel,
      available_start_date, hr_consulted_qh88_kpi, understands_qh88_kpi,
      current_location, interview_date, candidate_source, phone, telegram_username,
      portrait_file_name, portrait_mime_type, portrait_data, status, admin_note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NEW', '', ?, ?)`,
    [
      id, trackingCode, req.user?.id || null, matchedZoneId, d.interviewPosition, portalCfg.recruiterUsername,
      vietnameseNameUpper, d.englishName, d.dateOfBirth, d.knowsChinese || 'Không', JSON.stringify(experiences),
      d.recentAchievement, d.supervisorExperience, d.supervisorKpi, d.avgMonthlyHires,
      d.peakMonthlyHires, d.strengths, d.hasTiktokChannel, d.hasTelegramChannel,
      d.availableStartDate, d.hrConsultedQh88Kpi, d.understandsQh88Kpi,
      d.currentLocation, d.interviewDate, d.candidateSource,
      d.phone || req.user?.telegramPhone || req.user?.phone || '',
      normalizeTelegramUsername(d.telegramUsername || req.user?.telegramUsername || ''),
      safeFileName, detectedMime, file.buffer, now, now,
    ]
  );

  res.status(201).json({
    id,
    trackingCode,
    vietnameseName: vietnameseNameUpper,
    interviewPosition: d.interviewPosition,
    recruiterUsername: portalCfg.recruiterUsername,
    status: 'NEW',
    createdAt: now,
  });
}));

app.get('/api/candidate-profiles/mine', requireAuth, asyncHandler(async (req, res) => {
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT ${PROFILE_SELECT_COLS}
     FROM candidate_profiles p
     LEFT JOIN recruitment_zones z ON z.id = p.zone_id
     WHERE p.user_id = ?
     ORDER BY p.created_at DESC`,
    [req.user!.id]
  );
  res.json({ profiles: rows.map(mapCandidateProfileRow) });
}));

const trackProfileSchema = z.object({
  trackingCode: z.string().trim().min(4).max(30),
  dateOfBirth: z.string().trim().min(4).max(40),
});

app.post('/api/candidate-profiles/track', asyncHandler(async (req, res) => {
  if (!trackRateLimit(`ptrack:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Bạn tra cứu quá nhanh. Vui lòng thử lại sau.' });
    return;
  }
  const parsed = trackProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ mã hồ sơ và ngày sinh.' });
    return;
  }
  const row = await queryGet<Record<string, unknown>>(
    `SELECT ${PROFILE_SELECT_COLS}
     FROM candidate_profiles p
     LEFT JOIN recruitment_zones z ON z.id = p.zone_id
     WHERE UPPER(p.tracking_code) = ?`,
    [parsed.data.trackingCode.toUpperCase()]
  );
  if (!row || String(row.date_of_birth || '').trim() !== parsed.data.dateOfBirth.trim()) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ hoặc ngày sinh không khớp.' });
    return;
  }
  res.json({
    profile: {
      trackingCode: String(row.tracking_code),
      vietnameseName: String(row.vietnamese_name),
      interviewPosition: String(row.interview_position),
      recruiterUsername: String(row.recruiter_username),
      interviewDate: String(row.interview_date),
      status: String(row.status),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    },
  });
}));

app.get('/api/candidate-profiles', requireRole('ADMIN', 'HR'), asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
  const position = typeof req.query.position === 'string' ? req.query.position.trim() : '';

  const where: string[] = [];
  const params: string[] = [];

  if (status && status !== 'ALL' && (PROFILE_STATUSES as readonly string[]).includes(status)) {
    where.push('p.status = ?');
    params.push(status);
  }
  if (position && position !== 'ALL') {
    where.push('UPPER(p.interview_position) = UPPER(?)');
    params.push(position);
  }
  if (q) {
    where.push('(LOWER(p.vietnamese_name) LIKE LOWER(?) OR LOWER(p.english_name) LIKE LOWER(?) OR LOWER(p.tracking_code) LIKE LOWER(?) OR LOWER(p.candidate_source) LIKE LOWER(?))');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT ${PROFILE_SELECT_COLS}
     FROM candidate_profiles p
     LEFT JOIN recruitment_zones z ON z.id = p.zone_id
     ${whereSql}
     ORDER BY p.created_at DESC`,
    params
  );

  // Enforce HR assigned-zone permission scoping server-side
  const filtered = rows.filter((r) => canStaffAccessProfile(req.user!, r));
  res.json({ profiles: filtered.map(mapCandidateProfileRow) });
}));

app.get('/api/candidate-profiles/:id', requireAuth, asyncHandler(async (req, res) => {
  const row = await queryGet<Record<string, unknown>>(
    `SELECT ${PROFILE_SELECT_COLS}
     FROM candidate_profiles p
     LEFT JOIN recruitment_zones z ON z.id = p.zone_id
     WHERE p.id = ?`,
    [req.params.id]
  );
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ ứng viên.' });
    return;
  }
  const isOwner = row.user_id === req.user!.id;
  if (!isOwner && !canStaffAccessProfile(req.user!, row)) {
    res.status(403).json({ error: 'Bạn không có quyền xem hồ sơ này.' });
    return;
  }
  res.json({ profile: mapCandidateProfileRow(row) });
}));

app.get('/api/candidate-profiles/:id/portrait', requireAuth, asyncHandler(async (req, res) => {
  const row = await queryGet<Record<string, unknown>>(
    `SELECT p.id, p.user_id, p.interview_position, p.portrait_file_name, p.portrait_mime_type, p.portrait_data, z.code AS zone_code
     FROM candidate_profiles p
     LEFT JOIN recruitment_zones z ON z.id = p.zone_id
     WHERE p.id = ?`,
    [req.params.id]
  );
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
    return;
  }
  const isOwner = row.user_id === req.user!.id;
  if (!isOwner && !canStaffAccessProfile(req.user!, row)) {
    res.status(403).json({ error: 'Bạn không có quyền xem ảnh chân dung này.' });
    return;
  }
  if (!row.portrait_data) {
    res.status(404).json({ error: 'Hồ sơ chưa có ảnh chân dung.' });
    return;
  }
  const buffer = Buffer.isBuffer(row.portrait_data)
    ? row.portrait_data
    : Buffer.from(row.portrait_data as Uint8Array);
  const mime = String(row.portrait_mime_type || 'image/jpeg');
  const safeName = String(row.portrait_file_name || 'portrait.jpg').replace(/["\r\n]/g, '_');
  res.setHeader('Content-Type', mime);
  if (req.query.download === '1') {
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeName)}"`);
  } else {
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(safeName)}"`);
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(buffer);
}));

app.get('/api/candidate-profiles/:id/download', requireRole('ADMIN', 'HR'), asyncHandler(async (req, res) => {
  const row = await queryGet<Record<string, unknown>>(
    `SELECT ${PROFILE_SELECT_COLS}, p.portrait_data
     FROM candidate_profiles p
     LEFT JOIN recruitment_zones z ON z.id = p.zone_id
     WHERE p.id = ?`,
    [req.params.id]
  );
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ ứng viên.' });
    return;
  }
  if (!canStaffAccessProfile(req.user!, row)) {
    res.status(403).json({ error: 'Bạn không có quyền tải hồ sơ này.' });
    return;
  }
  const profile = mapCandidateProfileRow(row);
  let portraitImgHtml = '';
  if (row.portrait_data) {
    const buffer = Buffer.isBuffer(row.portrait_data)
      ? row.portrait_data
      : Buffer.from(row.portrait_data as Uint8Array);
    const mime = String(row.portrait_mime_type || 'image/jpeg');
    portraitImgHtml = `<img src="data:${escapeHtml(mime)};base64,${buffer.toString('base64')}" alt="Ảnh chân dung" style="width:160px;height:200px;object-fit:cover;border-radius:12px;border:2px solid #0284c7;" />`;
  }
  const expRows = profile.experiences.map((ex, i) => `
    <tr>
      <td style="padding:8px;border:1px solid #cbd5e1;">${i + 1}</td>
      <td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(ex.timeRange)}</td>
      <td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(ex.companyName)}</td>
      <td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(ex.position)}</td>
      <td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(ex.workLocation)}</td>
      <td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(ex.leaveReason)}</td>
    </tr>
  `).join('');

  const html = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>Hồ sơ ${escapeHtml(profile.vietnameseName)} - HR CND</title></head>
<body style="font-family:Arial,sans-serif;max-width:900px;margin:24px auto;padding:24px;color:#0f172a;border:1px solid #cbd5e1;border-radius:12px;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1d4ed8;padding-bottom:16px;margin-bottom:20px;">
    <div>
      <h1 style="margin:0;color:#0f2b5c;">TÓM TẮT ỨNG VIÊN - HR CND</h1>
      <p style="margin:6px 0 0;color:#475569;font-size:13px;">Mã hồ sơ: <strong>${escapeHtml(profile.trackingCode)}</strong> · Nhà tuyển dụng: <strong>${escapeHtml(profile.recruiterUsername)}</strong> · Trạng thái: <strong>${escapeHtml(PROFILE_STATUS_LABELS[profile.status] || profile.status)}</strong></p>
      <p style="margin:4px 0 0;color:#64748b;font-size:12px;">Thời gian gửi: ${escapeHtml(new Date(profile.createdAt).toLocaleString('vi-VN'))}</p>
    </div>
    ${portraitImgHtml}
  </div>
  <table style="width:100%;border-collapse:collapse;font-size:14px;">
    <tr><td style="padding:8px;border:1px solid #cbd5e1;width:36%;font-weight:bold;">1. Tên tiếng Việt</td><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">${escapeHtml(profile.vietnameseName)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">2. Tên tiếng Anh</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.englishName)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">3. Ngày/Tháng/Năm sinh</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.dateOfBirth)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">4. Vị trí phỏng vấn</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.interviewPosition)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">5. Biết tiếng Trung không?</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.knowsChinese)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">Thành tích ở công ty gần nhất</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.recentAchievement)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">Kinh nghiệm chủ quản / tổ trưởng</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.supervisorExperience)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">KPI cá nhân khi làm TT - chủ quản</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.supervisorKpi)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">Chỉ số bình quân tháng tuyển được</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.avgMonthlyHires)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">Chỉ số tháng cao nhất tuyển được</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.peakMonthlyHires)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">Ưu điểm của ứng viên</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.strengths)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">Kênh TikTok tuyển dụng</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.hasTiktokChannel)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">Nhóm/Kênh Telegram tuyển dụng</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.hasTelegramChannel)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">Thời gian có thể nhận việc</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.availableStartDate)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">HR đã tư vấn KPI HR của QH88 chưa?</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.hrConsultedQh88Kpi)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">Đã nắm hết KPI HR của QH88 chưa?</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.understandsQh88Kpi)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">7. Hiện tại ở đâu?</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.currentLocation)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">8. Ngày phỏng vấn</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.interviewDate)}</td></tr>
    <tr><td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">9. Nguồn ứng viên</td><td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(profile.candidateSource)}</td></tr>
  </table>
  <h2 style="margin-top:24px;font-size:16px;color:#0f2b5c;">6. Kinh nghiệm làm việc</h2>
  <table style="width:100%;border-collapse:collapse;font-size:13px;">
    <thead><tr style="background:#eff6ff;"><th style="padding:8px;border:1px solid #cbd5e1;">#</th><th style="padding:8px;border:1px solid #cbd5e1;">Thời gian</th><th style="padding:8px;border:1px solid #cbd5e1;">Tên công ty</th><th style="padding:8px;border:1px solid #cbd5e1;">Vị trí</th><th style="padding:8px;border:1px solid #cbd5e1;">Nơi làm việc</th><th style="padding:8px;border:1px solid #cbd5e1;">Lý do nghỉ</th></tr></thead>
    <tbody>${expRows || '<tr><td colspan="6" style="padding:10px;border:1px solid #cbd5e1;text-align:center;">Không có</td></tr>'}</tbody>
  </table>
</body></html>`;

  const fileSlug = `HO_SO_${profile.trackingCode}.html`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileSlug)}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(html);
}));

const updateProfileStatusSchema = z.object({
  status: z.enum(PROFILE_STATUSES),
  adminNote: z.string().trim().max(1000).optional().default(''),
});

app.patch('/api/candidate-profiles/:id/status', requireRole('ADMIN', 'HR'), asyncHandler(async (req, res) => {
  const row = await queryGet<Record<string, unknown>>(
    `SELECT ${PROFILE_SELECT_COLS}
     FROM candidate_profiles p
     LEFT JOIN recruitment_zones z ON z.id = p.zone_id
     WHERE p.id = ?`,
    [req.params.id]
  );
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ ứng viên.' });
    return;
  }
  if (!canStaffAccessProfile(req.user!, row)) {
    res.status(403).json({ error: 'Bạn không có quyền cập nhật hồ sơ này.' });
    return;
  }
  const parsed = updateProfileStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Trạng thái hồ sơ không hợp lệ.' });
    return;
  }
  const now = new Date().toISOString();
  await execute(
    'UPDATE candidate_profiles SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?',
    [parsed.data.status, parsed.data.adminNote, now, req.params.id]
  );
  const updated = await queryGet<Record<string, unknown>>(
    `SELECT ${PROFILE_SELECT_COLS}
     FROM candidate_profiles p
     LEFT JOIN recruitment_zones z ON z.id = p.zone_id
     WHERE p.id = ?`,
    [req.params.id]
  );
  res.json({ profile: mapCandidateProfileRow(updated!) });
}));

app.delete('/api/candidate-profiles/:id', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const existing = await queryGet('SELECT id FROM candidate_profiles WHERE id = ?', [req.params.id]);
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ ứng viên.' });
    return;
  }
  await execute('DELETE FROM candidate_profiles WHERE id = ?', [req.params.id]);
  res.json({ ok: true, id: req.params.id });
}));

// JSON 404 for unknown /api routes so errors never return HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Không tìm thấy đường dẫn API yêu cầu.' });
});

// Centralized JSON error handler for /api routes
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith('/api')) {
    next(err);
    return;
  }
  if (err instanceof DbConfigError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error('API Error:', err);
  res.status(500).json({ error: 'Lỗi máy chủ nội bộ. Vui lòng thử lại sau.' });
});

export default app;
