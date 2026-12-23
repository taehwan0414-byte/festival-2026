/* ===================================================================
   빛과 색의 축제 2026 — 동적 웹페이지 (SPA)
   모듈: 라우터 / 데이터 / 페이지 / 컴포넌트 / 애니메이션
   =================================================================== */

(() => {
'use strict';

/* ============================================================
   0. 상수 & Supabase 클라이언트
   ============================================================ */
const SUPABASE_URL = 'https://slkpifsyjvcdsskxugts.supabase.co';
const SUPABASE_KEY = 'sb_publishable_0bOvCNwHIVEefzz9RgoIfA_FjMPSasn';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// 백엔드 API (Render)
const BACKEND_URL = 'https://festival-2026-backend.onrender.com';

// 축제 시작일 (KST 2026-06-15 21:00)
const FESTIVAL_START = new Date('2026-06-15T21:00:00+09:00');

// 프로그램 장소 좌표 (위도, 경도) — 지도 마커용
const LOCATION_COORDS = {
  '한강공원 여의도':   [126.9280, 37.5265],
  '강남 거리':         [127.0276, 37.4979],
  '강남대로':          [127.0253, 37.5045],
  '코엑스 광장':       [127.0590, 37.5115],
  '동대문디자인플라자': [127.0091, 37.5664],
  '올림픽공원':        [127.1219, 37.5203]
};

/* ============================================================
   1. 유틸리티
   ============================================================ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const formatKST = (iso) => {
  const d = new Date(iso);
  const opts = { timeZone: 'Asia/Seoul' };
  const md = d.toLocaleString('ko-KR', { ...opts, month: 'numeric', day: 'numeric' });
  const hour = parseInt(d.toLocaleString('en-US', { ...opts, hour: 'numeric', hour12: false }), 10);
  const label = hour < 6 ? '새벽' : hour < 12 ? '오전' : hour < 18 ? '오후' : '밤';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${md} · ${label} ${h12}시`;
};

const formatDateLong = (iso) => {
  return new Date(iso).toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric', month: 'long', day: 'numeric',
    hour: 'numeric', hour12: true
  });
};

const escape = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const toast = (msg) => {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(-50%) translateY(20px)';
    el.style.transition = 'all 0.3s';
    setTimeout(() => el.remove(), 300);
  }, 2500);
};

/* ============================================================
   2. 데이터 레이어 (Supabase)
   ============================================================ */
const db = {
  async getPrograms() {
    const [{ data: programs, error: e1 }, { data: counts, error: e2 }] = await Promise.all([
      sb.from('programs')
        .select('id, slug, title, description, category, emoji, accent_color, start_at, end_at, location, capacity')
        .order('start_at', { ascending: true }),
      sb.from('program_click_counts')
        .select('program_id, click_count')
    ]);
    if (e1 || e2) throw e1 || e2;
    const map = {};
    (counts || []).forEach(c => { map[c.program_id] = c.click_count; });
    return (programs || []).map(p => ({ ...p, click_count: map[p.id] || 0 }));
  },

  async incrementClick(programId) {
    const { data, error } = await sb.rpc('increment_program_click', { p_program_id: programId });
    if (error) throw error;
    return data;
  },

  async getProgramBySlug(slug) {
    const { data, error } = await sb.from('programs')
      .select('*')
      .eq('slug', slug)
      .single();
    if (error) throw error;
    // 클릭수도 함께
    const { data: c } = await sb.from('program_click_counts')
      .select('click_count')
      .eq('program_id', data.id)
      .single();
    return { ...data, click_count: c?.click_count || 0 };
  },

  async createRegistration(payload) {
    // RPC 사용 — SECURITY DEFINER로 RLS 우회 (직접 INSERT는 RLS로 차단됨)
    const { data, error } = await sb.rpc('create_registration', {
      p_program_id: payload.program_id,
      p_name: payload.name,
      p_email: payload.email,
      p_phone: payload.phone || null,
      p_party_size: payload.party_size,
      p_note: payload.note || null
    });
    if (error) throw error;
    return { id: data };
  },

  async createContact(payload) {
    const { data, error } = await sb.rpc('create_contact', {
      p_name: payload.name,
      p_email: payload.email,
      p_subject: payload.subject,
      p_message: payload.message
    });
    if (error) throw error;
    return { id: data };
  }
};

/* ============================================================
   3. 아이콘 (인라인 SVG)
   ============================================================ */
const icons = {
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  close: '×',
  chevronLeft: '‹',
  chevronRight: '›'
};

/* ============================================================
   4. 라우터 (hash-based SPA)
   ============================================================ */
const router = {
  routes: {},
  currentCleanup: null,

  on(path, handler) { this.routes[path] = handler; },

  async render() {
    // 이전 페이지 cleanup (지도/파티클 정리 등)
    if (this.currentCleanup) {
      this.currentCleanup();
      this.currentCleanup = null;
    }

    const app = $('#app');
    const hash = location.hash.slice(1) || '/';

    // 패턴 매칭
    let match = null;
    let params = {};

    // #/program/:slug
    let m = hash.match(/^\/program\/([^/]+)$/);
    if (m) { match = '/program/:slug'; params = { slug: decodeURIComponent(m[1]) }; }
    // #/register
    else if (hash === '/register') { match = '/register'; }
    // #/contact
    else if (hash === '/contact') { match = '/contact'; }
    // #/admin
    else if (hash === '/admin') { match = '/admin'; }
    // #/ 또는 #/#section (홈 + 앵커)
    else { match = '/'; params = { anchor: hash.split('#')[1] }; }

    const handler = this.routes[match] || this.routes['/'];
    app.innerHTML = '';
    window.scrollTo(0, 0);

    try {
      const cleanup = await handler(app, params);
      this.currentCleanup = cleanup || null;
    } catch (err) {
      console.error('라우팅 오류:', err);
      app.innerHTML = `<div class="container" style="padding:8rem 0;text-align:center;">
        <h2 style="margin-bottom:1rem;">문제가 발생했습니다</h2>
        <p style="color:var(--ink-muted);">${escape(err.message || '알 수 없는 오류')}</p>
      </div>`;
    }

    // 모바일 메뉴 닫기
    $('#menu').classList.remove('open');
  },

  init() {
    window.addEventListener('hashchange', () => this.render());
    // data-link 클릭 → 기본 동작 허용 (hash 변경 → hashchange 트리거)
    document.addEventListener('click', (e) => {
      const link = e.target.closest('[data-link]');
      if (!link) return;
      // 기본 hash 동작으로 충분하므로 추가 처리 불필요
    });
  }
};

/* ============================================================
   5. 모달 컴포넌트
   ============================================================ */
const modal = {
  open(html, opts = {}) {
    const root = $('#modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="modalBackdrop">
        <div class="modal ${opts.large ? 'modal-large' : ''}" role="dialog" aria-modal="true">
          ${html}
        </div>
      </div>
    `;
    const backdrop = $('#modalBackdrop');
    // 배경 클릭 시 닫기
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });
    // ESC 닫기
    const escHandler = (e) => {
      if (e.key === 'Escape') { this.close(); document.removeEventListener('keydown', escHandler); }
    };
    document.addEventListener('keydown', escHandler);
    // close 버튼
    const closeBtn = $('[data-modal-close]', root);
    if (closeBtn) closeBtn.addEventListener('click', () => this.close());
    // body 스크롤 잠금
    document.body.style.overflow = 'hidden';
  },

  close() {
    $('#modal-root').innerHTML = '';
    document.body.style.overflow = '';
  }
};

/* ============================================================
   6. 페이지: 홈
   ============================================================ */
let particlesInstance = null;
let mapInstance = null;

router.on('/', async (app, params) => {
  app.innerHTML = `
    <!-- 히어로 -->
    <section class="hero-band" id="home">
      <div id="hero-particles"></div>
      <div class="hero-content">
        <span class="badge-pill">2026년 6월 15일 – 21일 · 서울</span>
        <h1 class="hero-title">빛과 색의 축제</h1>
        <p class="hero-tagline">도시 전체가 무대가 되는 일주일.<br>밤하늘 아래에서 빛과 색을 만나세요.</p>

        <!-- 카운트다운 -->
        <div class="countdown" id="countdown"></div>

        <div class="hero-cta">
          <button class="btn-primary" id="ctaRegister">참가 신청하기</button>
          <a href="#/#program" class="btn-secondary">프로그램 보기</a>
        </div>
      </div>
    </section>

    <!-- 프로그램 -->
    <section class="section" id="program">
      <div class="container">
        <header class="section-head">
          <h2 class="section-title">프로그램</h2>
          <p class="section-sub">축제 기간 동안 도시 곳곳에서 열리는 여섯 가지 순간.</p>
        </header>
        <div class="cards" id="cards">
          <p class="loading">프로그램을 불러오는 중…</p>
        </div>
      </div>
    </section>

    <!-- 일정 (캘린더) -->
    <section class="section section-alt" id="schedule">
      <div class="container">
        <header class="section-head">
          <h2 class="section-title">일정</h2>
          <p class="section-sub">6월 한 달, 축제가 열리는 날을 달력에서 확인하세요.</p>
        </header>
        <div class="calendar-wrap" id="calendarWrap"></div>
      </div>
    </section>

    <!-- 지도 -->
    <section class="section" id="map-section">
      <div class="container">
        <header class="section-head">
          <h2 class="section-title">축제 지도</h2>
          <p class="section-sub">서울 곳곳의 프로그램 장소를 지도에서 만나보세요.</p>
        </header>
        <div class="map-wrap">
          <div class="map-legend">
            <strong>6개 프로그램</strong>
            마커를 클릭하면 상세 정보가 표시됩니다.
          </div>
          <div id="map"></div>
        </div>
      </div>
    </section>
  `;

  // ===== 히어로 파티클 초기화 =====
  await initParticles();

  // ===== 카운트다운 시작 =====
  startCountdown();

  // ===== 프로그램 카드 로드 =====
  try {
    const programs = await db.getPrograms();
    renderCards(programs);
    // 캘린더에도 같은 데이터 사용
    renderCalendar(programs);
  } catch (err) {
    $('#cards').innerHTML = `<p class="loading">프로그램을 불러올 수 없습니다.</p>`;
    console.error(err);
  }

  // ===== 지도 초기화 =====
  try {
    const programs = await db.getPrograms();
    initMap(programs);
  } catch (err) {
    console.error('지도 로드 실패:', err);
  }

  // ===== GSAP 스크롤 애니메이션 =====
  initScrollAnimations();

  // ===== CTA 버튼 =====
  $('#ctaRegister').addEventListener('click', () => {
    location.hash = '/register';
  });

  // ===== 앵커 스크롤 (예: #/#program) =====
  if (params.anchor) {
    setTimeout(() => {
      const target = document.getElementById(params.anchor);
      if (target) target.scrollIntoView({ behavior: 'smooth' });
    }, 300);
  }

  // cleanup 함수 반환
  return () => {
    if (mapInstance) { mapInstance.remove(); mapInstance = null; }
    if (particlesInstance) {
      try { particlesInstance.destroy(); } catch(e) {}
      particlesInstance = null;
    }
    document.body.style.overflow = '';
  };
});

/* ============================================================
   7. 히어로 파티클 (tsparticles)
   ============================================================ */
async function initParticles() {
  if (!window.tsParticles) return;
  try {
    particlesInstance = await tsParticles.load({
      id: 'hero-particles',
      options: {
        fullScreen: { enable: false },
        background: { color: 'transparent' },
        fpsLimit: 60,
        particles: {
          number: { value: 80, density: { enable: true, area: 800 } },
          color: { value: ['#ffffff', '#62aef0', '#d6b6f6', '#FFCB47'] },
          shape: { type: 'circle' },
          opacity: {
            value: { min: 0.1, max: 0.8 },
            animation: { enable: true, speed: 0.8, sync: false }
          },
          size: {
            value: { min: 0.5, max: 2.5 },
            animation: { enable: true, speed: 2, sync: false }
          },
          move: {
            enable: true,
            speed: 0.3,
            direction: 'none',
            random: true,
            outModes: { default: 'out' }
          }
        },
        interactivity: {
          events: {
            onHover: { enable: true, mode: 'bubble' }
          },
          modes: {
            bubble: { distance: 120, size: 4, duration: 2, opacity: 1 }
          }
        },
        detectRetina: true
      }
    });
  } catch (err) {
    console.warn('파티클 초기화 실패:', err);
  }
}

/* ============================================================
   8. 카운트다운
   ============================================================ */
let countdownTimer = null;

function startCountdown() {
  const el = $('#countdown');
  if (!el) return;
  if (countdownTimer) clearInterval(countdownTimer);

  const tick = () => {
    const now = new Date();
    let diff = FESTIVAL_START - now;

    if (diff <= 0) {
      el.innerHTML = `<div class="countdown-unit">
        <span class="countdown-num">NOW</span>
        <span class="countdown-label">축제 진행 중</span>
      </div>`;
      clearInterval(countdownTimer);
      return;
    }

    const days = Math.floor(diff / 86400000); diff -= days * 86400000;
    const hours = Math.floor(diff / 3600000); diff -= hours * 3600000;
    const mins = Math.floor(diff / 60000); diff -= mins * 60000;
    const secs = Math.floor(diff / 1000);

    el.innerHTML = `
      <div class="countdown-unit"><span class="countdown-num">${days}</span><span class="countdown-label">DAYS</span></div>
      <div class="countdown-unit"><span class="countdown-num">${String(hours).padStart(2,'0')}</span><span class="countdown-label">HOURS</span></div>
      <div class="countdown-unit"><span class="countdown-num">${String(mins).padStart(2,'0')}</span><span class="countdown-label">MINS</span></div>
      <div class="countdown-unit"><span class="countdown-num">${String(secs).padStart(2,'0')}</span><span class="countdown-label">SECS</span></div>
    `;
  };
  tick();
  countdownTimer = setInterval(tick, 1000);
}

/* ============================================================
   9. 카드 렌더링
   ============================================================ */
const recentClicks = new Map();
const DEBOUNCE_MS = 3000;

function renderCards(programs) {
  const container = $('#cards');
  container.innerHTML = programs.map(p => `
    <article class="card" data-id="${p.id}" style="--accent: ${p.accent_color};" tabindex="0"
             role="button" aria-label="${escape(p.title)}, 클릭수 ${p.click_count}회">
      <div class="card-dot"></div>
      <div class="card-mark">${p.emoji}</div>
      <p class="card-date">${formatKST(p.start_at)}</p>
      <h3 class="card-title">${escape(p.title)}</h3>
      <p class="card-desc">${escape(p.description)}</p>
      <div class="card-footer">
        <span class="card-location">${icons.pin}${escape(p.location)}</span>
        <span class="card-clicks" data-clicks="${p.click_count}">
          ${icons.eye}<span class="card-clicks-num">${p.click_count}</span>회
        </span>
      </div>
    </article>
  `).join('');

  $$('.card', container).forEach(card => {
    card.addEventListener('click', () => handleCardClick(card));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleCardClick(card);
      }
    });
  });
}

async function handleCardClick(card) {
  const programId = card.dataset.id;
  const now = Date.now();

  // 로컬 디바운스
  const last = recentClicks.get(programId) || 0;
  if (now - last < DEBOUNCE_MS) {
    flashCard(card, 'debounced');
    // 디바운스 중에는 모달도 열지 않음 (중복 클릭 방지)
    return;
  }
  recentClicks.set(programId, now);

  flashCard(card, 'active');

  // 백그라운드로 클릭 카운트 증분 (모달 열기를 막지 않음)
  db.incrementClick(programId).then(newCount => {
    const clicksEl = card.querySelector('.card-clicks');
    const numEl = card.querySelector('.card-clicks-num');
    if (clicksEl && numEl) {
      clicksEl.dataset.clicks = newCount;
      numEl.textContent = newCount;
      flashCard(card, 'success');
      clicksEl.classList.remove('bump');
      void clicksEl.offsetWidth;
      clicksEl.classList.add('bump');
    }
  }).catch(err => {
    console.error('클릭 기록 실패:', err);
  });

  // 프로그램 상세 모달 열기
  openProgramModal(programId);
}

function flashCard(card, type) {
  card.style.transition = 'all 0.3s';
  if (type === 'success') {
    card.style.borderColor = 'var(--accent-green)';
  } else if (type === 'debounced') {
    card.style.opacity = '0.7';
    setTimeout(() => { card.style.opacity = ''; }, 400);
  }
  setTimeout(() => { card.style.borderColor = ''; }, 600);
}

/* ============================================================
   10. 프로그램 상세 모달
   ============================================================ */
async function openProgramModal(programId) {
  try {
    // 전체 데이터 fetch (상세 정보 필요)
    const { data: p, error } = await sb.from('programs')
      .select('*').eq('id', programId).single();
    if (error) throw error;

    const { data: c } = await sb.from('program_click_counts')
      .select('click_count').eq('program_id', programId).single();
    const clickCount = c?.click_count || 0;

    // 신청 수 (confirmed/pending)
    const { count: regCount } = await sb.from('registrations')
      .select('*', { count: 'exact', head: true })
      .eq('program_id', programId)
      .in('status', ['pending', 'confirmed']);

    const capacityText = p.capacity ? `${p.capacity.toLocaleString()}명` : '제한 없음';
    const remaining = p.capacity ? Math.max(0, p.capacity - (regCount || 0)) : null;

    modal.open(`
      <div class="modal-header">
        <div class="modal-title-block">
          <span class="modal-emoji">${p.emoji}</span>
          <h3 class="modal-title">${escape(p.title)}</h3>
        </div>
        <button class="modal-close" data-modal-close aria-label="닫기">${icons.close}</button>
      </div>
      <div class="modal-body">
        <div class="modal-meta">
          <span class="modal-meta-item">${icons.clock}${formatDateLong(p.start_at)}</span>
          <span class="modal-meta-item">${icons.pin}${escape(p.location)}</span>
        </div>
        <p class="modal-desc">${escape(p.description)}</p>

        <div class="modal-stats">
          <div class="modal-stat">
            <div class="modal-stat-label">관람 인원</div>
            <div class="modal-stat-value">${capacityText}</div>
          </div>
          <div class="modal-stat">
            <div class="modal-stat-label">현재 신청</div>
            <div class="modal-stat-value">${(regCount || 0).toLocaleString()}명</div>
          </div>
          <div class="modal-stat">
            <div class="modal-stat-label">조회수</div>
            <div class="modal-stat-value">${clickCount.toLocaleString()}</div>
          </div>
          <div class="modal-stat">
            <div class="modal-stat-label">${remaining !== null ? '남은 자리' : '상태'}</div>
            <div class="modal-stat-value">${remaining !== null ? remaining.toLocaleString() + '명' : '개방'}</div>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" data-modal-close>닫기</button>
        <button class="btn-primary" id="modalRegisterBtn" data-program="${p.id}">참가 신청하기</button>
      </div>
    `, { large: true });

    // 참가 신청 버튼 → 폼 모달로
    const regBtn = $('#modalRegisterBtn');
    if (regBtn) {
      regBtn.addEventListener('click', () => {
        modal.close();
        // 폼에 program_id 전달을 위해 hash에 쿼리 추가
        location.hash = `/register?program=${p.id}`;
      });
    }
  } catch (err) {
    toast('프로그램 정보를 불러올 수 없습니다.');
    console.error(err);
  }
}

/* ============================================================
   11. 캘린더
   ============================================================ */
let calendarMonth = new Date(2026, 5, 1); // 2026년 6월 (0-based)

function renderCalendar(programs) {
  const wrap = $('#calendarWrap');
  if (!wrap) return;

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const monthNames = ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'];
  const weekdays = ['일','월','화','수','목','금','토'];

  // 이벤트 맵 (day number → [programs])
  const eventMap = {};
  programs.forEach(p => {
    const d = new Date(p.start_at);
    if (d.getFullYear() === year && d.getMonth() === month) {
      const day = d.getDate();
      if (!eventMap[day]) eventMap[day] = [];
      eventMap[day].push(p);
    }
  });

  const today = new Date();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();

  let daysHTML = '';
  // 이전 달 여백
  for (let i = firstDay - 1; i >= 0; i--) {
    daysHTML += `<div class="calendar-day outside">${daysInPrev - i}</div>`;
  }
  // 이번 달
  for (let d = 1; d <= daysInMonth; d++) {
    const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === d;
    const events = eventMap[d];
    let classes = 'calendar-day';
    let dotsHTML = '';
    if (events) {
      classes += ' has-event';
      if (events.length > 1) classes += ' multi';
      // 최대 3개 닷
      const dots = events.slice(0, 3).map(e => 
        `<span class="calendar-event-dot" style="background:${e.accent_color}"></span>`
      ).join('');
      dotsHTML = events.length > 1 
        ? `<span class="calendar-event-dots">${dots}</span>`
        : `<span class="calendar-event-dot" style="background:${events[0].accent_color}"></span>`;
    }
    if (isToday) classes += ' today';
    daysHTML += `<div class="${classes}" ${events ? `data-day="${d}"` : ''}>
      ${d}${dotsHTML}
    </div>`;
  }

  wrap.innerHTML = `
    <div class="calendar-header">
      <button class="calendar-nav-btn" id="calPrev" aria-label="이전 달">${icons.chevronLeft}</button>
      <div class="calendar-title">${year}년 ${monthNames[month]}</div>
      <button class="calendar-nav-btn" id="calNext" aria-label="다음 달">${icons.chevronRight}</button>
    </div>
    <div class="calendar-grid">
      ${weekdays.map(w => `<div class="calendar-weekday">${w}</div>`).join('')}
      ${daysHTML}
    </div>
  `;

  // 네비게이션
  $('#calPrev').addEventListener('click', () => {
    calendarMonth.setMonth(calendarMonth.getMonth() - 1);
    renderCalendar(programs);
  });
  $('#calNext').addEventListener('click', () => {
    calendarMonth.setMonth(calendarMonth.getMonth() + 1);
    renderCalendar(programs);
  });

  // 이벤트 날짜 클릭 → 첫 번째 프로그램 모달
  $$('.calendar-day.has-event[data-day]', wrap).forEach(day => {
    day.addEventListener('click', () => {
      const d = parseInt(day.dataset.day, 10);
      const events = eventMap[d];
      if (events && events[0]) openProgramModal(events[0].id);
    });
  });
}

/* ============================================================
   12. 지도 (MapLibre GL JS)
   ============================================================ */
async function initMap(programs) {
  if (!window.maplibregl) {
    console.warn('MapLibre GL 미로드');
    return;
  }

  const mapEl = $('#map');
  if (!mapEl) return;

  // 서울 중심으로 초기 뷰
  mapInstance = new maplibregl.Map({
    container: 'map',
    style: {
      version: 8,
      sources: {
        'osm': {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors'
        }
      },
      layers: [{ id: 'osm', type: 'raster', source: 'osm' }]
    },
    center: [127.0276, 37.5115], // 강남 중심
    zoom: 11
  });

  mapInstance.addControl(new maplibregl.NavigationControl(), 'top-right');

  mapInstance.on('load', () => {
    programs.forEach(p => {
      const coords = LOCATION_COORDS[p.location];
      if (!coords) return;

      const el = document.createElement('div');
      el.className = 'maplibre-marker';
      el.style.setProperty('--accent', p.accent_color);
      el.innerHTML = p.emoji;

      const popup = new maplibregl.Popup({ offset: 16 }).setHTML(`
        <strong>${escape(p.title)}</strong>
        <span>${formatKST(p.start_at)} · ${escape(p.location)}</span>
      `);

      const marker = new maplibregl.Marker(el)
        .setLngLat(coords)
        .setPopup(popup)
        .addTo(mapInstance);

      // 마커 클릭 → 상세 모달
      el.addEventListener('click', () => {
        // 팝업이 열리는 것을 막지 않음 (기본 동작)
        setTimeout(() => openProgramModal(p.id), 200);
      });
    });
  });
}

/* ============================================================
   13. 페이지: 참가 신청 폼
   ============================================================ */
router.on('/register', async (app) => {
  // 쿼리에서 program_id 추출
  const hash = location.hash.slice(1);
  const qIdx = hash.indexOf('?');
  const params = new URLSearchParams(qIdx >= 0 ? hash.slice(qIdx + 1) : '');
  const preselectedProgram = params.get('program');

  app.innerHTML = `
    <div class="form-page">
      <div class="container">
        <div class="form-card">
          <h1 class="section-title">참가 신청</h1>
          <p class="section-sub">참가하고 싶은 프로그램을 선택하고 신청 정보를 입력하세요.</p>

          <form id="registerForm" novalidate>
            <div class="form-field">
              <label class="form-label" for="program">프로그램 <span class="req">*</span></label>
              <select class="form-select" name="program" id="program">
                <option value="">불러오는 중…</option>
              </select>
              <span class="form-error" data-error="program"></span>
            </div>

            <div class="form-field">
              <label class="form-label" for="name">이름 <span class="req">*</span></label>
              <input class="form-input" type="text" name="name" id="name" placeholder="홍길동">
              <span class="form-error" data-error="name"></span>
            </div>

            <div class="form-field">
              <label class="form-label" for="email">이메일 <span class="req">*</span></label>
              <input class="form-input" type="email" name="email" id="email" placeholder="you@example.com">
              <span class="form-error" data-error="email"></span>
            </div>

            <div class="form-field">
              <label class="form-label" for="phone">전화번호</label>
              <input class="form-input" type="tel" name="phone" id="phone" placeholder="010-0000-0000">
              <span class="form-error" data-error="phone"></span>
            </div>

            <div class="form-field">
              <label class="form-label" for="party_size">참가 인원 <span class="req">*</span></label>
              <input class="form-input" type="number" name="party_size" id="party_size" min="1" max="10" value="1">
              <span class="form-error" data-error="party_size"></span>
            </div>

            <div class="form-field">
              <label class="form-label" for="note">메모</label>
              <textarea class="form-textarea" name="note" id="note" placeholder="추가로 전달할 내용이 있으면 적어주세요."></textarea>
            </div>

            <div class="form-actions">
              <a href="#/" class="btn-secondary">취소</a>
              <button type="submit" class="btn-primary">신청 완료</button>
            </div>
          </form>

          <div id="registerSuccess" style="display:none;"></div>
        </div>
      </div>
    </div>
  `;

  // 프로그램 옵션 로드
  try {
    const programs = await db.getPrograms();
    const select = $('#program');
    select.innerHTML = '<option value="">프로그램을 선택하세요</option>' +
      programs.map(p => `<option value="${p.id}">${escape(p.title)} — ${formatKST(p.start_at)}</option>`).join('');
    if (preselectedProgram) select.value = preselectedProgram;
  } catch (err) {
    $('#program').innerHTML = '<option value="">불러오기 실패</option>';
  }

  // Just Validate로 폼 검증
  if (window.JustValidate) {
    const validator = new JustValidate('#registerForm', {
      errorFieldCssClass: 'form-input-error',
      errorLabelCssClass: 'form-error',
      focusInvalidField: true,
    });

    validator
      .addField('#program', [{ rule: 'required', errorMessage: '프로그램을 선택하세요' }])
      .addField('#name', [
        { rule: 'required', errorMessage: '이름을 입력하세요' },
        { rule: 'minLength', value: 2, errorMessage: '이름은 2자 이상이어야 합니다' }
      ])
      .addField('#email', [
        { rule: 'required', errorMessage: '이메일을 입력하세요' },
        { rule: 'email', errorMessage: '올바른 이메일 형식이 아닙니다' }
      ])
      .addField('#party_size', [
        { rule: 'required', errorMessage: '인원을 입력하세요' },
        { rule: 'integer', errorMessage: '숫자로 입력하세요' },
        { rule: 'minNumber', value: 1, errorMessage: '최소 1명' },
        { rule: 'maxNumber', value: 10, errorMessage: '최대 10명' }
      ])
      .onSuccess(async (event) => {
        event.preventDefault();
        const form = event.target;
        const submitBtn = form.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = '처리 중…';

        try {
          await db.createRegistration({
            program_id: form.program.value,
            name: form.name.value.trim(),
            email: form.email.value.trim(),
            phone: form.phone.value.trim() || null,
            party_size: parseInt(form.party_size.value, 10),
            note: form.note.value.trim() || null
          });
          form.style.display = 'none';
          const success = $('#registerSuccess');
          success.style.display = 'block';
          success.innerHTML = `<div class="form-success">✓ 참가 신청이 완료되었습니다.<br>축제에서 만나요!</div>`;
          toast('참가 신청 완료!');
        } catch (err) {
          toast('신청 실패: ' + (err.message || '다시 시도하세요'));
          submitBtn.disabled = false;
          submitBtn.textContent = '신청 완료';
        }
      });
  }
});

/* ============================================================
   14. 페이지: 문의 폼
   ============================================================ */
router.on('/contact', async (app) => {
  app.innerHTML = `
    <div class="form-page">
      <div class="container">
        <div class="form-card">
          <h1 class="section-title">문의하기</h1>
          <p class="section-sub">축제에 관한 질문이나 제안을 보내주세요.</p>

          <form id="contactForm" novalidate>
            <div class="form-field">
              <label class="form-label" for="cname">이름 <span class="req">*</span></label>
              <input class="form-input" type="text" name="name" id="cname" placeholder="홍길동">
              <span class="form-error" data-error="cname"></span>
            </div>

            <div class="form-field">
              <label class="form-label" for="cemail">이메일 <span class="req">*</span></label>
              <input class="form-input" type="email" name="email" id="cemail" placeholder="you@example.com">
              <span class="form-error" data-error="cemail"></span>
            </div>

            <div class="form-field">
              <label class="form-label" for="csubject">제목 <span class="req">*</span></label>
              <input class="form-input" type="text" name="subject" id="csubject" placeholder="문의 제목">
              <span class="form-error" data-error="csubject"></span>
            </div>

            <div class="form-field">
              <label class="form-label" for="cmessage">내용 <span class="req">*</span></label>
              <textarea class="form-textarea" name="message" id="cmessage" placeholder="문의 내용을 자세히 적어주세요."></textarea>
              <span class="form-error" data-error="cmessage"></span>
            </div>

            <div class="form-actions">
              <a href="#/" class="btn-secondary">취소</a>
              <button type="submit" class="btn-primary">보내기</button>
            </div>
          </form>

          <div id="contactSuccess" style="display:none;"></div>
        </div>
      </div>
    </div>
  `;

  if (window.JustValidate) {
    const validator = new JustValidate('#contactForm', {
      errorFieldCssClass: 'form-input-error',
      errorLabelCssClass: 'form-error',
      focusInvalidField: true,
    });

    validator
      .addField('#cname', [
        { rule: 'required', errorMessage: '이름을 입력하세요' },
        { rule: 'minLength', value: 2, errorMessage: '이름은 2자 이상' }
      ])
      .addField('#cemail', [
        { rule: 'required', errorMessage: '이메일을 입력하세요' },
        { rule: 'email', errorMessage: '올바른 이메일 형식이 아닙니다' }
      ])
      .addField('#csubject', [
        { rule: 'required', errorMessage: '제목을 입력하세요' },
        { rule: 'minLength', value: 3, errorMessage: '제목은 3자 이상' }
      ])
      .addField('#cmessage', [
        { rule: 'required', errorMessage: '내용을 입력하세요' },
        { rule: 'minLength', value: 10, errorMessage: '내용은 10자 이상' }
      ])
      .onSuccess(async (event) => {
        event.preventDefault();
        const form = event.target;
        const submitBtn = form.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = '전송 중…';

        try {
          await db.createContact({
            name: form.name.value.trim(),
            email: form.email.value.trim(),
            subject: form.subject.value.trim(),
            message: form.message.value.trim()
          });
          form.style.display = 'none';
          const success = $('#contactSuccess');
          success.style.display = 'block';
          success.innerHTML = `<div class="form-success">✓ 문의가 전송되었습니다.<br>빠른 시일 내에 답변드리겠습니다.</div>`;
          toast('문의 전송 완료!');
        } catch (err) {
          toast('전송 실패: ' + (err.message || '다시 시도하세요'));
          submitBtn.disabled = false;
          submitBtn.textContent = '보내기';
        }
      });
  }
});

/* ============================================================
   15. 페이지: 관리자 대시보드
   ============================================================ */
router.on('/admin', async (app) => {
  // localStorage에서 토큰 불러오기
  let adminToken = localStorage.getItem('admin_token') || '';

  if (!adminToken) {
    app.innerHTML = `
      <div class="form-page">
        <div class="container">
          <div class="form-card">
            <h1 class="section-title">관리자 로그인</h1>
            <p class="section-sub">관리자 토큰을 입력하세요.</p>
            <form id="adminLoginForm">
              <div class="form-field">
                <label class="form-label" for="adminToken">관리자 토큰</label>
                <input class="form-input" type="password" id="adminToken" placeholder="토큰 입력">
              </div>
              <div class="form-actions">
                <a href="#/" class="btn-secondary">취소</a>
                <button type="submit" class="btn-primary">로그인</button>
              </div>
            </form>
            <div id="loginError" style="display:none;margin-top:1rem;color:var(--accent-red);font-size:14px;"></div>
          </div>
        </div>
      </div>
    `;
    $('#adminLoginForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const token = $('#adminToken').value.trim();
      if (!token) return;
      localStorage.setItem('admin_token', token);
      location.hash = '/admin';
      // 페이지 새로고침으로 재렌더링
      location.reload();
    });
    return;
  }

  // 관리자 대시보드 렌더링
  app.innerHTML = `
    <div class="form-page">
      <div class="container">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2rem;">
          <h1 class="section-title" style="margin:0;">관리자 대시보드</h1>
          <button class="btn-secondary" id="adminLogout" style="padding:8px 16px;font-size:14px;">로그아웃</button>
        </div>

        <div id="adminContent">
          <p class="loading">데이터를 불러오는 중…</p>
        </div>
      </div>
    </div>
  `;

  $('#adminLogout').addEventListener('click', () => {
    localStorage.removeItem('admin_token');
    location.hash = '/';
  });

  // 관리자 데이터 로드
  const headers = { 'Authorization': 'Bearer ' + adminToken };
  try {
    const [statsRes, regsRes, contactsRes] = await Promise.all([
      fetch(`${BACKEND_URL}/api/admin/stats`, { headers }).then(r => r.json()),
      fetch(`${BACKEND_URL}/api/admin/registrations`, { headers }).then(r => r.json()),
      fetch(`${BACKEND_URL}/api/admin/contacts`, { headers }).then(r => r.json())
    ]);

    // 에러 체크
    if (statsRes.error) {
      $('#adminContent').innerHTML = `
        <div class="form-success" style="background:rgba(224,62,62,0.08);border-color:rgba(224,62,62,0.2);color:var(--accent-red);">
          ⚠ ${escape(statsRes.message || statsRes.error)}
          <br><br>
          <a href="#/" class="btn-secondary" style="font-size:14px;">홈으로</a>
        </div>`;
      return;
    }

    renderAdminDashboard(statsRes, regsRes, contactsRes, adminToken);
  } catch (err) {
    $('#adminContent').innerHTML = `<p class="loading">백엔드 연결 실패: ${escape(err.message)}</p>`;
  }
});

function renderAdminDashboard(stats, regs, contacts, token) {
  const container = $('#adminContent');
  const regByStatus = stats.registrations_by_status || {};

  container.innerHTML = `
    <!-- 통계 카드 -->
    <div class="modal-stats" style="margin-bottom:2rem;">
      <div class="modal-stat">
        <div class="modal-stat-label">총 참가 신청</div>
        <div class="modal-stat-value">${stats.totals?.registrations || 0}</div>
      </div>
      <div class="modal-stat">
        <div class="modal-stat-label">총 문의</div>
        <div class="modal-stat-value">${stats.totals?.contacts || 0}</div>
      </div>
      <div class="modal-stat">
        <div class="modal-stat-label">총 클릭수</div>
        <div class="modal-stat-value">${stats.totals?.clicks || 0}</div>
      </div>
      <div class="modal-stat">
        <div class="modal-stat-label">오늘 신청</div>
        <div class="modal-stat-value">${stats.today?.registrations || 0}</div>
      </div>
    </div>

    <!-- 참가 신청 목록 -->
    <div style="background:var(--surface);border:1px solid var(--hairline);border-radius:var(--r-xl);padding:var(--s-lg);margin-bottom:var(--s-lg);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--s-md);">
        <h3 style="font-size:18px;font-weight:700;">참가 신청 (${regs.count || 0})</h3>
        <a href="${BACKEND_URL}/api/admin/registrations.csv" 
           download 
           style="font-size:14px;color:var(--primary);font-weight:500;text-decoration:none;"
           onclick="return confirmDownload('${token}')">
          CSV 다운로드 ↓
        </a>
      </div>
      ${(regs.registrations || []).length === 0 
        ? '<p style="color:var(--ink-muted);padding:1rem 0;">아직 참가 신청이 없습니다.</p>'
        : '<div style="overflow-x:auto;"><table style="width:100%;font-size:14px;border-collapse:collapse;">' +
          '<thead><tr style="border-bottom:2px solid var(--hairline);">' +
          '<th style="padding:8px;text-align:left;">이름</th>' +
          '<th style="padding:8px;text-align:left;">이메일</th>' +
          '<th style="padding:8px;text-align:left;">프로그램</th>' +
          '<th style="padding:8px;text-align:center;">인원</th>' +
          '<th style="padding:8px;text-align:center;">상태</th>' +
          '<th style="padding:8px;text-align:left;">신청일</th>' +
          '</tr></thead><tbody>' +
          regs.registrations.map(r => `
            <tr style="border-bottom:1px solid var(--hairline);">
              <td style="padding:8px;">${escape(r.name)}</td>
              <td style="padding:8px;">${escape(r.email)}</td>
              <td style="padding:8px;">${r.programs ? r.programs.title : '-'}</td>
              <td style="padding:8px;text-align:center;">${r.party_size}</td>
              <td style="padding:8px;text-align:center;">
                <select onchange="updateRegStatus('${r.id}', this.value, '${token}')" 
                        style="font-size:12px;padding:2px 6px;border:1px solid var(--hairline);border-radius:4px;">
                  <option value="pending" ${r.status === 'pending' ? 'selected' : ''}>대기</option>
                  <option value="confirmed" ${r.status === 'confirmed' ? 'selected' : ''}>확정</option>
                  <option value="cancelled" ${r.status === 'cancelled' ? 'selected' : ''}>취소</option>
                </select>
              </td>
              <td style="padding:8px;font-size:12px;color:var(--ink-faint);">${new Date(r.created_at).toLocaleString('ko-KR')}</td>
            </tr>
          `).join('') +
          '</tbody></table></div>'
      }
    </div>

    <!-- 문의 목록 -->
    <div style="background:var(--surface);border:1px solid var(--hairline);border-radius:var(--r-xl);padding:var(--s-lg);">
      <h3 style="font-size:18px;font-weight:700;margin-bottom:var(--s-md);">문의 (${contacts.count || 0})</h3>
      ${(contacts.contacts || []).length === 0
        ? '<p style="color:var(--ink-muted);padding:1rem 0;">아직 문의가 없습니다.</p>'
        : contacts.contacts.map(c => `
          <div style="padding:var(--s-md);border:1px solid var(--hairline);border-radius:var(--r-md);margin-bottom:var(--s-sm);">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
              <strong>${escape(c.subject)}</strong>
              <select onchange="updateContactStatus('${c.id}', this.value, '${token}')"
                      style="font-size:12px;padding:2px 6px;border:1px solid var(--hairline);border-radius:4px;">
                <option value="open" ${c.status === 'open' ? 'selected' : ''}>열림</option>
                <option value="replied" ${c.status === 'replied' ? 'selected' : ''}>답변함</option>
                <option value="closed" ${c.status === 'closed' ? 'selected' : ''}>종료</option>
              </select>
            </div>
            <div style="font-size:13px;color:var(--ink-muted);margin-bottom:4px;">
              ${escape(c.name)} · ${escape(c.email)} · ${new Date(c.created_at).toLocaleString('ko-KR')}
            </div>
            <p style="font-size:14px;color:var(--ink-secondary);">${escape(c.message)}</p>
          </div>
        `).join('')
      }
    </div>
  `;
}

// 전역 함수 (인라인 이벤트용)
window.updateRegStatus = async (id, status, token) => {
  try {
    const res = await fetch(`${BACKEND_URL}/api/admin/registrations/${id}`, {
      method: 'PATCH',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status })
    });
    const data = await res.json();
    if (data.error) {
      alert('실패: ' + data.message);
    } else {
      toast('상태가 변경되었습니다');
    }
  } catch (e) {
    alert('오류: ' + e.message);
  }
};

window.updateContactStatus = async (id, status, token) => {
  try {
    const res = await fetch(`${BACKEND_URL}/api/admin/contacts/${id}`, {
      method: 'PATCH',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status })
    });
    const data = await res.json();
    if (data.error) {
      alert('실패: ' + data.message);
    } else {
      toast('상태가 변경되었습니다');
    }
  } catch (e) {
    alert('오류: ' + e.message);
  }
};

window.confirmDownload = (token) => {
  // fetch로 인증 헤더와 함께 다운로드
  fetch(`${BACKEND_URL}/api/admin/registrations.csv`, {
    headers: { 'Authorization': 'Bearer ' + token }
  }).then(r => r.blob()).then(blob => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'registrations.csv';
    a.click();
    URL.revokeObjectURL(url);
  }).catch(e => alert('다운로드 실패: ' + e.message));
  return false; // 기본 링크 동작 방지
};

/* ============================================================
   16. GSAP 스크롤 애니메이션
   ============================================================ */
function initScrollAnimations() {
  if (!window.gsap || !window.ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);

  // 히어로 진입 (페이지 로드 시)
  gsap.from('.hero-content > *', {
    opacity: 0,
    y: 30,
    duration: 0.8,
    stagger: 0.12,
    ease: 'power3.out'
  });

  // 섹션 헤더
  gsap.utils.toArray('.section-head').forEach(head => {
    gsap.from(head, {
      opacity: 0,
      y: 40,
      duration: 0.7,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: head,
        start: 'top 85%',
        toggleActions: 'play none none none'
      }
    });
  });

  // 카드들 순차 등장
  gsap.from('.card', {
    opacity: 0,
    y: 50,
    duration: 0.6,
    stagger: 0.1,
    ease: 'power3.out',
    scrollTrigger: {
      trigger: '.cards',
      start: 'top 80%',
      toggleActions: 'play none none none'
    }
  });

  // 캘린더
  gsap.from('.calendar-wrap', {
    opacity: 0,
    y: 40,
    duration: 0.7,
    ease: 'power3.out',
    scrollTrigger: {
      trigger: '.calendar-wrap',
      start: 'top 85%',
      toggleActions: 'play none none none'
    }
  });

  // 지도
  gsap.from('.map-wrap', {
    opacity: 0,
    y: 40,
    duration: 0.7,
    ease: 'power3.out',
    scrollTrigger: {
      trigger: '.map-wrap',
      start: 'top 85%',
      toggleActions: 'play none none none'
    }
  });
}

/* ============================================================
   16. 모바일 메뉴
   ============================================================ */
function initMobileMenu() {
  const toggle = $('#menuToggle');
  const menu = $('#menu');
  if (!toggle || !menu) return;
  toggle.addEventListener('click', () => menu.classList.toggle('open'));
}

/* ============================================================
   17. 초기화
   ============================================================ */
function init() {
  initMobileMenu();
  router.init();
  router.render();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

})();
