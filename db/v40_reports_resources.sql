-- pcw-site-v40 (2026-12-02) · 작업일보 작성자 수정 + 자료실
-- 적용 완료 (2026-12-02). 다시 돌려도 안전합니다. 기존 데이터는 건드리지 않습니다.

alter table public.daily_reports add column if not exists author_id uuid;
alter table public.daily_reports add column if not exists updated_at timestamptz;
alter table public.daily_reports add column if not exists updated_by text;
comment on column public.daily_reports.author_id is
  '작업일보를 쓴 기술인 id (workers.id) — 본인 수정 권한 판별 (2026-12-02 v40)';
comment on column public.daily_reports.updated_at is '마지막 수정 시각 (2026-12-02 v40)';
comment on column public.daily_reports.updated_by is '마지막 수정한 사람 이름 (2026-12-02 v40)';

create table if not exists public.site_resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'info',   -- drawing | info | guide
  description text,
  file_name text,
  file_url text,
  storage_path text,
  file_type text,
  file_size bigint,
  uploaded_by text,
  created_at timestamptz not null default now()
);
comment on table public.site_resources is
  '기술인 자료실 — 도면 · 기타정보 · 안내 (파일은 site-resources 버킷, 2026-12-02 v40)';

alter table public.site_resources enable row level security;
drop policy if exists app_all on public.site_resources;
create policy app_all on public.site_resources for all to anon, authenticated
  using (true) with check (true);

insert into storage.buckets (id, name, public, file_size_limit)
values ('site-resources', 'site-resources', true, 52428800)
on conflict (id) do update set public = true, file_size_limit = 52428800;

drop policy if exists "site-resources read" on storage.objects;
create policy "site-resources read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'site-resources');
drop policy if exists "site-resources insert" on storage.objects;
create policy "site-resources insert" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'site-resources');
drop policy if exists "site-resources update" on storage.objects;
create policy "site-resources update" on storage.objects for update to anon, authenticated
  using (bucket_id = 'site-resources') with check (bucket_id = 'site-resources');
drop policy if exists "site-resources delete" on storage.objects;
create policy "site-resources delete" on storage.objects for delete to anon, authenticated
  using (bucket_id = 'site-resources');
