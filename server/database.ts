import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';
import { hashPassword, normalizeUsername } from './auth.ts';

const { Pool } = pg;

export type DbMode = 'postgres' | 'sqlite' | 'missing';
export type SqlParam = string | number | boolean | Buffer | Uint8Array | null;

export interface QueryExecutor {
  queryAll<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  queryGet<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  execute(sql: string, params?: SqlParam[]): Promise<{ rowCount: number }>;
}

export class DbConfigError extends Error {
  status = 503;
  constructor(message: string) {
    super(message);
    this.name = 'DbConfigError';
  }
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const SQLITE_DB_PATH = path.resolve(DATA_DIR, 'hr_cnd.db');

function getPostgresConnectionString(): string {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return '';
}

export function getDbMode(): DbMode {
  if (getPostgresConnectionString()) {
    return 'postgres';
  }
  if (process.env.VERCEL) {
    return 'missing';
  }
  return 'sqlite';
}

export function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  if (code === '23505') return true;
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('UNIQUE') || msg.includes('duplicate key');
}

function toPgSql(sql: string): string {
  let idx = 0;
  let inSingle = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      inSingle = !inSingle;
      out += ch;
    } else if (ch === '?' && !inSingle) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizePgParams(params: SqlParam[]): unknown[] {
  return params.map((p) => {
    if (p instanceof Uint8Array && !Buffer.isBuffer(p)) {
      return Buffer.from(p);
    }
    return p;
  });
}

function normalizeSqliteParams(params: SqlParam[]): (string | number | Uint8Array | null)[] {
  return params.map((p) => {
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

interface SqliteStatementLike {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): { changes?: number | bigint };
}

interface SqliteDbLike {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatementLike;
}

interface DbGlobals {
  __hrcndPgPool?: pg.Pool;
  __hrcndSqliteDb?: SqliteDbLike;
  __hrcndInitPromise?: Promise<void>;
  __hrcndInitMode?: DbMode;
}

const g = globalThis as typeof globalThis & DbGlobals;

function getPgPool(): pg.Pool {
  if (!g.__hrcndPgPool) {
    const connectionString = getPostgresConnectionString();
    const disableSsl = /localhost|127\.0\.0\.1|sslmode=disable/i.test(connectionString);
    const ssl = disableSsl
      ? false
      : {
          rejectUnauthorized: process.env.PG_SSL_REJECT_UNAUTHORIZED !== 'false',
        };
    g.__hrcndPgPool = new Pool({
      connectionString,
      max: process.env.VERCEL ? 3 : 10,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 10000,
      ssl,
    });
  }
  return g.__hrcndPgPool;
}

async function getSqliteDb(): Promise<SqliteDbLike> {
  if (!g.__hrcndSqliteDb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    // Dynamic import so Vercel builds/functions using PostgreSQL never fail on missing node:sqlite
    const sqliteMod = await import('node:sqlite');
    const instance = new sqliteMod.DatabaseSync(SQLITE_DB_PATH) as unknown as SqliteDbLike;
    instance.exec('PRAGMA journal_mode = WAL;');
    instance.exec('PRAGMA foreign_keys = ON;');
    g.__hrcndSqliteDb = instance;
  }
  return g.__hrcndSqliteDb;
}

function createPgExecutor(client: pg.Pool | pg.PoolClient): QueryExecutor {
  return {
    async queryAll<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      const res = await client.query(toPgSql(sql), normalizePgParams(params));
      return res.rows as T[];
    },
    async queryGet<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
      const res = await client.query(toPgSql(sql), normalizePgParams(params));
      return res.rows[0] as T | undefined;
    },
    async execute(sql: string, params: SqlParam[] = []): Promise<{ rowCount: number }> {
      const res = await client.query(toPgSql(sql), normalizePgParams(params));
      return { rowCount: Number(res.rowCount || 0) };
    },
  };
}

function createSqliteExecutor(sqlite: SqliteDbLike): QueryExecutor {
  return {
    async queryAll<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      return sqlite.prepare(sql).all(...normalizeSqliteParams(params)) as T[];
    },
    async queryGet<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
      return sqlite.prepare(sql).get(...normalizeSqliteParams(params)) as T | undefined;
    },
    async execute(sql: string, params: SqlParam[] = []): Promise<{ rowCount: number }> {
      const res = sqlite.prepare(sql).run(...normalizeSqliteParams(params));
      return { rowCount: Number(res.changes || 0) };
    },
  };
}

export async function getExecutor(): Promise<QueryExecutor> {
  const mode = getDbMode();
  if (mode === 'missing') {
    throw new DbConfigError(
      'Chưa cấu hình DATABASE_URL trên Vercel. Vui lòng thêm biến môi trường DATABASE_URL (PostgreSQL: Neon, Supabase hoặc Vercel Postgres) và redeploy.'
    );
  }
  if (mode === 'postgres') {
    return createPgExecutor(getPgPool());
  }
  return createSqliteExecutor(await getSqliteDb());
}

export async function queryAll<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
  const exec = await getExecutor();
  return exec.queryAll<T>(sql, params);
}

export async function queryGet<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
  const exec = await getExecutor();
  return exec.queryGet<T>(sql, params);
}

export async function execute(sql: string, params: SqlParam[] = []): Promise<{ rowCount: number }> {
  const exec = await getExecutor();
  return exec.execute(sql, params);
}

export async function withTransaction<T>(fn: (tx: QueryExecutor) => Promise<T>, advisoryLockKey?: number): Promise<T> {
  const mode = getDbMode();
  if (mode === 'missing') {
    throw new DbConfigError(
      'Chưa cấu hình DATABASE_URL trên Vercel. Vui lòng thêm biến môi trường DATABASE_URL và redeploy.'
    );
  }
  if (mode === 'postgres') {
    const client = await getPgPool().connect();
    try {
      await client.query('BEGIN');
      if (typeof advisoryLockKey === 'number') {
        await client.query('SELECT pg_advisory_xact_lock($1)', [advisoryLockKey]);
      }
      const result = await fn(createPgExecutor(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch { /* ignore */ }
      throw err;
    } finally {
      client.release();
    }
  }

  const sqlite = await getSqliteDb();
  sqlite.exec('BEGIN IMMEDIATE;');
  try {
    const result = await fn(createSqliteExecutor(sqlite));
    sqlite.exec('COMMIT;');
    return result;
  } catch (err) {
    try { sqlite.exec('ROLLBACK;'); } catch { /* ignore */ }
    throw err;
  }
}

function getSchemaSql(mode: 'postgres' | 'sqlite'): string {
  const blobType = mode === 'postgres' ? 'BYTEA' : 'BLOB';
  return `
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      telegram_phone TEXT DEFAULT '',
      telegram_username TEXT DEFAULT '',
      privacy_accepted_at TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'CANDIDATE' CHECK (role IN ('ADMIN', 'HR', 'CANDIDATE')),
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOCKED')),
      assigned_zones TEXT DEFAULT 'ALL',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('HR', 'SALE', 'TELESALE', 'SEO', 'IT')),
      location TEXT NOT NULL,
      employment_type TEXT NOT NULL DEFAULT 'Toàn thời gian',
      experience TEXT NOT NULL DEFAULT '1 năm kinh nghiệm',
      salary_min INTEGER NOT NULL DEFAULT 0,
      salary_max INTEGER NOT NULL DEFAULT 0,
      salary_display TEXT NOT NULL,
      probation_salary TEXT DEFAULT '',
      official_salary TEXT DEFAULT '',
      commission_bonus TEXT DEFAULT '',
      work_shift TEXT DEFAULT '',
      days_off_per_month TEXT DEFAULT '',
      work_mode TEXT DEFAULT 'Offline',
      headcount INTEGER NOT NULL DEFAULT 1,
      deadline TEXT NOT NULL,
      description TEXT NOT NULL,
      requirements TEXT NOT NULL,
      benefits TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PAUSED', 'CLOSED')),
      is_featured INTEGER NOT NULL DEFAULT 0,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      tracking_code TEXT UNIQUE NOT NULL,
      job_id TEXT NOT NULL,
      user_id TEXT,
      full_name TEXT NOT NULL,
      date_of_birth TEXT DEFAULT '',
      phone TEXT NOT NULL,
      telegram_username TEXT DEFAULT '',
      email TEXT DEFAULT '',
      experience_summary TEXT DEFAULT '',
      expected_salary TEXT DEFAULT '',
      cover_letter TEXT DEFAULT '',
      cv_url TEXT DEFAULT '',
      cv_file_name TEXT DEFAULT '',
      cv_storage_name TEXT DEFAULT '',
      cv_mime_type TEXT DEFAULT '',
      cv_data ${blobType},
      status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED')),
      admin_note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS interviews (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL,
      round_name TEXT NOT NULL DEFAULT 'Vòng 1 - HR Phỏng vấn',
      scheduled_at TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 45,
      mode TEXT NOT NULL DEFAULT 'Trực tiếp' CHECK (mode IN ('Trực tiếp', 'Trực tuyến')),
      location_or_link TEXT NOT NULL,
      interviewer_name TEXT NOT NULL,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
      result TEXT NOT NULL DEFAULT 'PENDING' CHECK (result IN ('PENDING', 'PASSED', 'FAILED')),
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS application_logs (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT NOT NULL,
      note TEXT NOT NULL,
      changed_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recruitment_zones (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      short_subtitle TEXT DEFAULT '',
      avatar_key TEXT DEFAULT 'hr',
      sort_order INTEGER NOT NULL DEFAULT 1,
      is_primary_grid INTEGER NOT NULL DEFAULT 0,
      age_requirement TEXT DEFAULT '',
      base_salary_usdt REAL NOT NULL DEFAULT 0,
      base_salary_note TEXT DEFAULT '',
      bonus_usdt REAL NOT NULL DEFAULT 0,
      bonus_text TEXT DEFAULT '',
      allowance_usdt REAL NOT NULL DEFAULT 0,
      allowance_text TEXT DEFAULT '',
      days_off TEXT DEFAULT '',
      off_schedule TEXT DEFAULT '',
      requirements TEXT DEFAULT '',
      description TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS candidate_profiles (
      id TEXT PRIMARY KEY,
      tracking_code TEXT UNIQUE NOT NULL,
      user_id TEXT,
      zone_id TEXT,
      interview_position TEXT NOT NULL,
      recruiter_username TEXT NOT NULL,
      vietnamese_name TEXT NOT NULL,
      english_name TEXT DEFAULT '',
      date_of_birth TEXT NOT NULL,
      knows_chinese TEXT NOT NULL DEFAULT 'Không',
      experiences_json TEXT NOT NULL DEFAULT '[]',
      recent_achievement TEXT DEFAULT '',
      supervisor_experience TEXT DEFAULT '',
      supervisor_kpi TEXT DEFAULT '',
      avg_monthly_hires TEXT DEFAULT '',
      peak_monthly_hires TEXT DEFAULT '',
      strengths TEXT DEFAULT '',
      has_tiktok_channel TEXT DEFAULT '',
      has_telegram_channel TEXT DEFAULT '',
      available_start_date TEXT DEFAULT '',
      hr_consulted_qh88_kpi TEXT DEFAULT '',
      understands_qh88_kpi TEXT DEFAULT '',
      current_location TEXT NOT NULL,
      interview_date TEXT NOT NULL,
      candidate_source TEXT NOT NULL,
      phone TEXT DEFAULT '',
      telegram_username TEXT DEFAULT '',
      portrait_file_name TEXT DEFAULT '',
      portrait_mime_type TEXT DEFAULT '',
      portrait_data ${blobType},
      status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'REVIEWING', 'INTERVIEW', 'PASSED', 'HIRED', 'REJECTED')),
      admin_note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (zone_id) REFERENCES recruitment_zones(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_jobs_category ON jobs(category);
    CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
    CREATE INDEX IF NOT EXISTS idx_applications_job ON applications(job_id);
    CREATE INDEX IF NOT EXISTS idx_applications_user ON applications(user_id);
    CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
    CREATE INDEX IF NOT EXISTS idx_interviews_app ON interviews(application_id);
    CREATE INDEX IF NOT EXISTS idx_interviews_date ON interviews(scheduled_at);
    CREATE INDEX IF NOT EXISTS idx_zones_sort ON recruitment_zones(sort_order);
    CREATE INDEX IF NOT EXISTS idx_cand_profiles_user ON candidate_profiles(user_id);
    CREATE INDEX IF NOT EXISTS idx_cand_profiles_pos ON candidate_profiles(interview_position);
    CREATE INDEX IF NOT EXISTS idx_cand_profiles_status ON candidate_profiles(status);
  `;
}

function ensureSqliteColumn(sqlite: SqliteDbLike, table: string, column: string, definition: string): void {
  const cols = sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function runMigrations(mode: 'postgres' | 'sqlite'): Promise<void> {
  if (mode === 'postgres') {
    const pool = getPgPool();
    await pool.query(getSchemaSql('postgres'));
    const alters = [
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_phone TEXT DEFAULT ''`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_username TEXT DEFAULT ''`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_accepted_at TEXT DEFAULT ''`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS assigned_zones TEXT DEFAULT 'ALL'`,
      `ALTER TABLE jobs ADD COLUMN IF NOT EXISTS probation_salary TEXT DEFAULT ''`,
      `ALTER TABLE jobs ADD COLUMN IF NOT EXISTS official_salary TEXT DEFAULT ''`,
      `ALTER TABLE jobs ADD COLUMN IF NOT EXISTS commission_bonus TEXT DEFAULT ''`,
      `ALTER TABLE jobs ADD COLUMN IF NOT EXISTS work_shift TEXT DEFAULT ''`,
      `ALTER TABLE jobs ADD COLUMN IF NOT EXISTS days_off_per_month TEXT DEFAULT ''`,
      `ALTER TABLE jobs ADD COLUMN IF NOT EXISTS work_mode TEXT DEFAULT 'Offline'`,
      `ALTER TABLE applications ADD COLUMN IF NOT EXISTS date_of_birth TEXT DEFAULT ''`,
      `ALTER TABLE applications ADD COLUMN IF NOT EXISTS telegram_username TEXT DEFAULT ''`,
      `ALTER TABLE applications ADD COLUMN IF NOT EXISTS cv_data BYTEA`,
    ];
    for (const stmt of alters) {
      await pool.query(stmt);
    }
    return;
  }

  const sqlite = await getSqliteDb();
  sqlite.exec(getSchemaSql('sqlite'));
  ensureSqliteColumn(sqlite, 'users', 'telegram_phone', "TEXT DEFAULT ''");
  ensureSqliteColumn(sqlite, 'users', 'telegram_username', "TEXT DEFAULT ''");
  ensureSqliteColumn(sqlite, 'users', 'privacy_accepted_at', "TEXT DEFAULT ''");
  ensureSqliteColumn(sqlite, 'users', 'assigned_zones', "TEXT DEFAULT 'ALL'");
  ensureSqliteColumn(sqlite, 'jobs', 'probation_salary', "TEXT DEFAULT ''");
  ensureSqliteColumn(sqlite, 'jobs', 'official_salary', "TEXT DEFAULT ''");
  ensureSqliteColumn(sqlite, 'jobs', 'commission_bonus', "TEXT DEFAULT ''");
  ensureSqliteColumn(sqlite, 'jobs', 'work_shift', "TEXT DEFAULT ''");
  ensureSqliteColumn(sqlite, 'jobs', 'days_off_per_month', "TEXT DEFAULT ''");
  ensureSqliteColumn(sqlite, 'jobs', 'work_mode', "TEXT DEFAULT 'Offline'");
  ensureSqliteColumn(sqlite, 'applications', 'date_of_birth', "TEXT DEFAULT ''");
  ensureSqliteColumn(sqlite, 'applications', 'telegram_username', "TEXT DEFAULT ''");
  ensureSqliteColumn(sqlite, 'applications', 'cv_data', 'BLOB');
}

async function backfillJobDetailFields(): Promise<void> {
  const detailsById: Record<string, {
    probation: string;
    official: string;
    bonus: string;
    shift: string;
    daysOff: string;
    mode: string;
  }> = {
    'job-hr-01': {
      probation: '12 – 18 triệu/tháng (85% – 100% lương)',
      official: '14 – 22 triệu/tháng',
      bonus: 'Thưởng KPI tuyển dụng 500k – 2 triệu/ứng viên đạt thử việc + lương tháng 13',
      shift: '08:30 – 17:30 (nghỉ trưa 12:00 – 13:00)',
      daysOff: '6 ngày/tháng (Chủ nhật + 2 Thứ 7 cách tuần)',
      mode: 'Offline',
    },
    'job-hr-02': {
      probation: '10.5 – 15 triệu/tháng',
      official: '12 – 18 triệu/tháng',
      bonus: 'Thưởng hiệu suất quý + thưởng lễ tết + lương tháng 13',
      shift: '08:30 – 17:30 (nghỉ trưa 12:00 – 13:00)',
      daysOff: '6 ngày/tháng (Chủ nhật + 2 Thứ 7)',
      mode: 'Offline',
    },
    'job-sale-01': {
      probation: '10 – 13 triệu/tháng + hoa hồng',
      official: '12 – 15 triệu lương cứng + hoa hồng',
      bonus: 'Hoa hồng 8% – 15% doanh số, thưởng nóng tuần, thu nhập 15 – 45 triệu+',
      shift: '08:30 – 17:30 (nghỉ trưa 12:00 – 13:30)',
      daysOff: '6 ngày/tháng (linh hoạt theo lịch hẹn khách)',
      mode: 'Hybrid (Online & Offline)',
    },
    'job-sale-02': {
      probation: '20 – 25 triệu/tháng + thưởng đội nhóm',
      official: '22 – 28 triệu lương cứng + hoa hồng nhóm',
      bonus: 'Thưởng 2% – 5% tổng doanh thu team + thưởng quý vượt KPI (tổng 25 – 60 triệu)',
      shift: '08:30 – 17:30 (nghỉ trưa 12:00 – 13:00)',
      daysOff: '6 ngày/tháng',
      mode: 'Offline',
    },
    'job-tele-01': {
      probation: '7 – 8.5 triệu/tháng + hoa hồng',
      official: '8 – 10 triệu lương cứng + hoa hồng',
      bonus: 'Hoa hồng không giới hạn theo đơn hàng, thưởng nóng theo ngày/tuần (tổng 10 – 28 triệu)',
      shift: 'Ca sáng 08:30 – 12:00 · Ca chiều 13:30 – 17:30',
      daysOff: '6 ngày/tháng (nghỉ Chủ nhật + Thứ 7 cách tuần)',
      mode: 'Offline',
    },
    'job-tele-02': {
      probation: '8 – 9 triệu/tháng + thưởng gia hạn',
      official: '9 – 11 triệu lương cứng + hoa hồng',
      bonus: 'Thưởng giữ chân khách hàng 5% – 10% + thưởng chuyên cần 500k/tháng',
      shift: '08:30 – 17:30 (nghỉ trưa 12:00 – 13:30)',
      daysOff: '6 ngày/tháng',
      mode: 'Offline',
    },
    'job-seo-01': {
      probation: '13 – 22 triệu/tháng',
      official: '15 – 26 triệu/tháng',
      bonus: 'Thưởng KPI Organic Traffic & Top từ khóa từ 2 – 8 triệu/tháng',
      shift: '08:30 – 17:30 (nghỉ trưa 12:00 – 13:30)',
      daysOff: '8 ngày/tháng (Thứ 7 & Chủ nhật)',
      mode: 'Hybrid (Online & Offline)',
    },
    'job-seo-02': {
      probation: '9.5 – 14.5 triệu/tháng',
      official: '11 – 17 triệu/tháng',
      bonus: 'Thưởng bài viết lên Top 1–3 + thưởng hoàn thành kế hoạch tháng',
      shift: '08:30 – 17:30 (nghỉ trưa 12:00 – 13:30)',
      daysOff: '8 ngày/tháng (Thứ 7 & Chủ nhật)',
      mode: 'Hybrid (Online & Offline)',
    },
    'job-it-01': {
      probation: '21 – 36 triệu/tháng',
      official: '24 – 42 triệu/tháng (Gross)',
      bonus: 'Thưởng dự án theo quý + lương tháng 13 + xét tăng lương 2 lần/năm',
      shift: '09:00 – 18:00 (nghỉ trưa 12:00 – 13:30)',
      daysOff: '8 ngày/tháng (Thứ 7 & Chủ nhật)',
      mode: 'Hybrid (Online & Offline)',
    },
    'job-it-02': {
      probation: '11 – 17 triệu/tháng',
      official: '13 – 20 triệu/tháng',
      bonus: 'Phụ cấp trực kỹ thuật + thưởng cuối năm + lương tháng 13',
      shift: '08:30 – 17:30 (nghỉ trưa 12:00 – 13:00)',
      daysOff: '6 ngày/tháng',
      mode: 'Offline',
    },
  };

  for (const [id, d] of Object.entries(detailsById)) {
    await execute(
      `UPDATE jobs SET
        probation_salary = ?, official_salary = ?, commission_bonus = ?,
        work_shift = ?, days_off_per_month = ?, work_mode = ?
      WHERE id = ? AND (probation_salary IS NULL OR probation_salary = '')`,
      [d.probation, d.official, d.bonus, d.shift, d.daysOff, d.mode, id]
    );
  }
}

async function syncEnvAdminAccount(): Promise<void> {
  const envUser = process.env.ADMIN_USERNAME?.trim();
  const envPass = process.env.ADMIN_PASSWORD;
  if (!envUser || !envPass || envPass.length < 8) {
    return;
  }
  const normalized = normalizeUsername(envUser);
  const now = new Date().toISOString();
  const existing = await queryGet<{ id: string }>('SELECT id FROM users WHERE username = ?', [normalized]);
  const passwordHash = hashPassword(envPass);

  if (existing) {
    await execute(
      `UPDATE users
       SET password_hash = ?, role = 'ADMIN', status = 'ACTIVE', updated_at = ?
       WHERE id = ?`,
      [passwordHash, now, existing.id]
    );
  } else {
    await execute(
      `INSERT INTO users (id, username, password_hash, full_name, phone, email, role, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, '', '', 'ADMIN', 'ACTIVE', ?, ?)`,
      [crypto.randomUUID(), normalized, passwordHash, 'Quản trị viên HR - CND', now, now]
    );
  }
}

async function seedInitialDataIfEmpty(): Promise<void> {
  const now = new Date().toISOString();

  const existingSettings = await queryGet<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM site_settings');
  if (Number(existingSettings?.cnt || 0) === 0) {
    const defaultSettings = {
      companyName: 'HR - CND',
      heroHeadline: 'Xây dựng sự nghiệp bền vững cùng đội ngũ CND',
      heroSubtitle: 'Chúng tôi tuyển dụng nhân tài thực chiến ở 5 khối trọng điểm: HR, SALE, TELESALE, SEO và IT với lộ trình thăng tiến minh bạch và chế độ đãi ngộ cạnh tranh.',
      hotline: '028 7300 8866',
      contactEmail: 'tuyendung@hr-cnd.vn',
      address: 'Tầng 12, Tòa nhà CND Tower, 128 Nguyễn Thị Minh Khai, Quận 3, TP.HCM',
      workingHours: 'Thứ 2 – Thứ 6 (08:30 – 17:30)',
      defaultAccent: 'blue',
      kpiTargets: {
        monthlyCvTarget: 120,
        monthlyInterviewTarget: 45,
        monthlyHiredTarget: 12,
        targetConversionRate: 10,
      },
      benefits: [
        { title: 'Thu nhập & Thưởng hiệu suất', description: 'Lương cứng cạnh tranh, xét tăng lương 2 lần/năm, thưởng nóng theo KPI và lương tháng 13 cam kết.' },
        { title: 'Bảo hiểm & Sức khỏe', description: 'Đóng đầy đủ BHXH/BHYT theo luật, gói bảo hiểm sức khỏe nâng cao và khám tổng quát định kỳ hằng năm.' },
        { title: 'Đào tạo & Lộ trình rõ ràng', description: 'Chương trình kèm cặp 1-1 trong 60 ngày đầu, ngân sách khóa học chuyên môn và cơ hội lên quản lý sau 12 tháng.' },
        { title: 'Môi trường hiện đại', description: 'Trang thiết bị làm việc tiêu chuẩn cao, khu vực nghỉ trưa, cà phê miễn phí và hoạt động team building quý.' },
      ],
    };

    await execute(
      'INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING',
      ['general', JSON.stringify(defaultSettings), now]
    );
  }

  const seedFlag = await queryGet<{ key: string }>("SELECT key FROM site_settings WHERE key = 'initial_seed_done'");
  if (seedFlag) {
    return;
  }

  const jobCountRow = await queryGet<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM jobs');
  if (Number(jobCountRow?.cnt || 0) > 0) {
    await execute(
      "INSERT INTO site_settings (key, value, updated_at) VALUES ('initial_seed_done', '1', ?) ON CONFLICT(key) DO NOTHING",
      [now]
    );
    return;
  }

  const daysFromNow = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  const daysAgoIso = (days: number, hour = 9) => {
    const d = new Date(Date.now() - days * 86400000);
    d.setHours(hour, 15, 0, 0);
    return d.toISOString();
  };
  const futureIso = (days: number, hour = 10, min = 0) => {
    const d = new Date(Date.now() + days * 86400000);
    d.setHours(hour, min, 0, 0);
    return d.toISOString();
  };

  const seedJobs = [
    {
      id: 'job-hr-01', code: 'CND-HR-01',
      title: 'Chuyên viên Tuyển dụng & Nhân sự (HR Recruiter)', category: 'HR',
      location: 'TP.HCM (Quận 3)', employment_type: 'Toàn thời gian', experience: '1 – 3 năm',
      salary_min: 14000000, salary_max: 22000000, salary_display: '14 – 22 triệu/tháng + Thưởng KPI',
      headcount: 2, deadline: daysFromNow(30), is_featured: 1,
      description: 'Triển khai toàn bộ quy trình tuyển dụng cho các khối Kinh doanh, Marketing và Công nghệ. Xây dựng nguồn ứng viên chủ động, phỏng vấn sàng lọc và đồng hành cùng ứng viên trong giai đoạn hội nhập.',
      requirements: 'Tốt nghiệp Đại học chuyên ngành Quản trị Nhân lực, Kinh tế hoặc liên quan.\nTối thiểu 1 năm kinh nghiệm tuyển dụng nội bộ hoặc agency.\nKỹ năng giao tiếp, đánh giá ứng viên và quản lý dữ liệu tuyển dụng tốt.',
      benefits: 'Lương cứng 14 – 22 triệu + thưởng tuyển dụng theo vị trí đạt thử việc.\nPhụ cấp gửi xe, cơm trưa và điện thoại.\nLộ trình thăng tiến lên Trưởng nhóm Tuyển dụng trong 12–18 tháng.',
    },
    {
      id: 'job-hr-02', code: 'CND-HR-02',
      title: 'Chuyên viên Hành chính Nhân sự (C&B)', category: 'HR',
      location: 'TP.HCM (Quận 3)', employment_type: 'Toàn thời gian', experience: '1 – 2 năm',
      salary_min: 12000000, salary_max: 18000000, salary_display: '12 – 18 triệu/tháng',
      headcount: 1, deadline: daysFromNow(25), is_featured: 0,
      description: 'Quản lý chấm công, tính lương, chế độ BHXH, hợp đồng lao động và hồ sơ nhân sự. Phối hợp tổ chức các chương trình gắn kết nội bộ hằng quý.',
      requirements: 'Nắm vững Bộ luật Lao động và quy định BHXH hiện hành.\nThành thạo Excel và phần mềm quản lý nhân sự.\nCẩn thận, bảo mật thông tin và tinh thần trách nhiệm cao.',
      benefits: 'Thưởng tháng 13, thưởng lễ tết và đánh giá năng lực 2 lần/năm.\nBảo hiểm sức khỏe nâng cao sau thử việc.',
    },
    {
      id: 'job-sale-01', code: 'CND-SL-01',
      title: 'Chuyên viên Kinh doanh B2B (Executive Sales)', category: 'SALE',
      location: 'TP.HCM & Hà Nội', employment_type: 'Toàn thời gian', experience: 'Không yêu cầu / 1+ năm',
      salary_min: 15000000, salary_max: 45000000, salary_display: '15 – 45 triệu/tháng (Không giới hạn hoa hồng)',
      headcount: 5, deadline: daysFromNow(35), is_featured: 1,
      description: 'Tư vấn giải pháp dịch vụ và chuyển đổi số cho khách hàng doanh nghiệp. Chăm sóc tệp khách hàng nóng từ Marketing chuyển giao và mở rộng hợp đồng dài hạn.',
      requirements: 'Yêu thích kinh doanh, chủ động và kiên trì với mục tiêu doanh số.\nKỹ năng đàm phán, thuyết trình và xử lý từ chối linh hoạt.\nƯu tiên ứng viên từng làm B2B, SaaS, dịch vụ doanh nghiệp hoặc nhân sự.',
      benefits: 'Lương cứng 10 – 15 triệu + hoa hồng 8–15% doanh thu.\nCung cấp data khách hàng chất lượng mỗi ngày.\nDu lịch nghỉ dưỡng hằng năm và thưởng quý cho Top Sales.',
    },
    {
      id: 'job-sale-02', code: 'CND-SL-02',
      title: 'Trưởng nhóm Kinh doanh (Sales Team Lead)', category: 'SALE',
      location: 'TP.HCM (Quận 3)', employment_type: 'Toàn thời gian', experience: '2 – 4 năm',
      salary_min: 25000000, salary_max: 60000000, salary_display: '25 – 60 triệu/tháng + Thưởng nhóm',
      headcount: 1, deadline: daysFromNow(20), is_featured: 0,
      description: 'Xây dựng, đào tạo và dẫn dắt đội ngũ 6–10 chuyên viên kinh doanh. Lập kế hoạch doanh số tháng/quý và trực tiếp đồng hành chốt các khách hàng trọng điểm.',
      requirements: 'Tối thiểu 1 năm ở vị trí Trưởng nhóm kinh doanh.\nCó khả năng huấn luyện đội ngũ và quản lý pipeline trên CRM.\nTư duy số liệu và giải quyết vấn đề nhanh.',
      benefits: 'Thu nhập gồm lương quản lý + hoa hồng đội nhóm + thưởng vượt chỉ tiêu.\nGói bảo hiểm cao cấp cho cá nhân và cơ hội thăng tiến lên Giám đốc Kinh doanh.',
    },
    {
      id: 'job-tele-01', code: 'CND-TL-01',
      title: 'Chuyên viên Telesale Tư vấn Khách hàng', category: 'TELESALE',
      location: 'TP.HCM (Quận 3)', employment_type: 'Toàn thời gian', experience: 'Không yêu cầu kinh nghiệm',
      salary_min: 10000000, salary_max: 28000000, salary_display: '10 – 28 triệu/tháng',
      headcount: 8, deadline: daysFromNow(40), is_featured: 1,
      description: 'Gọi điện tư vấn, chăm sóc khách hàng dựa trên danh sách data nóng có sẵn từ hệ thống. Đặt lịch hẹn tư vấn chuyên sâu và theo dõi hợp đồng đến khi hoàn tất.',
      requirements: 'Giọng nói rõ ràng, truyền cảm, không ngọng.\nĐược đào tạo bài bản từ con số 0 nếu chưa có kinh nghiệm.\nSử dụng tốt máy tính cơ bản và công cụ CRM.',
      benefits: 'Lương cứng 8 – 10 triệu đảm bảo + thưởng doanh số và thưởng nóng theo tuần.\nTrang bị tai nghe chống ồn, máy tính riêng và data sẵn 100%.\nLàm việc giờ hành chính, nghỉ Thứ 7 cách tuần và Chủ nhật.',
    },
    {
      id: 'job-tele-02', code: 'CND-TL-02',
      title: 'Telesale Chăm sóc & Gia hạn Khách hàng', category: 'TELESALE',
      location: 'Làm việc tại văn phòng Hà Nội', employment_type: 'Toàn thời gian', experience: '6 tháng kinh nghiệm',
      salary_min: 11000000, salary_max: 24000000, salary_display: '11 – 24 triệu/tháng',
      headcount: 4, deadline: daysFromNow(28), is_featured: 0,
      description: 'Tiếp nhận và chăm sóc khách hàng cũ, tư vấn nâng cấp gói dịch vụ và gia hạn hợp đồng định kỳ với tỷ lệ hài lòng cao.',
      requirements: 'Kỹ năng lắng nghe tốt, giữ thái độ tích cực khi trao đổi với khách hàng.\nƯu tiên ứng viên có kinh nghiệm CSKH hoặc Telesale.',
      benefits: 'Môi trường trẻ trung, thưởng quý và chế độ nghỉ phép năm đầy đủ.\nCơ hội chuyển đổi lên Quản lý chất lượng cuộc gọi (QA).',
    },
    {
      id: 'job-seo-01', code: 'CND-SE-01',
      title: 'Chuyên viên SEO Tổng thể (Technical & Content)', category: 'SEO',
      location: 'TP.HCM (Hybrid 1 ngày/tuần)', employment_type: 'Toàn thời gian', experience: '1 – 3 năm',
      salary_min: 15000000, salary_max: 26000000, salary_display: '15 – 26 triệu/tháng + Thưởng Traffic',
      headcount: 2, deadline: daysFromNow(32), is_featured: 1,
      description: 'Lập kế hoạch và tối ưu SEO tổng thể cho hệ thống website tuyển dụng và dịch vụ của CND. Phối hợp chặt chẽ cùng đội ngũ Content và IT để cải thiện tốc độ, cấu trúc và tỷ lệ chuyển đổi.',
      requirements: 'Thành thạo Ahrefs, Google Search Console, Screaming Frog và GA4.\nCó dự án thực tế đưa từ khóa lên Top và tăng trưởng organic traffic.\nTư duy phân tích dữ liệu và nắm vững On-page, Off-page, Technical SEO.',
      benefits: 'Ngân sách công cụ bản quyền đầy đủ và thưởng theo KPI tăng trưởng.\nLinh hoạt làm việc từ xa 1 ngày/tuần sau thử việc.',
    },
    {
      id: 'job-seo-02', code: 'CND-SE-02',
      title: 'Content SEO Specialist', category: 'SEO',
      location: 'TP.HCM (Quận 3)', employment_type: 'Toàn thời gian', experience: '1 năm kinh nghiệm',
      salary_min: 11000000, salary_max: 17000000, salary_display: '11 – 17 triệu/tháng',
      headcount: 2, deadline: daysFromNow(22), is_featured: 0,
      description: 'Nghiên cứu từ khóa, xây dựng outline chuẩn SEO và biên tập nội dung chuyên sâu về lĩnh vực nhân sự, nghề nghiệp và kỹ năng phỏng vấn.',
      requirements: 'Khả năng viết mạch lạc, chuẩn ngữ pháp tiếng Việt và biết nghiên cứu intent người dùng.\nBiết sử dụng WordPress/CMS cơ bản.',
      benefits: 'Được đào tạo chuyên sâu về SEO chiến lược và phân tích chuyển đổi.\nHỗ trợ chi phí các khóa học nội dung hằng năm.',
    },
    {
      id: 'job-it-01', code: 'CND-IT-01',
      title: 'Full-Stack Developer (React / Node.js)', category: 'IT',
      location: 'TP.HCM (Hybrid 2 ngày/tuần)', employment_type: 'Toàn thời gian', experience: '2+ năm',
      salary_min: 24000000, salary_max: 42000000, salary_display: '24 – 42 triệu/tháng (Gross)',
      headcount: 2, deadline: daysFromNow(30), is_featured: 1,
      description: 'Phát triển và tối ưu hệ thống cổng tuyển dụng, quản lý ứng viên (ATS), dashboard báo cáo KPI và API tích hợp nội bộ cho HR - CND.',
      requirements: 'Thành thạo TypeScript, React, Tailwind CSS và Node.js/Express.\nKinh nghiệm làm việc với cơ sở dữ liệu quan hệ (PostgreSQL/SQLite) và bảo mật REST API.\nHiểu rõ quy trình Git, kiểm thử và triển khai ứng dụng web hiện đại.',
      benefits: 'Trang bị laptop hiệu năng cao và màn hình rời 27 inch.\nThưởng dự án, lương tháng 13, 15 ngày phép/năm và làm việc Hybrid 2 ngày/tuần.',
    },
    {
      id: 'job-it-02', code: 'CND-IT-02',
      title: 'IT Helpdesk & Quản trị Hệ thống', category: 'IT',
      location: 'TP.HCM (Quận 3)', employment_type: 'Toàn thời gian', experience: '1 – 2 năm',
      salary_min: 13000000, salary_max: 20000000, salary_display: '13 – 20 triệu/tháng',
      headcount: 1, deadline: daysFromNow(27), is_featured: 0,
      description: 'Hỗ trợ kỹ thuật thiết bị văn phòng, quản lý mạng nội bộ, tổng đài Telesale và đảm bảo vận hành ổn định, an toàn dữ liệu cho toàn công ty.',
      requirements: 'Kiến thức tốt về Windows/macOS, LAN/Wi-Fi, tổng đài VoIP và bảo mật cơ bản.\nNhiệt tình, phản hồi nhanh và tư duy xử lý sự cố logic.',
      benefits: 'Phụ cấp trực kỹ thuật, thưởng cuối năm và cơ hội phát triển lên System Admin.',
    },
  ];

  for (const j of seedJobs) {
    await execute(
      `INSERT INTO jobs (
        id, code, title, category, location, employment_type, experience,
        salary_min, salary_max, salary_display, headcount, deadline,
        description, requirements, benefits, status, is_featured, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, NULL, ?, ?)
      ON CONFLICT(id) DO NOTHING`,
      [
        j.id, j.code, j.title, j.category, j.location, j.employment_type, j.experience,
        j.salary_min, j.salary_max, j.salary_display, j.headcount, j.deadline,
        j.description, j.requirements, j.benefits, j.is_featured, daysAgoIso(18), now,
      ]
    );
  }

  const appCountRow = await queryGet<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM applications');
  if (Number(appCountRow?.cnt || 0) === 0) {
    const seedApps = [
      { id: 'app-seed-01', tracking_code: 'CND-2026-101A', job_id: 'job-it-01', full_name: 'Nguyễn Minh Quân', phone: '0908112233', email: 'minhquan.dev@example.com', experience_summary: '3 năm kinh nghiệm React, TypeScript, Node.js, PostgreSQL.', expected_salary: '32 triệu', status: 'HIRED', created_at: daysAgoIso(45, 10) },
      { id: 'app-seed-02', tracking_code: 'CND-2026-102B', job_id: 'job-sale-01', full_name: 'Trần Thị Thu Hà', phone: '0912334455', email: 'thuha.sales@example.com', experience_summary: '2 năm B2B SaaS, đạt 130% KPI doanh số năm 2025.', expected_salary: '22 triệu + hoa hồng', status: 'HIRED', created_at: daysAgoIso(38, 14) },
      { id: 'app-seed-03', tracking_code: 'CND-2026-103C', job_id: 'job-seo-01', full_name: 'Lê Hoàng Nam', phone: '0987665544', email: 'hoangnam.seo@example.com', experience_summary: '2.5 năm triển khai SEO tổng thể ngành giáo dục & tuyển dụng.', expected_salary: '20 triệu', status: 'OFFER', created_at: daysAgoIso(19, 9) },
      { id: 'app-seed-04', tracking_code: 'CND-2026-104D', job_id: 'job-hr-01', full_name: 'Phạm Ngọc Ánh', phone: '0933221188', email: 'ngocanh.hr@example.com', experience_summary: '2 năm tuyển dụng IT & khối Kinh doanh tại công ty 200+ nhân sự.', expected_salary: '18 triệu', status: 'INTERVIEW', created_at: daysAgoIso(11, 11) },
      { id: 'app-seed-05', tracking_code: 'CND-2026-105E', job_id: 'job-tele-01', full_name: 'Võ Đức Thịnh', phone: '0977889900', email: 'ducthinh@example.com', experience_summary: '1 năm Telesale tài chính, giọng nói rõ ràng, tự tin.', expected_salary: '15 triệu', status: 'INTERVIEW', created_at: daysAgoIso(8, 15) },
      { id: 'app-seed-06', tracking_code: 'CND-2026-106F', job_id: 'job-it-01', full_name: 'Đặng Gia Bảo', phone: '0904556677', email: 'giabao.it@example.com', experience_summary: '2 năm Frontend React, Tailwind và Express REST API.', expected_salary: '28 triệu', status: 'SCREENING', created_at: daysAgoIso(4, 10) },
      { id: 'app-seed-07', tracking_code: 'CND-2026-107G', job_id: 'job-tele-01', full_name: 'Huỳnh Mai Phương', phone: '0918998877', email: 'maiphuong@example.com', experience_summary: 'Mới tốt nghiệp ngành Marketing, kỹ năng giao tiếp tốt.', expected_salary: '12 triệu', status: 'NEW', created_at: daysAgoIso(2, 13) },
      { id: 'app-seed-08', tracking_code: 'CND-2026-108H', job_id: 'job-sale-02', full_name: 'Bùi Quốc Khánh', phone: '0909332211', email: 'quockhanh@example.com', experience_summary: '4 năm kinh doanh B2B, từng quản lý nhóm 8 nhân viên.', expected_salary: '35 triệu', status: 'INTERVIEW', created_at: daysAgoIso(6, 16) },
      { id: 'app-seed-09', tracking_code: 'CND-2026-109I', job_id: 'job-seo-02', full_name: 'Ngô Thanh Thảo', phone: '0944112299', email: 'thanhthao.content@example.com', experience_summary: '1.5 năm viết Content SEO mảng tuyển dụng & nhân sự.', expected_salary: '14 triệu', status: 'HIRED', created_at: daysAgoIso(52, 9) },
      { id: 'app-seed-10', tracking_code: 'CND-2026-110J', job_id: 'job-hr-02', full_name: 'Đỗ Hải Yến', phone: '0966554433', email: 'haiyen.cb@example.com', experience_summary: '2 năm chuyên viên C&B chấm công, tính lương, BHXH.', expected_salary: '16 triệu', status: 'REJECTED', created_at: daysAgoIso(26, 10) },
    ];

    for (const a of seedApps) {
      await execute(
        `INSERT INTO applications (
          id, tracking_code, job_id, user_id, full_name, phone, email,
          experience_summary, expected_salary, cover_letter, cv_url,
          cv_file_name, cv_storage_name, cv_mime_type, status, admin_note, created_at, updated_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, 'Rất mong có cơ hội đồng hành và đóng góp cho HR - CND.', '', '', '', '', ?, '', ?, ?)
        ON CONFLICT(id) DO NOTHING`,
        [
          a.id, a.tracking_code, a.job_id, a.full_name, a.phone, a.email,
          a.experience_summary, a.expected_salary, a.status, a.created_at, a.created_at,
        ]
      );
      await execute(
        `INSERT INTO application_logs (id, application_id, old_status, new_status, note, changed_by_name, created_at)
         VALUES (?, ?, NULL, 'NEW', 'Hồ sơ ứng tuyển được tiếp nhận trên hệ thống.', 'Hệ thống', ?)`,
        [crypto.randomUUID(), a.id, a.created_at]
      );
      if (a.status !== 'NEW') {
        await execute(
          `INSERT INTO application_logs (id, application_id, old_status, new_status, note, changed_by_name, created_at)
           VALUES (?, ?, 'NEW', ?, ?, 'Phòng Nhân sự CND', ?)`,
          [crypto.randomUUID(), a.id, a.status, `Cập nhật trạng thái hồ sơ sang ${a.status}.`, now]
        );
      }
    }

    const interviews = [
      ['int-seed-01', 'app-seed-04', 'Vòng 1 - Phỏng vấn chuyên môn HR', futureIso(2, 10, 0), 45, 'Trực tiếp', 'Phòng họp A2, Tầng 12 CND Tower, Q.3, TP.HCM', 'Chị Lê Thanh Mai (HR Manager)', 'Ứng viên mang theo bản in CV.', 'SCHEDULED', 'PENDING', now, now],
      ['int-seed-02', 'app-seed-05', 'Vòng 1 - Test giọng nói & Telesale', futureIso(3, 14, 30), 30, 'Trực tuyến', 'https://meet.google.com/cnd-tele-round1', 'Anh Trần Quốc Việt (Sales Lead)', 'Kiểm tra xử lý tình huống khách hàng.', 'SCHEDULED', 'PENDING', now, now],
      ['int-seed-03', 'app-seed-08', 'Vòng 2 - Phỏng vấn Ban Giám đốc', futureIso(4, 9, 30), 60, 'Trực tiếp', 'Phòng họp Executive, Tầng 12 CND Tower', 'Ban Giám đốc CND', 'Trao đổi kế hoạch xây dựng đội ngũ 6 tháng.', 'SCHEDULED', 'PENDING', now, now],
      ['int-seed-04', 'app-seed-01', 'Vòng kỹ thuật Full-Stack', daysAgoIso(40, 15), 60, 'Trực tuyến', 'https://meet.google.com/cnd-tech-pass', 'Anh Nguyễn Đức Huy (Tech Lead)', 'Đánh giá kiến trúc REST API và bảo mật tốt.', 'COMPLETED', 'PASSED', daysAgoIso(41), now],
      ['int-seed-05', 'app-seed-03', 'Vòng 2 - Đánh giá dự án SEO', daysAgoIso(14, 10), 45, 'Trực tiếp', 'Phòng họp B1, Tầng 12 CND Tower', 'Chị Phạm Minh Thư (Marketing Head)', 'Case study tăng trưởng traffic rõ ràng.', 'COMPLETED', 'PASSED', daysAgoIso(15), now],
    ] as const;

    for (const iv of interviews) {
      await execute(
        `INSERT INTO interviews (
          id, application_id, round_name, scheduled_at, duration_minutes,
          mode, location_or_link, interviewer_name, notes, status, result, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
        ON CONFLICT(id) DO NOTHING`,
        [...iv]
      );
    }
  }

  await execute(
    "INSERT INTO site_settings (key, value, updated_at) VALUES ('initial_seed_done', '1', ?) ON CONFLICT(key) DO NOTHING",
    [now]
  );
}

async function seedZonesAndPortalConfig(): Promise<void> {
  const now = new Date().toISOString();

  const existingPortal = await queryGet<{ key: string }>("SELECT key FROM site_settings WHERE key = 'portal_config'");
  if (!existingPortal) {
    const defaultPortalConfig = {
      usdtToVndRate: 25500,
      recruiterUsername: '@hrcnd_admin',
      updatedAt: now,
    };
    await execute(
      "INSERT INTO site_settings (key, value, updated_at) VALUES ('portal_config', ?, ?) ON CONFLICT(key) DO NOTHING",
      [JSON.stringify(defaultPortalConfig), now]
    );
  }

  const seedFlag = await queryGet<{ key: string }>("SELECT key FROM site_settings WHERE key = 'zones_seed_done'");
  if (seedFlag) {
    return;
  }

  const cntRow = await queryGet<{ cnt: string | number }>('SELECT COUNT(*) AS cnt FROM recruitment_zones');
  if (Number(cntRow?.cnt || 0) === 0) {
    const initialZones = [
      {
        id: 'zone-hr-online',
        code: 'HR_ONLINE',
        name: 'HR ONLINE',
        short_subtitle: 'Tuyển dụng nhân sự trực tuyến, phát triển nguồn ứng viên và đồng hành KPI.',
        avatar_key: 'hr',
        sort_order: 1,
        is_primary_grid: 1,
        age_requirement: '20 – 35 tuổi',
        base_salary_usdt: 900,
        base_salary_note: 'Lương cứng tăng theo cấp bậc & hiệu suất',
        bonus_usdt: 500,
        bonus_text: 'Thưởng đạt KPI tuyển dụng + thưởng nóng theo từng ứng viên nhận việc.',
        allowance_usdt: 120,
        allowance_text: 'Phụ cấp chuyên cần, thiết bị làm việc và hỗ trợ kênh tuyển dụng.',
        days_off: '4 – 6 ngày/tháng',
        off_schedule: 'Chủ nhật & 2 Thứ 7 cách tuần (đăng ký trước với tổ trưởng)',
        requirements: 'Kỹ năng giao tiếp tốt, chủ động tìm kiếm ứng viên qua Telegram, TikTok, Facebook.\nBiết sử dụng máy tính văn phòng cơ bản, trách nhiệm cao.\nƯu tiên ứng viên có kinh nghiệm tuyển dụng hoặc biết tiếng Trung.',
        description: 'Tìm kiếm, sàng lọc, tư vấn chế độ và đặt lịch phỏng vấn ứng viên trực tuyến cho hệ thống HR - CND. Theo dõi tiến độ nhận việc và báo cáo KPI tuyển dụng hằng ngày/tuần/tháng.',
      },
      {
        id: 'zone-sale-online',
        code: 'SALE_ONLINE',
        name: 'SALE ONLINE',
        short_subtitle: 'Phát triển khách hàng trực tuyến, đàm phán hợp đồng và bứt phá hoa hồng.',
        avatar_key: 'sale',
        sort_order: 2,
        is_primary_grid: 1,
        age_requirement: '19 – 35 tuổi',
        base_salary_usdt: 800,
        base_salary_note: 'Lương cứng đảm bảo + hoa hồng không giới hạn',
        bonus_usdt: 1200,
        bonus_text: 'Hoa hồng doanh số 8% – 15% + thưởng Top Sale tuần/tháng.',
        allowance_usdt: 100,
        allowance_text: 'Phụ cấp data khách hàng nóng, chuyên cần và thiết bị hỗ trợ.',
        days_off: '4 ngày/tháng',
        off_schedule: 'Linh hoạt xoay ca theo lịch nhóm (báo trước 3 ngày)',
        requirements: 'Tư duy kinh doanh nhạy bén, chịu được áp lực KPI doanh số.\nGiao tiếp thuyết phục, xử lý tình huống nhanh.\nKhông yêu cầu kinh nghiệm cao, được đào tạo quy trình bài bản.',
        description: 'Tiếp nhận nguồn khách hàng tiềm năng, tư vấn sản phẩm/dịch vụ qua kênh online, chăm sóc khách hàng cũ và tối ưu tỷ lệ chuyển đổi theo mục tiêu doanh thu.',
      },
      {
        id: 'zone-seo-online',
        code: 'SEO_ONLINE',
        name: 'SEO ONLINE',
        short_subtitle: 'Tối ưu công cụ tìm kiếm, tăng trưởng traffic và vận hành nội dung số.',
        avatar_key: 'seo',
        sort_order: 3,
        is_primary_grid: 1,
        age_requirement: '20 – 36 tuổi',
        base_salary_usdt: 1100,
        base_salary_note: 'Đánh giá nâng lương mỗi 6 tháng theo traffic & thứ hạng',
        bonus_usdt: 700,
        bonus_text: 'Thưởng KPI từ khóa lên Top + thưởng tăng trưởng Organic Traffic.',
        allowance_usdt: 150,
        allowance_text: 'Tài khoản công cụ bản quyền (Ahrefs, Semrush...) và phụ cấp chuyên cần.',
        days_off: '6 – 8 ngày/tháng',
        off_schedule: 'Thứ 7 & Chủ nhật (hoặc xoay lịch khi chạy chiến dịch lớn)',
        requirements: 'Nắm vững On-page, Off-page, Technical SEO và Google Search Console/GA4.\nCó tư duy phân tích dữ liệu, chủ động tối ưu nội dung và backlink.\nƯu tiên có dự án thực tế đạt Top.',
        description: 'Xây dựng chiến lược SEO tổng thể, nghiên cứu từ khóa, triển khai hệ thống nội dung vệ tinh và tối ưu tỷ lệ chuyển đổi cho các nền tảng trực tuyến.',
      },
      {
        id: 'zone-telesale-online',
        code: 'TELESALE_ONLINE',
        name: 'TELESALE ONLINE',
        short_subtitle: 'Tư vấn trực tiếp qua điện thoại/VoIP, chốt lịch hẹn và chăm sóc khách hàng.',
        avatar_key: 'telesale',
        sort_order: 4,
        is_primary_grid: 1,
        age_requirement: '18 – 34 tuổi',
        base_salary_usdt: 700,
        base_salary_note: 'Lương cứng ổn định + thưởng theo cuộc gọi đạt chuẩn',
        bonus_usdt: 650,
        bonus_text: 'Thưởng chốt đơn, thưởng nóng ngày/tuần và thưởng giữ chân khách hàng.',
        allowance_usdt: 80,
        allowance_text: 'Trang bị tai nghe chống ồn, cước VoIP và data nóng 100%.',
        days_off: '4 – 6 ngày/tháng',
        off_schedule: 'Nghỉ Chủ nhật + Thứ 7 cách tuần theo bảng phân ca',
        requirements: 'Giọng nói rõ ràng, thân thiện, tự tin khi giao tiếp qua điện thoại.\nChăm chỉ, kiên trì và có tinh thần học hỏi.\nBiết sử dụng phần mềm gọi điện & nhập liệu CRM cơ bản.',
        description: 'Liên hệ tệp data khách hàng do hệ thống cung cấp, giới thiệu dịch vụ, giải đáp thắc mắc và hỗ trợ khách hàng hoàn tất đăng ký.',
      },
      {
        id: 'zone-it',
        code: 'IT',
        name: 'IT',
        short_subtitle: 'Phát triển phần mềm, vận hành hệ thống, bảo mật và hạ tầng kỹ thuật.',
        avatar_key: 'it',
        sort_order: 5,
        is_primary_grid: 0,
        age_requirement: '20 – 38 tuổi',
        base_salary_usdt: 1500,
        base_salary_note: 'Thỏa thuận theo năng lực thực tế (Frontend / Backend / SysAdmin)',
        bonus_usdt: 800,
        bonus_text: 'Thưởng dự án theo quý, lương tháng 13 và thưởng tối ưu hệ thống.',
        allowance_usdt: 200,
        allowance_text: 'Phụ cấp máy tính, server lab, chứng chỉ kỹ thuật và trực hệ thống.',
        days_off: '8 ngày/tháng',
        off_schedule: 'Nghỉ Thứ 7 & Chủ nhật hằng tuần',
        requirements: 'Thành thạo React/TypeScript, Node.js hoặc quản trị mạng/Linux/Cloud.\nHiểu rõ bảo mật web, cơ sở dữ liệu PostgreSQL và quy trình Git.\nTư duy giải quyết sự cố logic, phối hợp tốt với đội nhóm.',
        description: 'Xây dựng và bảo trì cổng tuyển dụng, công cụ quản lý ứng viên, API nội bộ và đảm bảo hạ tầng kỹ thuật hoạt động an toàn, ổn định 24/7.',
      },
    ];

    for (const z of initialZones) {
      await execute(
        `INSERT INTO recruitment_zones (
          id, code, name, short_subtitle, avatar_key, sort_order, is_primary_grid,
          age_requirement, base_salary_usdt, base_salary_note, bonus_usdt, bonus_text,
          allowance_usdt, allowance_text, days_off, off_schedule, requirements, description,
          is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        ON CONFLICT(id) DO NOTHING`,
        [
          z.id, z.code, z.name, z.short_subtitle, z.avatar_key, z.sort_order, z.is_primary_grid,
          z.age_requirement, z.base_salary_usdt, z.base_salary_note, z.bonus_usdt, z.bonus_text,
          z.allowance_usdt, z.allowance_text, z.days_off, z.off_schedule, z.requirements, z.description,
          now, now,
        ]
      );
    }
  }

  await execute(
    "INSERT INTO site_settings (key, value, updated_at) VALUES ('zones_seed_done', '1', ?) ON CONFLICT(key) DO NOTHING",
    [now]
  );
}

export async function ensureInitialized(): Promise<void> {
  const mode = getDbMode();
  if (mode === 'missing') {
    throw new DbConfigError(
      'Chưa cấu hình DATABASE_URL trên Vercel. Vui lòng thêm biến môi trường DATABASE_URL (PostgreSQL: Neon, Supabase hoặc Vercel Postgres) rồi redeploy.'
    );
  }
  if (!g.__hrcndInitPromise || g.__hrcndInitMode !== mode) {
    g.__hrcndInitMode = mode;
    g.__hrcndInitPromise = (async () => {
      await runMigrations(mode);
      await syncEnvAdminAccount();
      await seedInitialDataIfEmpty();
      await backfillJobDetailFields();
      await seedZonesAndPortalConfig();
    })().catch((err) => {
      g.__hrcndInitPromise = undefined;
      throw err;
    });
  }
  return g.__hrcndInitPromise;
}

export async function needsAdminSetup(): Promise<boolean> {
  const row = await queryGet<{ cnt: string | number }>("SELECT COUNT(*) AS cnt FROM users WHERE role = 'ADMIN'");
  return Number(row?.cnt || 0) === 0;
}
