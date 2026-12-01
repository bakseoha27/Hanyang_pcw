-- pcw-site-v33 (2026-12-01) · 근태 work_type 에 'edu'(교육중) 추가
-- 교육중 행은 출퇴근 없이(체크인·체크아웃 NULL) gongsu 0 으로 저장합니다.
-- 적용 완료 (2026-12-01). 다시 돌려도 안전합니다.

alter table public.attendance drop constraint if exists attendance_work_type_chk;
alter table public.attendance add constraint attendance_work_type_chk
  check (work_type is null or work_type in ('support', 'shop', 'edu'));

comment on column public.attendance.work_type is
  '근무 유형 — null/일반 근무, support=지원, shop=외부샵장, edu=교육중 (교육중은 현장 출근·공수 없음 · 총원·출력·미출근에서 제외)';
