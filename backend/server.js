/* ===================================================================
   빛과 색의 축제 2026 — Express 백엔드 API
   기능: 프로그램 조회 / 클릭 추적 / 분석 / 관리자(등록·문의 관리, CSV)
   =================================================================== */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3001;

/* ============================================================
   환경 변수
   ============================================================ */
const {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_KEY,   // 옵션: 관리자 API용 (RLS 우회). 없으면 admin 엔드포인트 비활성
  ADMIN_TOKEN,            // 관리자 API 인증용 Bearer 토큰
  CORS_ORIGIN = '*'       // 기본은 공개 API
} = process.env;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('❌ SUPABASE_URL, SUPABASE_ANON_KEY 환경 변수가 필요합니다.');
  process.exit(1);
}

// Supabase 클라이언트 — 공개용 (anon)
const sbAnon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false }
});

// Supabase 클라이언트 — 관리자용 (service role, RLS 우회). 옵션.
const sbAdmin = SUPABASE_SERVICE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
  : null;

/* ============================================================
   미들웨어
   ============================================================ */
app.use(helmet({
  contentSecurityPolicy: false,  // API 서버이므로 CSP 불필요
  crossOriginEmbedderPolicy: false
}));

app.use(cors({
  origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',').map(s => s.trim()),
  methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false
}));

app.use(express.json({ limit: '100kb' }));

// 요청 로그
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  next();
});

/* ============================================================
   속도 제한
   ============================================================ */
// 전역: IP당 분당 60회
app.use('/api/', rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too_many_requests', message: '분당 요청 한도를 초과했습니다.' }
}));

// 클릭 엔드포인트: IP당 분당 10회 (스팸 방지 강화)
const clickLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too_many_clicks', message: '클릭 속도가 너무 빠릅니다. 잠시 후 다시 시도하세요.' }
});

/* ============================================================
   관리자 인증 미들웨어
   ============================================================ */
function requireAdmin(req, res, next) {
  if (!ADMIN_TOKEN) {
    return res.status(503).json({
      error: 'admin_disabled',
      message: '관리자 기능이 비활성화되어 있습니다. ADMIN_TOKEN 환경 변수를 설정하세요.'
    });
  }
  if (!sbAdmin) {
    return res.status(503).json({
      error: 'service_key_missing',
      message: 'SUPABASE_SERVICE_KEY가 설정되지 않아 관리자 기능을 사용할 수 없습니다.'
    });
  }
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (token !== ADMIN_TOKEN) {
    return res.status(401).json({
      error: 'unauthorized',
      message: '유효하지 않은 관리자 토큰입니다.'
    });
  }
  next();
}

/* ============================================================
   헬스체크 (Render가 사용)
   ============================================================ */
app.get('/api/health', async (req, res) => {
  try {
    // DB 핑 — programs 테이블 카운트
    const { count, error } = await sbAnon.from('programs')
      .select('*', { count: 'exact', head: true });
    if (error) throw error;
    res.json({
      status: 'ok',
      service: 'festival-2026-backend',
      version: '1.0.0',
      database: 'connected',
      programs: count,
      admin_enabled: !!(ADMIN_TOKEN && sbAdmin),
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      service: 'festival-2026-backend',
      database: 'error',
      error: err.message
    });
  }
});

// 루트
app.get('/', (req, res) => {
  res.json({
    name: '빛과 색의 축제 2026 API',
    docs: '/api/health, /api/programs, /api/programs/:slug, /api/programs/:id/click, /api/analytics, /api/admin/*'
  });
});

// 디버그: service_role 키 동작 확인 (관리자 전용)
app.get('/api/admin/debug', requireAdmin, async (req, res) => {
  try {
    const regsTest = await sbAdmin.from('registrations').select('id, name').limit(5);
    const contactsTest = await sbAdmin.from('contacts').select('id, name').limit(5);

    // service_role JWT 디코딩해서 ref/role 확인
    let jwtInfo = null;
    if (SUPABASE_SERVICE_KEY && SUPABASE_SERVICE_KEY.startsWith('eyJ')) {
      try {
        const parts = SUPABASE_SERVICE_KEY.split('.');
        if (parts.length >= 2) {
          const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
          jwtInfo = {
            iss: payload.iss,
            ref: payload.ref,
            role: payload.role,
            exp: payload.exp ? new Date(payload.exp * 1000).toISOString() : null,
            expired: payload.exp ? (Date.now() > payload.exp * 1000) : null
          };
        }
      } catch (e) {
        jwtInfo = { error: e.message };
      }
    }

    res.json({
      sbAdmin_exists: !!sbAdmin,
      regs_count: regsTest.data?.length || 0,
      regs_error: regsTest.error?.message || null,
      regs_data_sample: (regsTest.data || []).slice(0, 2),
      contacts_count: contactsTest.data?.length || 0,
      contacts_error: contactsTest.error?.message || null,
      key_length: SUPABASE_SERVICE_KEY ? SUPABASE_SERVICE_KEY.length : 0,
      key_starts_with: SUPABASE_SERVICE_KEY ? SUPABASE_SERVICE_KEY.slice(0, 10) : '',
      expected_ref: 'slkpifsyjvcdsskxugts',
      jwt: jwtInfo
    });
  } catch (err) {
    res.status(500).json({ error: 'debug_failed', message: err.message });
  }
});

/* ============================================================
   공개 API: 프로그램
   ============================================================ */
// 전체 프로그램 + 클릭수
app.get('/api/programs', async (req, res) => {
  try {
    const [{ data: programs, error: e1 }, { data: counts, error: e2 }] = await Promise.all([
      sbAnon.from('programs')
        .select('id, slug, title, description, category, emoji, accent_color, start_at, end_at, location, capacity')
        .order('start_at', { ascending: true }),
      sbAnon.from('program_click_counts').select('program_id, click_count')
    ]);
    if (e1 || e2) throw e1 || e2;
    const map = {};
    (counts || []).forEach(c => { map[c.program_id] = c.click_count; });
    const result = (programs || []).map(p => ({ ...p, click_count: map[p.id] || 0 }));
    res.json({ programs: result, count: result.length });
  } catch (err) {
    res.status(500).json({ error: 'fetch_failed', message: err.message });
  }
});

// 단일 프로그램 (slug)
app.get('/api/programs/:slug', async (req, res) => {
  try {
    const { data: p, error } = await sbAnon.from('programs')
      .select('*')
      .eq('slug', req.params.slug)
      .single();
    if (error) throw error;
    const { data: c } = await sbAnon.from('program_click_counts')
      .select('click_count')
      .eq('program_id', p.id)
      .single();
    res.json({ ...p, click_count: c?.click_count || 0 });
  } catch (err) {
    res.status(404).json({ error: 'not_found', message: '프로그램을 찾을 수 없습니다.' });
  }
});

// 클릭 증분 (서버사이드 속도 제한 + DB RPC)
app.post('/api/programs/:id/click', clickLimiter, async (req, res) => {
  try {
    const { data, error } = await sbAnon.rpc('increment_program_click', {
      p_program_id: req.params.id
    });
    if (error) throw error;
    res.json({ program_id: req.params.id, click_count: data });
  } catch (err) {
    res.status(500).json({ error: 'click_failed', message: err.message });
  }
});

/* ============================================================
   공개 API: 분석 (집계)
   ============================================================ */
app.get('/api/analytics', async (req, res) => {
  try {
    // 병렬로 집계 데이터 조회
    const [programs, clicks, regs, contacts] = await Promise.all([
      sbAnon.from('programs').select('id, slug, title, emoji, accent_color, capacity').order('start_at'),
      sbAnon.from('program_click_counts').select('program_id, slug, title, emoji, click_count'),
      // 등록 수는 anon이 읽을 수 없으므로 (RLS) — service key가 있으면 조회
      sbAdmin
        ? sbAdmin.from('registrations').select('status', { count: 'exact' }).in('status', ['pending', 'confirmed'])
        : Promise.resolve({ count: null }),
      sbAdmin
        ? sbAdmin.from('contacts').select('status', { count: 'exact' })
        : Promise.resolve({ count: null })
    ]);

    if (programs.error) throw programs.error;
    if (clicks.error) throw clicks.error;

    const totalClicks = (clicks.data || []).reduce((s, c) => s + (c.click_count || 0), 0);
    const topPrograms = (clicks.data || [])
      .sort((a, b) => (b.click_count || 0) - (a.click_count || 0))
      .slice(0, 3)
      .map(c => ({ slug: c.slug, title: c.title, emoji: c.emoji, click_count: c.click_count }));

    res.json({
      totals: {
        programs: programs.data?.length || 0,
        clicks: totalClicks,
        registrations: regs.count,
        contacts: contacts.count
      },
      top_programs: topPrograms,
      registrations_enabled: !!sbAdmin
    });
  } catch (err) {
    res.status(500).json({ error: 'analytics_failed', message: err.message });
  }
});

/* ============================================================
   관리자 API: 등록 (registrations)
   ============================================================ */
// 목록 (필터: status, program_id)
app.get('/api/admin/registrations', requireAdmin, async (req, res) => {
  try {
    // 조인 없이 단순 조회 (안정성 우선)
    let q = sbAdmin.from('registrations')
      .select('id, program_id, name, email, phone, party_size, status, note, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (req.query.status) q = q.eq('status', req.query.status);
    if (req.query.program_id) q = q.eq('program_id', req.query.program_id);
    const { data, error } = await q;
    if (error) {
      console.error('registrations query error:', error);
      throw error;
    }

    // program_id → title 맵 구성 (별도 조회)
    const programIds = [...new Set((data || []).map(r => r.program_id))];
    let programMap = {};
    if (programIds.length > 0) {
      const { data: progs, error: pErr } = await sbAdmin.from('programs')
        .select('id, title, emoji')
        .in('id', programIds);
      if (!pErr && progs) {
        progs.forEach(p => { programMap[p.id] = { title: p.title, emoji: p.emoji }; });
      }
    }

    const result = (data || []).map(r => ({
      ...r,
      programs: programMap[r.program_id] || null
    }));

    res.json({ registrations: result, count: result.length });
  } catch (err) {
    console.error('GET /api/admin/registrations error:', err);
    res.status(500).json({ error: 'fetch_failed', message: err.message });
  }
});

// 단일
app.get('/api/admin/registrations/:id', requireAdmin, async (req, res) => {
  try {
    const { data, error } = await sbAdmin.from('registrations')
      .select('*, programs(*)')
      .eq('id', req.params.id)
      .single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(404).json({ error: 'not_found', message: err.message });
  }
});

// 상태 변경
app.patch('/api/admin/registrations/:id', requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['pending', 'confirmed', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'invalid_status', message: 'status는 pending/confirmed/cancelled 중 하나여야 합니다.' });
    }
    const { data, error } = await sbAdmin.from('registrations')
      .update({ status })
      .eq('id', req.params.id)
      .select();
    if (error) throw error;
    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'not_found', message: '해당 신청을 찾을 수 없습니다.' });
    }
    res.json(data[0]);
  } catch (err) {
    res.status(500).json({ error: 'update_failed', message: err.message });
  }
});

// CSV 내보내기
app.get('/api/admin/registrations.csv', requireAdmin, async (req, res) => {
  try {
    let q = sbAdmin.from('registrations')
      .select('name, email, phone, party_size, status, note, created_at, program_id')
      .order('created_at', { ascending: false })
      .limit(1000);
    if (req.query.status) q = q.eq('status', req.query.status);
    const { data, error } = await q;
    if (error) throw error;

    // program_id → program 정보 맵
    const programIds = [...new Set((data || []).map(r => r.program_id))];
    let programMap = {};
    if (programIds.length > 0) {
      const { data: progs } = await sbAdmin.from('programs')
        .select('id, title, start_at')
        .in('id', programIds);
      if (progs) progs.forEach(p => { programMap[p.id] = p; });
    }

    const header = ['이름','이메일','전화','인원','상태','프로그램','시작일','메모','신청일'];
    const rows = (data || []).map(r => [
      r.name, r.email, r.phone || '', r.party_size, r.status,
      programMap[r.program_id]?.title || '',
      programMap[r.program_id]?.start_at || '',
      (r.note || '').replace(/[\n\r,]/g, ' '),
      r.created_at
    ]);

    const csv = [header, ...rows]
      .map(row => row.map(cell => {
        const s = String(cell ?? '');
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      }).join(','))
      .join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="registrations.csv"');
    // BOM 추가 (Excel 호환)
    res.send('\ufeff' + csv);
  } catch (err) {
    res.status(500).json({ error: 'export_failed', message: err.message });
  }
});

/* ============================================================
   관리자 API: 문의 (contacts)
   ============================================================ */
app.get('/api/admin/contacts', requireAdmin, async (req, res) => {
  try {
    let q = sbAdmin.from('contacts')
      .select('id, name, email, subject, message, status, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (req.query.status) q = q.eq('status', req.query.status);
    const { data, error } = await q;
    if (error) throw error;
    res.json({ contacts: data || [], count: data?.length || 0 });
  } catch (err) {
    res.status(500).json({ error: 'fetch_failed', message: err.message });
  }
});

app.patch('/api/admin/contacts/:id', requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['open', 'replied', 'closed'].includes(status)) {
      return res.status(400).json({ error: 'invalid_status', message: 'status는 open/replied/closed 중 하나여야 합니다.' });
    }
    const { data, error } = await sbAdmin.from('contacts')
      .update({ status })
      .eq('id', req.params.id)
      .select();
    if (error) throw error;
    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'not_found', message: '해당 문의를 찾을 수 없습니다.' });
    }
    res.json(data[0]);
  } catch (err) {
    res.status(500).json({ error: 'update_failed', message: err.message });
  }
});

/* ============================================================
   관리자 API: 대시보드 통계
   ============================================================ */
app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10) + 'T00:00:00+00:00';

    // 단순 count 조회 (조인 없이)
    const [regs, contacts, clicks, regsToday, contactsToday] = await Promise.all([
      sbAdmin.from('registrations').select('status'),
      sbAdmin.from('contacts').select('status'),
      sbAdmin.from('program_click_counts').select('click_count'),
      sbAdmin.from('registrations').select('id', { count: 'exact', head: true }).gte('created_at', today),
      sbAdmin.from('contacts').select('id', { count: 'exact', head: true }).gte('created_at', today)
    ]);

    // 에러 로깅
    if (regs.error) console.error('regs error:', regs.error);
    if (contacts.error) console.error('contacts error:', contacts.error);

    const totalClicks = (clicks.data || []).reduce((s, c) => s + (c.click_count || 0), 0);

    // 상태별 등록 집계
    const regByStatus = { pending: 0, confirmed: 0, cancelled: 0 };
    (regs.data || []).forEach(r => { regByStatus[r.status] = (regByStatus[r.status] || 0) + 1; });

    res.json({
      totals: {
        registrations: (regs.data || []).length,
        contacts: (contacts.data || []).length,
        clicks: totalClicks
      },
      today: {
        registrations: regsToday.count || 0,
        contacts: contactsToday.count || 0
      },
      registrations_by_status: regByStatus
    });
  } catch (err) {
    console.error('GET /api/admin/stats error:', err);
    res.status(500).json({ error: 'stats_failed', message: err.message });
  }
});

/* ============================================================
   404 + 에러 핸들러
   ============================================================ */
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'not_found', message: '요청한 API 엔드포인트가 없습니다.' });
});

app.use((err, req, res, next) => {
  console.error('처리되지 않은 에러:', err);
  res.status(500).json({ error: 'internal_error', message: '서버 내부 오류가 발생했습니다.' });
});

/* ============================================================
   시작
   ============================================================ */
app.listen(PORT, () => {
  console.log(`✓ festival-2026-backend on :${PORT}`);
  console.log(`  admin: ${ADMIN_TOKEN ? 'enabled' : 'disabled (ADMIN_TOKEN 미설정)'}`);
  console.log(`  service key: ${sbAdmin ? 'set' : 'not set (admin endpoints disabled)'}`);
});
