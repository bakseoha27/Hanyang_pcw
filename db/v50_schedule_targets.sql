-- ------------------------------------------------------------
-- v50 (2026-12-07) — 일정 대상자 태그 + 당사자 알림
--   · 관리자·팀장이 일정을 등록할 때 '누구 일정인지' 대상자를 고른다 (1명 ~ 여러 명)
--   · 대상자가 있으면 일정을 저장할 때 그 사람들에게만 FCM 푸시가 간다
--     (기존 leaves · early_leaves 트리거는 손대지 않는다 — 일정은 별도 트리거)
--   · target_ids 가 비어 있으면(전체 일정) 알림을 보내지 않는다
-- ------------------------------------------------------------
alter table public.schedules add column if not exists target_ids jsonb not null default '[]'::jsonb;
alter table public.schedules add column if not exists target_names jsonb not null default '[]'::jsonb;

comment on column public.schedules.target_ids is
  '일정 대상자 workers.id 배열 (v50) — 비어 있으면 전체 일정';
comment on column public.schedules.target_names is
  '일정 대상자 이름 스냅샷 (v50) — 화면 표시용';

-- ------------------------------------------------------------
-- 일정 대상자 푸시 트리거 (pg_net → notify-schedule)
--   · 공유 비밀은 Vault 의 push_webhook_secret (leaves 알림과 같은 값)
--   · INSERT, 또는 대상자·날짜·시간이 바뀐 UPDATE 에서만 호출
-- ------------------------------------------------------------
create or replace function public.push_notify_schedule() returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  v_secret text;
  v_body jsonb;
begin
  begin
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_webhook_secret';
  exception when others then
    v_secret := null;
  end;
  if v_secret is null or v_secret = '' then
    return NEW;
  end if;
  if coalesce(jsonb_array_length(NEW.target_ids), 0) = 0 then
    return NEW;                      -- 전체 일정은 알림 없음
  end if;

  v_body := jsonb_build_object('type', 'schedule', 'record', to_jsonb(NEW));

  perform net.http_post(
    url := 'https://vmsqlnmetmxpgrjnhmml.supabase.co/functions/v1/notify-schedule',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := v_body,
    timeout_milliseconds := 5000
  );
  return NEW;
exception when others then
  return NEW;
end;
$$;

drop trigger if exists trg_push_schedule on public.schedules;
create trigger trg_push_schedule
  after insert or update of target_ids, sched_date, time_text on public.schedules
  for each row execute function public.push_notify_schedule();

-- 확인용 (읽기)
-- select id, sched_date, title, target_ids, target_names from public.schedules order by sched_date desc limit 10;
