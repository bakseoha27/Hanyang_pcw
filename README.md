# 한양 pcw팀 — 현장 앱 (GitHub Pages + 안드로이드 APK)

한양이엔지(주) PCW 현장에서 쓰는 웹앱입니다. 휴대폰에서는 **안드로이드 앱(APK)** 또는 **홈 화면에 추가한 웹앱**으로 사용합니다.

| 항목 | 주소 |
|---|---|
| 웹앱 | https://bakseoha27.github.io/Hanyang_pcw/ |
| 설치 안내(다운로드) 페이지 | https://bakseoha27.github.io/Hanyang_pcw/download/ |
| 최신 APK (항상 같은 주소) | https://github.com/bakseoha27/Hanyang_pcw/releases/latest/download/hanyang-pcw.apk |

## 구조

```
/                     웹앱 (index.html · style.css · js/ · manifest.json · sw.js · 아이콘)
/download/            설치 안내 페이지 — 안드로이드 자동 다운로드 / 아이폰 웹앱 안내
/android/             안드로이드 WebView 껍데기 앱 (Gradle 프로젝트)
/.github/workflows/   APK 자동 빌드·배포 (build-apk.yml)
```

## 자동 업데이트 방식

- 앱은 `https://bakseoha27.github.io/Hanyang_pcw/` 를 WebView 로 열기만 합니다.
- 그래서 **웹앱 파일만 고쳐서 push 하면** 현장 인원은 앱을 다시 설치하지 않아도 다음에 열 때 새 화면이 뜹니다.
  (서비스워커 `sw.js` 가 화면은 네트워크 우선으로 받아 옵니다.)
- APK 를 새로 받는 경우는 **껍데기 앱 자체가 바뀌었을 때**(권한·다운로드 처리 등)뿐입니다.

## 웹앱 수정해서 올리기

`projects/site-manager/web/` 에서 고친 뒤 이 저장소 루트로 복사하고 push 하면 끝입니다. (APK 빌드는 필요 없음)

```bash
cp index.html style.css manifest.json sw.js icon.svg icon-192.png icon-512.png .
cp js/*.js js/
git add -A && git commit -m "웹앱 수정" && git push
```

## APK 다시 빌드하기

`android/` 안의 파일이 바뀌면 APK 를 새로 만들어 `latest` 릴리스의 `hanyang-pcw.apk` 를 바꿉니다.

**지금은 로컬 빌드로 올립니다** (자동 빌드 워크플로 `.github/workflows/build-apk.yml` 은 저장소에 아직 올라가 있지 않습니다 — GitHub 앱에 `workflows` 권한이 없어 push 가 거절됨).

```bash
cd android
JAVA_HOME=<JDK17> ./gradlew --no-daemon assembleRelease
<Sdk>/build-tools/34.0.0/apksigner verify --print-certs app/build/outputs/apk/release/app-release.apk
cp app/build/outputs/apk/release/app-release.apk ../dist/hanyang-pcw.apk
gh release upload latest dist/hanyang-pcw.apk --clobber
```

- 서명 키: `android/keystore/hanyang-pcw.jks` (별칭 `hanyang-pcw`)
  - **이 키를 바꾸면 기존 앱 위에 덮어설치가 안 됩니다.** (지우고 다시 설치해야 함) 키 파일은 그대로 보관하세요.
  - SHA-256 지문: `50:B7:E3:9B:A1:59:C3:4C:AC:21:97:BF:76:C4:34:09:AB:C7:B5:64:9C:95:F3:FF:48:A2:D6:0E:51:48:84:1A`
  - 이 저장소는 공개 저장소라 키 파일과 비밀번호(`android/gradle.properties`)가 함께 들어 있습니다. 외부 배포용이 아니라 현장 내부 배포용이라 이렇게 두었습니다.
- 빌드 번호(`versionCode`)는 Actions 실행 번호 + 100 을 씁니다. 앱을 덮어설치하려면 새 번호가 커야 하므로 자동으로 올라갑니다.

## 상단 알림(푸시 · FCM)

- Firebase 프로젝트 `hanyang-pcw-push` · 앱 설정 `android/app/google-services.json` (공개 저장소 허용)
- **서비스 계정 키(`firebase-service-account.json`)는 저장소에 올리지 않습니다.** Supabase Edge Function 시크릿 `FIREBASE_SERVICE_ACCOUNT` 에만 넣습니다.
- 알림 채널 `pcw_alarm` (IMPORTANCE_HIGH · 소리·진동), 안드로이드 13+ 는 첫 실행 때 알림 권한을 요청합니다.
- 앱이 로그인한 기술인의 FCM 토큰을 `push_tokens` 에 저장합니다(관리자·팀장뿐 아니라 재직 기술인 전원). 로그아웃하면 지웁니다.
- 발송
  - `leaves` / `early_leaves` 에 INSERT → DB 트리거(pg_net) → `send-push` → **관리자·팀장** (신청자 제외)
  - 공지·토요일 조사 화면의 **[📢 전체 알림]** → `broadcast-push` (관리자 암호 확인) → **재직 기술인 전원**
- 만료·무효 토큰은 발송 시 자동으로 지워집니다.

## 앱이 지원하는 것

- JavaScript · DOM Storage(localStorage) — 로그인 세션, 저장 대기열
- 상단 알림(푸시) — 휴무·조퇴 신청(관리자·팀장), 공지·토요일 조사(기술인 전체)
- 파일 업로드(`onShowFileChooser`) — 위험성평가서·시방서 PDF, 사진
- PDF·첨부파일: PDF 앱으로 바로 열기, 그 밖의 파일은 다운로드 폴더에 저장 후 알림으로 열기
- 뒤로가기 → 웹 히스토리
- 인터넷이 끊기면 안내 화면 + 다시 시도
- 아이콘 `한양 pcw팀`, 테마 색 `#14213D`

## 보안

- 저장소와 Pages 는 공개입니다. `robots.txt` 로 검색 노출은 막아 두었지만, **주소를 아는 사람은 접속할 수 있습니다.** 현장 인원에게만 공유하세요.
- 앱에는 Supabase `anon` 키만 들어 있습니다. `service_role` 키·DB 비밀번호·`.db-credentials.json` 은 **저장소에 없습니다.**

## 🎓 교육 인원 연동 (2026-12-01 · pcw-site-v31)

신규입사자 서류관리(`/onboarding/admin.html`)의 교육 상태를 메인 앱 관리자 화면이 그대로 읽어 옵니다.

- **상태** — `edu_plan`(취합완료(교육예정)) · `edu_ing`(교육 중) · `edu_cancel`(교육 취소)
  - `edu_cancel` 은 **서류를 지우지 않습니다.** 입사취소(삭제)와 달리 상태로만 남겨 [🎓 교육] 탭에서 구분합니다.
- **DB 함수** `onboarding_edu_roster()` — 메인 앱(anon)이 부르는 유일한 통로.
  이름 · 업체 · 직종 · 한양교육일 · 홍채등록일 · 상태 **6개 필드만** 돌려줍니다.
  (주민번호 · 연락처 · 단가 · 계좌 · 서류 주소는 내려가지 않습니다. 퇴사자는 제외)
- **앱 화면** — 관리자 대시보드 [🎓 교육 인원] 카드 **두 칸** (v32 부터)
  - **교육중** = 상태가 `교육 중` 이거나 한양교육일 ≤ 오늘 ≤ 홍채등록일
  - **교육예정** = 아직 교육이 시작되지 않은 사람. 칸을 누른 시트 안에서 [오늘]·[전체 예정]·날짜 선택
  - 칸을 누르면 **명단 시트**(이름 · 업체 · 직종 · 교육기간 · 상태). 교육 취소는 카드 아래 작은 버튼
- 상태 값이 바뀌면 Edge Function `onboarding-admin`(v19)의 `STATUSES` 도 같이 고쳐야 합니다.
  (서버가 `set_status` · `update_meta` · `create_manual` 에서 화이트리스트로 검사)

## ➖ 총원에서 제외 (2026-12-01 · pcw-site-v32)

관리자가 현장에 나가지 않는 사람(관리직 등)을 **총원·출력 집계에서만** 뺄 수 있습니다.

- **DB** — `workers.exclude_from_headcount` (boolean, not null, default `false`)
  - 2026-12-01 기준 **김영필 · 이빈** 두 사람이 `true` 입니다.
- **앱** — 관리자 → 인원 상세 → **총원 포함 / 총원에서 제외** 토글 (누르면 바로 DB 저장)
- **집계 기준** (`headcountSplit`, js/store.js) — 아래 두 가지를 모두 뺀다
  1. `exclude_from_headcount = true` 인 사람
  2. 신규자 서류관리의 **교육 인원**(교육중 · 교육예정 · 교육 취소) — 같은 이름
- 적용되는 곳 : [오늘 인원 현황] 카드(총원 · 휴무 · 출력인원 · 출근 · 미출근), [오늘 현황] 카드(총 인원 · 미출근),
  [🎓 교육 인원] 카드. 카드 아래에 `총원 제외 N명 · 직접 제외 … · 교육 인원 N명` 이라고 작게 적힌다.
- **빠지지 않는 곳** : 연락처 · 인원별 출퇴근 목록 · 팀·조 · 근태 · 공수표 · 평균단가 (사람 자체는 그대로 남는다)
- 2026-12-01 재직 40명 → **총원 27명** (직접 제외 2 + 교육 인원 11)

## 🎓 근태 `교육중` (2026-12-01 · pcw-site-v33)

현장에 나가지 않고 교육받는 날을 근태로 표시하고, 그 사람을 **총원·출력·미출근 집계에서 자동으로 뺍니다.**

- **DB** — `attendance.work_type` CHECK 를 `('support','shop','edu')` 로 확장 (`attendance_work_type_chk`)
  - `edu` 행은 **출퇴근 없음(`check_in`·`check_out` NULL) · `gongsu` 0** 으로 저장합니다.
  - `leaves` 에는 넣지 않습니다 (휴무가 아니므로 푸시 알람이 가지 않습니다).
- **지정하는 곳** — ① 인원 상세 → 근무 유형 `교육중` (+ 빠른 선택 칩) ② 근태·휴무 대리 등록 → 종류 `교육중`
  ③ 인원별 출퇴근 → ☑️ 공수 일괄 적용 → `교육중` ④ ☑ 필터에 `교육중` (오늘 교육중인 사람만 보기)
- **집계** (`headcountSplit` · js/store.js) — 총원에서 빼는 세 번째 기준이 늘었습니다.
  1. `workers.exclude_from_headcount = true`
  2. 신규자 서류관리의 교육 인원 (이름)
  3. **그 날짜 근태가 `edu` 인 사람** (중복은 한 번만)
  - [📋 인원 현황] 은 날짜를 바꾸면 **그 날짜의 `edu`** 기준으로 계산합니다. 카드 아래 안내에 `근태 교육중 N명` 이 붙습니다.
  - [🎓 교육 인원] 카드의 **교육중** 칸은 서류관리 교육중 + 근태 교육중을 **이름 중복 없이** 합쳐 보여 줍니다
    (근태로 지정한 사람은 `근태에서 교육중으로 지정 (현장 공수 0)` 으로 표시).
- **공수** — `gongsuOf` 가 `edu` 를 0 으로 돌려주므로 한달 공수표·합계에도 0 으로 들어갑니다.
- **되돌리기** — 인원 상세에서 근무 유형을 `일반` 으로 바꾸고 저장하면 그 날 `attendance` 행이 지워집니다.
- 기술인 화면: 교육중인 날은 출근/퇴근 버튼 대신 “교육중 · 현장 출근 기록 필요 없음(0공수)” 안내가 뜨고, 출근하기를 눌러도 막힙니다.

## 📋 총원 칸 → 인원별 출퇴근 이동 (pcw-site-v33)

- [📋 오늘 인원 현황] 의 **총원** 칸과 [오늘 현황] 의 **총 인원** 줄이 버튼입니다. 누르면 **인원별 출퇴근 카드로 부드럽게 스크롤**하고 카드 테두리를 잠깐 파랗게 강조합니다(`scrollPeople`).
- 고정 상단바 높이를 빼고 내려가므로 모바일·PC 모두 카드 제목이 가리지 않습니다.

## 🛡️ 보호구 서명지 팀 필터 순서 (pcw-site-v33)

- 양중 화면 보호구 서명지(방진마스크 · 귀마개)의 팀 버튼(전체 · 조일환팀 · 관리자 …)을 **0.5초 꾹 누르면** 순서 바꾸기 화면이 열립니다.
- `◀ ▶` 로 옮기고 **순서 저장 · 완료**. `전체` 는 맨 앞 고정입니다.
- 바뀐 순서는 **그 기기의 localStorage**(`pcw_ppe_team_order_v1`)에 저장되어 새로고침·앱 재실행 후에도 유지됩니다.
- 꾹 누른 직후의 click 은 팀 선택으로 번지지 않게 막았고, 손가락이 10px 넘게 움직이면 취소됩니다(touch·pointer 둘 다 지원).

## 👥 팀·조 카드 인원수 배지 (2026-12-01 · pcw-site-v34)

- `팀·조` 화면 각 조 카드 **왼쪽 원형 배지**가 반장 이름 첫 글자 / `?` 대신 **그 조의 총 인원수**를 보여 줍니다. (`10명` · `3명` · `6명`)
- 인원수는 카드 안 조원 칩과 **같은 기준**(`teamMembers` = 재직자, 퇴사자 제외)이라 칩 개수와 항상 일치합니다.
- 숫자는 15px 굵게, `명` 은 작게(10px) 붙여 38px 원 안에 중앙 정렬. 세 자리(100명 이상)는 숫자를 12.5px 로 줄여 넘치지 않습니다.
- `title` · `aria-label` 에 `총 N명` 을 넣어 화면 읽기 프로그램에서도 읽힙니다.
- 관리자 · 팀장 화면 동일 (같은 `adminTeams()` 렌더). 반장 이름은 카드 아래 `반장 조일환 · …` 줄에 그대로 남습니다.
