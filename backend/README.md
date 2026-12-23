# festival-2026-backend

빛과 색의 축제 2026 — Express 백엔드 API. 프론트엔드(GitHub Pages)는 Supabase를 직접 호출하고, 이 백엔드는 **관리자 기능·집계 분석·서버사이드 속도제한**을 추가로 제공합니다.

## 엔드포인트

### 공개
| Method | Path | 설명 |
|--------|------|------|
| GET | `/api/health` | 헬스체크 (Render가 사용) |
| GET | `/api/programs` | 전체 프로그램 + 클릭수 |
| GET | `/api/programs/:slug` | 단일 프로그램 |
| POST | `/api/programs/:id/click` | 클릭 증분 (IP당 분당 10회 제한) |
| GET | `/api/analytics` | 집계 통계 + 인기 프로그램 TOP 3 |

### 관리자 (Bearer ADMIN_TOKEN 필요)
| Method | Path | 설명 |
|--------|------|------|
| GET | `/api/admin/registrations` | 등록 목록 (?status=, ?program_id=) |
| GET | `/api/admin/registrations/:id` | 단일 등록 |
| PATCH | `/api/admin/registrations/:id` | 상태 변경 {status: pending\|confirmed\|cancelled} |
| GET | `/api/admin/registrations.csv` | CSV 내보내기 |
| GET | `/api/admin/contacts` | 문의 목록 (?status=) |
| PATCH | `/api/admin/contacts/:id` | 상태 변경 {status: open\|replied\|closed} |
| GET | `/api/admin/stats` | 대시보드 통계 |

## 환경 변수

| 변수 | 필수 | 설명 |
|------|------|------|
| `SUPABASE_URL` | ✓ | Supabase 프로젝트 URL |
| `SUPABASE_ANON_KEY` | ✓ | 공개 키 |
| `SUPABASE_SERVICE_KEY` | 관리자 | service_role 키 (RLS 우회). Supabase Dashboard → Settings → API |
| `ADMIN_TOKEN` | 관리자 | 관리자 API 인증용 Bearer 토큰 |
| `CORS_ORIGIN` | | 허용 오리진 (콤마 구분). 기본 `*` |
| `PORT` | | 기본 3001 (Render가 자동 설정) |

## 로컬 실행
```bash
cd backend
cp .env.example .env
npm install
npm start
```
