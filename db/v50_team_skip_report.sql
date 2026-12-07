-- ------------------------------------------------------------
-- v50 (2026-12-07) — 작업일보 제출 제외 조
--   관리자가 [팀·조] · [작업일보함]에서 조별로 '작업일보 제출 제외'를 켜고 끈다.
--   제외된 조는 [작업일보함]의 제출/미제출 집계 · 전체 취합 · 기술인 작업일보 탭에서
--   '미제출'로 잡히지 않는다. (기존 daily_reports 행은 그대로 둔다)
-- ------------------------------------------------------------
alter table public.teams
  add column if not exists skip_daily_report boolean not null default false;

comment on column public.teams.skip_daily_report is
  '작업일보 제출 제외 조 여부 (v50) — true 면 제출·미제출 집계·전체 취합에서 빠진다';

-- 앱은 anon(publishable) 키로 REST 를 쓴다. 다른 테이블과 같은 전체 CRUD 정책을 그대로 쓴다.
-- (teams 의 app_all 정책이 이미 있으면 새 컬럼도 같은 권한으로 읽고 쓸 수 있다 — 추가 정책 불필요)

-- 확인용 (읽기)
-- select id, name, skip_daily_report from public.teams order by created_at;
