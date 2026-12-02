-- pcw-site-v41 (2026-12-02) · 자료실 분류 이름 변경(꾹 누르기) · 분류 추가
-- 적용 완료 (2026-12-02). 다시 돌려도 안전합니다. 기존 데이터(site_resources)는 건드리지 않습니다.

create table if not exists public.resource_categories (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,                 -- site_resources.category 에 저장되는 값 (이름을 바꿔도 key 는 그대로)
  label text not null,                      -- 화면에 보이는 분류 이름 (도면 · 기타정보 · 안내 …)
  icon text not null default '📁',
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);
comment on table public.resource_categories is
  '기술인·팀장·관리자 자료실 분류 — 이름 · 아이콘 · 순서 (2026-12-02 v41)';

alter table public.resource_categories enable row level security;
drop policy if exists app_all on public.resource_categories;
create policy app_all on public.resource_categories for all to anon, authenticated
  using (true) with check (true);

-- 기본 3종 (이미 있으면 그대로 둔다 — 이름을 바꿔 둔 값이 덮이지 않게)
insert into public.resource_categories (key, label, icon, sort_order) values
  ('drawing', '도면', '📐', 1),
  ('info', '기타정보', '📄', 2),
  ('guide', '안내', '📌', 3)
on conflict (key) do nothing;
