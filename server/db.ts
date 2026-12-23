import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword, normalizeUsername } from './auth.ts';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'hr_cnd.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'CANDIDATE' CHECK (role IN ('ADMIN', 'HR', 'CANDIDATE')),
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOCKED')),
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
      phone TEXT NOT NULL,
      email TEXT DEFAULT '',
      experience_summary TEXT DEFAULT '',
      expected_salary TEXT DEFAULT '',
      cover_letter TEXT DEFAULT '',
      cv_url TEXT DEFAULT '',
      cv_file_name TEXT DEFAULT '',
      cv_storage_name TEXT DEFAULT '',
      cv_mime_type TEXT DEFAULT '',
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

    CREATE INDEX IF NOT EXISTS idx_jobs_category ON jobs(category);
    CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
    CREATE INDEX IF NOT EXISTS idx_applications_job ON applications(job_id);
    CREATE INDEX IF NOT EXISTS idx_applications_user ON applications(user_id);
    CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
    CREATE INDEX IF NOT EXISTS idx_interviews_app ON interviews(application_id);
    CREATE INDEX IF NOT EXISTS idx_interviews_date ON interviews(scheduled_at);
  `);

  runSchemaMigrations();
  syncEnvAdminAccount();
  seedInitialDataIfEmpty();
  backfillJobDetailFields();
}

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function runSchemaMigrations(): void {
  ensureColumn('users', 'telegram_phone', "TEXT DEFAULT ''");
  ensureColumn('users', 'telegram_username', "TEXT DEFAULT ''");
  ensureColumn('users', 'privacy_accepted_at', "TEXT DEFAULT ''");

  ensureColumn('jobs', 'probation_salary', "TEXT DEFAULT ''");
  ensureColumn('jobs', 'official_salary', "TEXT DEFAULT ''");
  ensureColumn('jobs', 'commission_bonus', "TEXT DEFAULT ''");
  ensureColumn('jobs', 'work_shift', "TEXT DEFAULT ''");
  ensureColumn('jobs', 'days_off_per_month', "TEXT DEFAULT ''");
  ensureColumn('jobs', 'work_mode', "TEXT DEFAULT 'Offline'");

  ensureColumn('applications', 'date_of_birth', "TEXT DEFAULT ''");
  ensureColumn('applications', 'telegram_username', "TEXT DEFAULT ''");
}

function backfillJobDetailFields(): void {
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

  const updateStmt = db.prepare(`
    UPDATE jobs SET
      probation_salary = ?, official_salary = ?, commission_bonus = ?,
      work_shift = ?, days_off_per_month = ?, work_mode = ?
    WHERE id = ? AND (probation_salary IS NULL OR probation_salary = '')
  `);

  for (const [id, d] of Object.entries(detailsById)) {
    updateStmt.run(d.probation, d.official, d.bonus, d.shift, d.daysOff, d.mode, id);
  }
}

function syncEnvAdminAccount(): void {
  const envUser = process.env.ADMIN_USERNAME?.trim();
  const envPass = process.env.ADMIN_PASSWORD;
  if (!envUser || !envPass || envPass.length < 8) {
    return;
  }
  const normalized = normalizeUsername(envUser);
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(normalized) as { id: string } | undefined;
  const passwordHash = hashPassword(envPass);

  if (existing) {
    db.prepare(`
      UPDATE users
      SET password_hash = ?, role = 'ADMIN', status = 'ACTIVE', updated_at = ?
      WHERE id = ?
    `).run(passwordHash, now, existing.id);
  } else {
    db.prepare(`
      INSERT INTO users (id, username, password_hash, full_name, phone, email, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, '', '', 'ADMIN', 'ACTIVE', ?, ?)
    `).run(crypto.randomUUID(), normalized, passwordHash, 'Quản trị viên HR - CND', now, now);
  }
}

export function needsAdminSetup(): boolean {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'ADMIN'").get() as { cnt: number };
  return row.cnt === 0;
}

export function seedInitialDataIfEmpty(): void {
  const now = new Date().toISOString();

  const existingSettings = db.prepare('SELECT COUNT(*) as cnt FROM site_settings').get() as { cnt: number };
  if (existingSettings.cnt === 0) {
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

    const insertSetting = db.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)');
    insertSetting.run('general', JSON.stringify(defaultSettings), now);
  }

  const jobCountRow = db.prepare('SELECT COUNT(*) as cnt FROM jobs').get() as { cnt: number };
  if (jobCountRow.cnt > 0) {
    return;
  }

  const daysFromNow = (days: number) => {
    const d = new Date(Date.now() + days * 86400000);
    return d.toISOString().slice(0, 10);
  };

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
      id: 'job-hr-01',
      code: 'CND-HR-01',
      title: 'Chuyên viên Tuyển dụng & Nhân sự (HR Recruiter)',
      category: 'HR',
      location: 'TP.HCM (Quận 3)',
      employment_type: 'Toàn thời gian',
      experience: '1 – 3 năm',
      salary_min: 14000000,
      salary_max: 22000000,
      salary_display: '14 – 22 triệu/tháng + Thưởng KPI',
      headcount: 2,
      deadline: daysFromNow(30),
      is_featured: 1,
      description: 'Triển khai toàn bộ quy trình tuyển dụng cho các khối Kinh doanh, Marketing và Công nghệ. Xây dựng nguồn ứng viên chủ động, phỏng vấn sàng lọc và đồng hành cùng ứng viên trong giai đoạn hội nhập.',
      requirements: 'Tốt nghiệp Đại học chuyên ngành Quản trị Nhân lực, Kinh tế hoặc liên quan.\nTối thiểu 1 năm kinh nghiệm tuyển dụng nội bộ hoặc agency.\nKỹ năng giao tiếp, đánh giá ứng viên và quản lý dữ liệu tuyển dụng tốt.',
      benefits: 'Lương cứng 14 – 22 triệu + thưởng tuyển dụng theo vị trí đạt thử việc.\nPhụ cấp gửi xe, cơm trưa và điện thoại.\nLộ trình thăng tiến lên Trưởng nhóm Tuyển dụng trong 12–18 tháng.',
    },
    {
      id: 'job-hr-02',
      code: 'CND-HR-02',
      title: 'Chuyên viên Hành chính Nhân sự (C&B)',
      category: 'HR',
      location: 'TP.HCM (Quận 3)',
      employment_type: 'Toàn thời gian',
      experience: '1 – 2 năm',
      salary_min: 12000000,
      salary_max: 18000000,
      salary_display: '12 – 18 triệu/tháng',
      headcount: 1,
      deadline: daysFromNow(25),
      is_featured: 0,
      description: 'Quản lý chấm công, tính lương, chế độ BHXH, hợp đồng lao động và hồ sơ nhân sự. Phối hợp tổ chức các chương trình gắn kết nội bộ hằng quý.',
      requirements: 'Nắm vững Bộ luật Lao động và quy định BHXH hiện hành.\nThành thạo Excel và phần mềm quản lý nhân sự.\nCẩn thận, bảo mật thông tin và tinh thần trách nhiệm cao.',
      benefits: 'Thưởng tháng 13, thưởng lễ tết và đánh giá năng lực 2 lần/năm.\nBảo hiểm sức khỏe nâng cao sau thử việc.',
    },
    {
      id: 'job-sale-01',
      code: 'CND-SL-01',
      title: 'Chuyên viên Kinh doanh B2B (Executive Sales)',
      category: 'SALE',
      location: 'TP.HCM & Hà Nội',
      employment_type: 'Toàn thời gian',
      experience: 'Không yêu cầu / 1+ năm',
      salary_min: 15000000,
      salary_max: 45000000,
      salary_display: '15 – 45 triệu/tháng (Không giới hạn hoa hồng)',
      headcount: 5,
      deadline: daysFromNow(35),
      is_featured: 1,
      description: 'Tư vấn giải pháp dịch vụ và chuyển đổi số cho khách hàng doanh nghiệp. Chăm sóc tệp khách hàng nóng từ Marketing chuyển giao và mở rộng hợp đồng dài hạn.',
      requirements: 'Yêu thích kinh doanh, chủ động và kiên trì với mục tiêu doanh số.\nKỹ năng đàm phán, thuyết trình và xử lý từ chối linh hoạt.\nƯu tiên ứng viên từng làm B2B, SaaS, dịch vụ doanh nghiệp hoặc nhân sự.',
      benefits: 'Lương cứng 10 – 15 triệu + hoa hồng 8–15% doanh thu.\nCung cấp data khách hàng chất lượng mỗi ngày.\nDu lịch nghỉ dưỡng hằng năm và thưởng quý cho Top Sales.',
    },
    {
      id: 'job-sale-02',
      code: 'CND-SL-02',
      title: 'Trưởng nhóm Kinh doanh (Sales Team Lead)',
      category: 'SALE',
      location: 'TP.HCM (Quận 3)',
      employment_type: 'Toàn thời gian',
      experience: '2 – 4 năm',
      salary_min: 25000000,
      salary_max: 60000000,
      salary_display: '25 – 60 triệu/tháng + Thưởng nhóm',
      headcount: 1,
      deadline: daysFromNow(20),
      is_featured: 0,
      description: 'Xây dựng, đào tạo và dẫn dắt đội ngũ 6–10 chuyên viên kinh doanh. Lập kế hoạch doanh số tháng/quý và trực tiếp đồng hành chốt các khách hàng trọng điểm.',
      requirements: 'Tối thiểu 1 năm ở vị trí Trưởng nhóm kinh doanh.\nCó khả năng huấn luyện đội ngũ và quản lý pipeline trên CRM.\nTư duy số liệu và giải quyết vấn đề nhanh.',
      benefits: 'Thu nhập gồm lương quản lý + hoa hồng đội nhóm + thưởng vượt chỉ tiêu.\nGói bảo hiểm cao cấp cho cá nhân và cơ hội thăng tiến lên Giám đốc Kinh doanh.',
    },
    {
      id: 'job-tele-01',
      code: 'CND-TL-01',
      title: 'Chuyên viên Telesale Tư vấn Khách hàng',
      category: 'TELESALE',
      location: 'TP.HCM (Quận 3)',
      employment_type: 'Toàn thời gian',
      experience: 'Không yêu cầu kinh nghiệm',
      salary_min: 10000000,
      salary_max: 28000000,
      salary_display: '10 – 28 triệu/tháng',
      headcount: 8,
      deadline: daysFromNow(40),
      is_featured: 1,
      description: 'Gọi điện tư vấn, chăm sóc khách hàng dựa trên danh sách data nóng có sẵn từ hệ thống. Đặt lịch hẹn tư vấn chuyên sâu và theo dõi hợp đồng đến khi hoàn tất.',
      requirements: 'Giọng nói rõ ràng, truyền cảm, không ngọng.\nĐược đào tạo bài bản từ con số 0 nếu chưa có kinh nghiệm.\nSử dụng tốt máy tính cơ bản và công cụ CRM.',
      benefits: 'Lương cứng 8 – 10 triệu đảm bảo + thưởng doanh số và thưởng nóng theo tuần.\nTrang bị tai nghe chống ồn, máy tính riêng và data sẵn 100%.\nLàm việc giờ hành chính, nghỉ Thứ 7 cách tuần và Chủ nhật.',
    },
    {
      id: 'job-tele-02',
      code: 'CND-TL-02',
      title: 'Telesale Chăm sóc & Gia hạn Khách hàng',
      category: 'TELESALE',
      location: 'Làm việc tại văn phòng Hà Nội',
      employment_type: 'Toàn thời gian',
      experience: '6 tháng kinh nghiệm',
      salary_min: 11000000,
      salary_max: 24000000,
      salary_display: '11 – 24 triệu/tháng',
      headcount: 4,
      deadline: daysFromNow(28),
      is_featured: 0,
      description: 'Tiếp nhận và chăm sóc khách hàng cũ, tư vấn nâng cấp gói dịch vụ và gia hạn hợp đồng định kỳ với tỷ lệ hài lòng cao.',
      requirements: 'Kỹ năng lắng nghe tốt, giữ thái độ tích cực khi trao đổi với khách hàng.\nƯu tiên ứng viên có kinh nghiệm CSKH hoặc Telesale.',
      benefits: 'Môi trường trẻ trung, thưởng quý và chế độ nghỉ phép năm đầy đủ.\nCơ hội chuyển đổi lên Quản lý chất lượng cuộc gọi (QA).',
    },
    {
      id: 'job-seo-01',
      code: 'CND-SE-01',
      title: 'Chuyên viên SEO Tổng thể (Technical & Content)',
      category: 'SEO',
      location: 'TP.HCM (Hybrid 1 ngày/tuần)',
      employment_type: 'Toàn thời gian',
      experience: '1 – 3 năm',
      salary_min: 15000000,
      salary_max: 26000000,
      salary_display: '15 – 26 triệu/tháng + Thưởng Traffic',
      headcount: 2,
      deadline: daysFromNow(32),
      is_featured: 1,
      description: 'Lập kế hoạch và tối ưu SEO tổng thể cho hệ thống website tuyển dụng và dịch vụ của CND. Phối hợp chặt chẽ cùng đội ngũ Content và IT để cải thiện tốc độ, cấu trúc và tỷ lệ chuyển đổi.',
      requirements: 'Thành thạo Ahrefs, Google Search Console, Screaming Frog và GA4.\nCó dự án thực tế đưa từ khóa lên Top và tăng trưởng organic traffic.\nTư duy phân tích dữ liệu và nắm vững On-page, Off-page, Technical SEO.',
      benefits: 'Ngân sách công cụ bản quyền đầy đủ và thưởng theo KPI tăng trưởng.\nLinh hoạt làm việc từ xa 1 ngày/tuần sau thử việc.',
    },
    {
      id: 'job-seo-02',
      code: 'CND-SE-02',
      title: 'Content SEO Specialist',
      category: 'SEO',
      location: 'TP.HCM (Quận 3)',
      employment_type: 'Toàn thời gian',
      experience: '1 năm kinh nghiệm',
      salary_min: 11000000,
      salary_max: 17000000,
      salary_display: '11 – 17 triệu/tháng',
      headcount: 2,
      deadline: daysFromNow(22),
      is_featured: 0,
      description: 'Nghiên cứu từ khóa, xây dựng outline chuẩn SEO và biên tập nội dung chuyên sâu về lĩnh vực nhân sự, nghề nghiệp và kỹ năng phỏng vấn.',
      requirements: 'Khả năng viết mạch lạc, chuẩn ngữ pháp tiếng Việt và biết nghiên cứu intent người dùng.\nBiết sử dụng WordPress/CMS cơ bản.',
      benefits: 'Được đào tạo chuyên sâu về SEO chiến lược và phân tích chuyển đổi.\nHỗ trợ chi phí các khóa học nội dung hằng năm.',
    },
    {
      id: 'job-it-01',
      code: 'CND-IT-01',
      title: 'Full-Stack Developer (React / Node.js)',
      category: 'IT',
      location: 'TP.HCM (Hybrid 2 ngày/tuần)',
      employment_type: 'Toàn thời gian',
      experience: '2+ năm',
      salary_min: 24000000,
      salary_max: 42000000,
      salary_display: '24 – 42 triệu/tháng (Gross)',
      headcount: 2,
      deadline: daysFromNow(30),
      is_featured: 1,
      description: 'Phát triển và tối ưu hệ thống cổng tuyển dụng, quản lý ứng viên (ATS), dashboard báo cáo KPI và API tích hợp nội bộ cho HR - CND.',
      requirements: 'Thành thạo TypeScript, React, Tailwind CSS và Node.js/Express.\nKinh nghiệm làm việc với cơ sở dữ liệu quan hệ (SQLite/PostgreSQL) và bảo mật REST API.\nHiểu rõ quy trình Git, kiểm thử và triển khai ứng dụng web hiện đại.',
      benefits: 'Trang bị laptop hiệu năng cao và màn hình rời 27 inch.\nThưởng dự án, lương tháng 13, 15 ngày phép/năm và làm việc Hybrid 2 ngày/tuần.',
    },
    {
      id: 'job-it-02',
      code: 'CND-IT-02',
      title: 'IT Helpdesk & Quản trị Hệ thống',
      category: 'IT',
      location: 'TP.HCM (Quận 3)',
      employment_type: 'Toàn thời gian',
      experience: '1 – 2 năm',
      salary_min: 13000000,
      salary_max: 20000000,
      salary_display: '13 – 20 triệu/tháng',
      headcount: 1,
      deadline: daysFromNow(27),
      is_featured: 0,
      description: 'Hỗ trợ kỹ thuật thiết bị văn phòng, quản lý mạng nội bộ, tổng đài Telesale và đảm bảo vận hành ổn định, an toàn dữ liệu cho toàn công ty.',
      requirements: 'Kiến thức tốt về Windows/macOS, LAN/Wi-Fi, tổng đài VoIP và bảo mật cơ bản.\nNhiệt tình, phản hồi nhanh và tư duy xử lý sự cố logic.',
      benefits: 'Phụ cấp trực kỹ thuật, thưởng cuối năm và cơ hội phát triển lên System Admin.',
    },
  ];

  const insertJob = db.prepare(`
    INSERT INTO jobs (
      id, code, title, category, location, employment_type, experience,
      salary_min, salary_max, salary_display, headcount, deadline,
      description, requirements, benefits, status, is_featured, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, NULL, ?, ?)
  `);

  for (const j of seedJobs) {
    insertJob.run(
      j.id, j.code, j.title, j.category, j.location, j.employment_type, j.experience,
      j.salary_min, j.salary_max, j.salary_display, j.headcount, j.deadline,
      j.description, j.requirements, j.benefits, j.is_featured, daysAgoIso(18), now
    );
  }

  // Seed sample pipeline records so the KPI dashboard reflects real SQL aggregates immediately
  const seedApps = [
    {
      id: 'app-seed-01', tracking_code: 'CND-2026-101A', job_id: 'job-it-01',
      full_name: 'Nguyễn Minh Quân', phone: '0908112233', email: 'minhquan.dev@example.com',
      experience_summary: '3 năm kinh nghiệm React, TypeScript, Node.js, PostgreSQL.',
      expected_salary: '32 triệu', status: 'HIRED', created_at: daysAgoIso(45, 10),
    },
    {
      id: 'app-seed-02', tracking_code: 'CND-2026-102B', job_id: 'job-sale-01',
      full_name: 'Trần Thị Thu Hà', phone: '0912334455', email: 'thuha.sales@example.com',
      experience_summary: '2 năm B2B SaaS, đạt 130% KPI doanh số năm 2025.',
      expected_salary: '22 triệu + hoa hồng', status: 'HIRED', created_at: daysAgoIso(38, 14),
    },
    {
      id: 'app-seed-03', tracking_code: 'CND-2026-103C', job_id: 'job-seo-01',
      full_name: 'Lê Hoàng Nam', phone: '0987665544', email: 'hoangnam.seo@example.com',
      experience_summary: '2.5 năm triển khai SEO tổng thể ngành giáo dục & tuyển dụng.',
      expected_salary: '20 triệu', status: 'OFFER', created_at: daysAgoIso(19, 9),
    },
    {
      id: 'app-seed-04', tracking_code: 'CND-2026-104D', job_id: 'job-hr-01',
      full_name: 'Phạm Ngọc Ánh', phone: '0933221188', email: 'ngocanh.hr@example.com',
      experience_summary: '2 năm tuyển dụng IT & khối Kinh doanh tại công ty 200+ nhân sự.',
      expected_salary: '18 triệu', status: 'INTERVIEW', created_at: daysAgoIso(11, 11),
    },
    {
      id: 'app-seed-05', tracking_code: 'CND-2026-105E', job_id: 'job-tele-01',
      full_name: 'Võ Đức Thịnh', phone: '0977889900', email: 'ducthinh@example.com',
      experience_summary: '1 năm Telesale tài chính, giọng nói rõ ràng, tự tin.',
      expected_salary: '15 triệu', status: 'INTERVIEW', created_at: daysAgoIso(8, 15),
    },
    {
      id: 'app-seed-06', tracking_code: 'CND-2026-106F', job_id: 'job-it-01',
      full_name: 'Đặng Gia Bảo', phone: '0904556677', email: 'giabao.it@example.com',
      experience_summary: '2 năm Frontend React, Tailwind và Express REST API.',
      expected_salary: '28 triệu', status: 'SCREENING', created_at: daysAgoIso(4, 10),
    },
    {
      id: 'app-seed-07', tracking_code: 'CND-2026-107G', job_id: 'job-tele-01',
      full_name: 'Huỳnh Mai Phương', phone: '0918998877', email: 'maiphuong@example.com',
      experience_summary: 'Mới tốt nghiệp ngành Marketing, kỹ năng giao tiếp tốt.',
      expected_salary: '12 triệu', status: 'NEW', created_at: daysAgoIso(2, 13),
    },
    {
      id: 'app-seed-08', tracking_code: 'CND-2026-108H', job_id: 'job-sale-02',
      full_name: 'Bùi Quốc Khánh', phone: '0909332211', email: 'quockhanh@example.com',
      experience_summary: '4 năm kinh doanh B2B, từng quản lý nhóm 8 nhân viên.',
      expected_salary: '35 triệu', status: 'INTERVIEW', created_at: daysAgoIso(6, 16),
    },
    {
      id: 'app-seed-09', tracking_code: 'CND-2026-109I', job_id: 'job-seo-02',
      full_name: 'Ngô Thanh Thảo', phone: '0944112299', email: 'thanhthao.content@example.com',
      experience_summary: '1.5 năm viết Content SEO mảng tuyển dụng & nhân sự.',
      expected_salary: '14 triệu', status: 'HIRED', created_at: daysAgoIso(52, 9),
    },
    {
      id: 'app-seed-10', tracking_code: 'CND-2026-110J', job_id: 'job-hr-02',
      full_name: 'Đỗ Hải Yến', phone: '0966554433', email: 'haiyen.cb@example.com',
      experience_summary: '2 năm chuyên viên C&B chấm công, tính lương, BHXH.',
      expected_salary: '16 triệu', status: 'REJECTED', created_at: daysAgoIso(26, 10),
    },
  ];

  const insertApp = db.prepare(`
    INSERT INTO applications (
      id, tracking_code, job_id, user_id, full_name, phone, email,
      experience_summary, expected_salary, cover_letter, cv_url,
      cv_file_name, cv_storage_name, cv_mime_type, status, admin_note, created_at, updated_at
    ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, 'Rất mong có cơ hội đồng hành và đóng góp cho HR - CND.', '', '', '', '', ?, '', ?, ?)
  `);

  const insertLog = db.prepare(`
    INSERT INTO application_logs (id, application_id, old_status, new_status, note, changed_by_name, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const a of seedApps) {
    insertApp.run(
      a.id, a.tracking_code, a.job_id, a.full_name, a.phone, a.email,
      a.experience_summary, a.expected_salary, a.status, a.created_at, a.created_at
    );
    insertLog.run(crypto.randomUUID(), a.id, null, 'NEW', 'Hồ sơ ứng tuyển được tiếp nhận trên hệ thống.', 'Hệ thống', a.created_at);
    if (a.status !== 'NEW') {
      insertLog.run(crypto.randomUUID(), a.id, 'NEW', a.status, `Cập nhật trạng thái hồ sơ sang ${a.status}.`, 'Phòng Nhân sự CND', now);
    }
  }

  const insertInterview = db.prepare(`
    INSERT INTO interviews (
      id, application_id, round_name, scheduled_at, duration_minutes,
      mode, location_or_link, interviewer_name, notes, status, result, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `);

  insertInterview.run(
    'int-seed-01', 'app-seed-04', 'Vòng 1 - Phỏng vấn chuyên môn HR',
    futureIso(2, 10, 0), 45, 'Trực tiếp', 'Phòng họp A2, Tầng 12 CND Tower, Q.3, TP.HCM',
    'Chị Lê Thanh Mai (HR Manager)', 'Ứng viên mang theo bản in CV.', 'SCHEDULED', 'PENDING', now, now
  );
  insertInterview.run(
    'int-seed-02', 'app-seed-05', 'Vòng 1 - Test giọng nói & Telesale',
    futureIso(3, 14, 30), 30, 'Trực tuyến', 'https://meet.google.com/cnd-tele-round1',
    'Anh Trần Quốc Việt (Sales Lead)', 'Kiểm tra xử lý tình huống khách hàng.', 'SCHEDULED', 'PENDING', now, now
  );
  insertInterview.run(
    'int-seed-03', 'app-seed-08', 'Vòng 2 - Phỏng vấn Ban Giám đốc',
    futureIso(4, 9, 30), 60, 'Trực tiếp', 'Phòng họp Executive, Tầng 12 CND Tower',
    'Ban Giám đốc CND', 'Trao đổi kế hoạch xây dựng đội ngũ 6 tháng.', 'SCHEDULED', 'PENDING', now, now
  );
  insertInterview.run(
    'int-seed-04', 'app-seed-01', 'Vòng kỹ thuật Full-Stack',
    daysAgoIso(40, 15), 60, 'Trực tuyến', 'https://meet.google.com/cnd-tech-pass',
    'Anh Nguyễn Đức Huy (Tech Lead)', 'Đánh giá kiến trúc REST API và bảo mật tốt.', 'COMPLETED', 'PASSED', daysAgoIso(41), now
  );
  insertInterview.run(
    'int-seed-05', 'app-seed-03', 'Vòng 2 - Đánh giá dự án SEO',
    daysAgoIso(14, 10), 45, 'Trực tiếp', 'Phòng họp B1, Tầng 12 CND Tower',
    'Chị Phạm Minh Thư (Marketing Head)', 'Case study tăng trưởng traffic rõ ràng.', 'COMPLETED', 'PASSED', daysAgoIso(15), now
  );
}
