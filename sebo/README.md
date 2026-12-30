# 세보 신규입사자 서류 (sebo)

세보 신규입사자용 **모바일 제출 페이지**와 **관리자 페이지**입니다.
한양 신규입사자 서류 사이트(`onboarding/`)와 화면·기능·규칙은 같지만, **취합·DB·파일·인증이 완전히 분리**되어
한양·중원 자료와 섞이지 않습니다 (2026-12-16).

- 제출: `https://bakseoha27.github.io/Hanyang_pcw/sebo/`
- 관리자: `https://bakseoha27.github.io/Hanyang_pcw/sebo/admin.html`

## 한양(onboarding/)과 나뉘어 있는 것

| 구분 | 한양 | 세보 |
|---|---|---|
| 제출 테이블 | `onboarding_submissions` | **`sebo_submissions`** |
| 문자 인증 테이블 | `onboarding_otps` | **`sebo_otps`** |
| 관리자 명단 | `onboarding_admins` | **`sebo_admins`** (한양과 같은 관리자 명단) |
| 업체 목록 | `onboarding_vendors` | **`sebo_vendors`** (처음엔 비어 있음) |
| 파일 버킷 | `onboarding-docs` | **`sebo-docs`** (비공개 · 파일당 25MB) |
| Edge Function | `onboarding-otp` · `onboarding-admin` | **`sebo-otp`** · **`sebo-admin`** |
| 단가 동기화 트리거 | `trg_sync_onboarding_wage` (앱 `workers`) | **없음** (한양 앱 전용) |
| 24시간 관리자 토큰 서명 | `ob-admin-session-v1` | `sebo-admin-session-v1` |
| 브라우저 저장 키 | `ob_admin_session_v2` · `ob_otp_v1` | `sebo_admin_session_v2` · `sebo_otp_v1` |

- 한양 관리자 토큰으로 `sebo-admin`을 부를 수 없고, 세보 토큰으로 `onboarding-admin`을 부를 수 없습니다(401).
- 한양 `workers` 테이블은 읽지 않습니다 → 관리자 상단 **홍채등록일 지남 · 앱 미가입** 알림은 세보에서 항상 0명(숨김)입니다.
  (세보와 연결된 사내 앱 명단이 아직 없기 때문입니다.)

## 한양과 똑같이 둔 것

- 관리자 인증은 DB 화이트리스트(`sebo_admins`, 이름·전화번호)와 공통 관리자 암호(`app_secrets.admin_passcode`, Edge Function 에서만 대조)로 동작합니다(24시간 자동 로그인)
- 게스트 모드는 Supabase Secret `GUEST_PASSCODE` 로만 확인합니다(암호 원문은 저장소에 두지 않습니다)
- 제출 폼 규칙 전체 — 문자 본인인증, 게스트 모드, 용접사 추가서류, 검진 D2·1년 판별, HEIC 변환,
  경력증명서 자동 계산, 단가로 직종 자동 분류, 본인 수정(재제출) 이력
- 관리자 탭 7개(진행중·취합완료·🎓 교육·보류·확정·퇴사·전체), 상태·단가 인라인 수정, ZIP(사람별/종류별),
  엑셀 취합(`확정 (2)` 시트 1:1), P5 PH1 명단 엑셀, 세보교육일자 클릭 수정
  (홍채등록일자·퇴사일자 칸은 2026-12-30부터 세보 관리자 화면에서 숨김 — 아래 참고)
- 솔라피 문자 발송(같은 고정 IP 프록시 · 하루 한도 공유)

## 세보에서 달라진 표기

- 화면 제목: `세보 신규입사자 서류 제출` · `세보 서류관리`
- `한양교육일자` → `세보교육일자` (DB 컬럼은 그대로 `hire_date`)
- 내려받는 파일 이름 앞에 `세보_` — `세보_신규입사자_서류취합_YYYYMMDD.xlsx`,
  `세보_신규입사자_서류_YYYYMMDD.zip`, `세보_신규입사자_서류_종류별_YYYYMMDD.zip`
- 예시 이름은 `홍길동` (실제 인물 이름 없음)

## 세보에만 있는 것 — 비상연락망 (2026-12-28)

- 제출 폼 `1. 기본 정보`에 **비상연락망(번호)** + **관계** 칸 (둘 다 필수 · 번호는 하이픈 자동 · 관계 20자까지)
- DB `sebo_submissions.emergency_phone` · `emergency_relation` (한양 `onboarding_submissions`에는 없다)
- 관리자 상세 보기·기본 정보 수정에서 보고 고침 · 본인 수정 이력에 `비상연락망: 010-1234-5678 → 010-9876-5432` 남음
- 관리자 **[+ 신규자 직접 추가]** 창에도 비상연락망·관계 칸 (직접 추가는 비워 둘 수 있고 빈 값은 NULL 저장 · 값이 있으면 번호 하이픈 자동·10자리 미만 거절, 관계 20자)
- 엑셀 취합(`확정 (2)` A~T)은 원본 양식 그대로 — 비상연락망 열이 없어 열을 더하지 않는다
- 2026-12-28 이전 제출분은 두 칸이 비어 있다 (관리자 상세에서 채울 수 있음)

## 사진 첨부 보강 — v23 (2026-12-29)

"세보 서류 사진이 안 들어간다"는 제보로 제출 폼(`js/submit.v23.js`)을 보강했습니다.

- **file.type 이 빈 문자열·`application/octet-stream` 으로 오는 사진**도 확장자(jpg·jpeg·jfif·png·webp·gif·bmp·avif·heic·heif)로 사진인지 알아봅니다
  (카카오톡 인앱·일부 안드로이드 파일 선택기에서 생기던 "사진 또는 PDF 파일만 올릴 수 있어요" 차단 해소)
- **아이폰 HEIC/HEIF 사진**: 브라우저가 `<img>` 로 못 여는 경우(크롬·안드로이드·인앱 웹뷰) 그때만 `vendor/heic2any.min.js`(heic2any 0.0.4 · MIT · libheif wasm)를 불러와 JPG 로 바꿔 저장합니다.
  사파리처럼 HEIC 를 바로 여는 브라우저는 기존처럼 바로 JPG 로 바꿉니다.
- **증명사진(photo) 칸**도 다른 칸과 같이 HEIC 변환·오류 안내를 하도록 맞췄습니다 (예전에는 HEIC 에서 "사진을 읽지 못했어요"만 떴음)
- 미리보기 썸네일은 변환된 JPG(blob)를 사용합니다 (HEIC 원본은 브라우저가 못 그림)
- 한양(`onboarding/`·`submit.v21.js`)·중원은 바뀌지 않았습니다.
- `vendor/heic2any.min.js` 출처: https://github.com/alexcorvi/heic2any (MIT) — 같은 폴더 `heic2any.NOTICE.txt` 참고

## 관리자 화면 — 홍채등록일자 · 퇴사일자 숨김 (2026-12-30 · admin v28)

서하 님 요청("세보꺼 관리자 칸은 홍채등록일자랑 퇴사일자 안보이게해줘")으로 **세보 관리자 페이지에서만**
`홍채등록일자` · `퇴사일자` 입력/표시 칸을 숨겼습니다.

- 숨긴 곳: 목록 표의 두 열 · 정렬/날짜 검색 선택지 · 상세 보기의 값과 기본 정보 수정 칸 · **[+ 신규자 직접 추가]** 창의 두 날짜 칸
- **DB 값은 그대로 보존** — 상세에서 다른 항목을 저장해도 `iris_date` · `resign_date` 는 바뀌지 않습니다(서버 `update_meta` 는 보낸 항목만 수정)
- **엑셀은 그대로** — `확정 (2)` A~T 20열 · P5 PH1 명단 엑셀의 날짜 열·서식은 손대지 않았습니다
- 퇴사 처리(상태 → 퇴사 · [퇴사] 탭 · 일괄 퇴사 처리)는 그대로 동작합니다(서버가 `resign_date` 를 오늘로 기록)
- 한양 관리자(`onboarding/`) · 중원(`jungwon/`) · Edge Function · DB 스키마는 변경 없음
- `admin.html` 이 `js/admin.v29.js`(← `admin.v27.js` · v28 은 날짜 칸 숨김)를 불러옵니다

## 관리자 업체(팀) 선택지 — 주영환팀 · 강덕환팀 (2026-12-30 · admin v29)

서하 님 요청("세보는 업체(외주 태림 건우) 선택하는거 주영환팀 강덕환팀으로 선택되게해줭")으로
세보 관리자 페이지의 업체 선택지를 **`주영환팀`** · **`강덕환팀`** 으로 바꿨습니다.

- 반영한 곳: [전체] 탭 업체 필터 칩 · 목록 이름 앞 업체 배지 드롭다운 · 상세 보기 업체구분 · 기본 정보 수정 · [+ 신규자 직접 추가] 창 업체 선택
- 기존에 하드코딩돼 있던 `외주` 선택지는 뺐고, 기본 선택지로 `주영환팀` · `강덕환팀` 이 항상 나옵니다
  (관리자가 [+ 업체 추가]로 추가한 업체가 있으면 함께 나옵니다)
- **예전 DB 값은 그대로 둡니다** — 이미 `outsource_company` 에 다른 값(`외주` · `건우` 등)이 저장된 행은
  그 값을 바꾸지 않고 표시하며, 드롭다운에도 그 사람의 현재 값을 하나 더 보여 줍니다
- **세보 제출 폼에는 업체(팀) 선택 칸이 원래 없습니다** (업체는 관리자만 지정 — 제출 폼 변경 없음)
- Edge Function(`sebo-otp` · `sebo-admin`)에는 업체 이름 허용 목록 검증이 없습니다(`cleanVendor` 는 공백 정리만, `add_vendor` 는 한글·영문·숫자 20자 허용) → 재배포 없음
- 엑셀 양식(`확정 (2)` A~T 20열 · P5 PH1 명단)은 그대로입니다

## 배포

```bash
# 프론트엔드 (이 폴더를 그대로 푸시)
cd work/gh-hanyang-pcw && git add sebo && git commit -m "..." && git push

# 엣지 함수
python3 projects/onboarding-portal/deploy_fn.py sebo-otp work/sebo-build/sebo-otp.ts
python3 projects/onboarding-portal/deploy_fn.py sebo-admin work/sebo-build/sebo-admin.ts
```

DB·버킷·트리거 정의: `projects/onboarding-portal/supabase-sebo.sql` (여러 번 실행해도 안전).

관리자를 추가하려면 `sebo_admins` 에 넣습니다.

```sql
insert into public.sebo_admins (name, phone) values ('이름', '010-0000-0000');
```
