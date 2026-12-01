/* 연결 정보 — anon(공개) 키만 사용합니다. 서비스롤 키는 절대 넣지 않습니다. */
var CFG = {
  url: 'https://vmsqlnmetmxpgrjnhmml.supabase.co',
  anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZtc3Fsbm1ldG14cGdyam5obW1sIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2MjY2MzMsImV4cCI6MjExMTIwMjYzM30.Ut8WFZ9Qmbw6Z0YIa7x8Q9NsAMVAVGFkn8-dtkrzkJA',
  bucket: 'jungwon-docs',
  table: 'jungwon_submissions',
  adminFn: '/functions/v1/jungwon-admin',
  otpFn: '/functions/v1/jungwon-otp',
  maxFileMB: 25
};

/* 서류 종류 — label/icon/required/welderOnly
   · required: 신규자 공통 필수
   · welderOnly: 용접사에게만 받는 추가서류 */
var DOC_TYPES = [
  { key: 'idcard',       label: '신분증',                 icon: '🪪', required: true },
  { key: 'edu',          label: '건설기초이수증',          icon: '📜', required: true },
  { key: 'photo',        label: '증명사진',               icon: '🙂', required: true },
  { key: 'insurance',    label: '건강보험자격득실확인서',   icon: '🏛️', required: true },
  { key: 'career',       label: '건설경력증명서',          icon: '📄', required: true },
  { key: 'bank',         label: '통장사본',                icon: '🏦', required: true },
  { key: 'health',       label: '건강검진',               icon: '🏥', required: false },
  { key: 'opinion',      label: '소견서',                 icon: '🗒️', required: false },
  { key: 'prescription', label: '처방전/약봉투',           icon: '💊', required: false },
  { key: 'resume',       label: '이력서',                 icon: '📊', required: false, welderOnly: true },
  { key: 'transfer',     label: '이관서류',               icon: '📦', required: false, welderOnly: true },
  { key: 'sil',          label: 'SIL No 캡쳐본',          icon: '🖼️', required: false, welderOnly: true }
];

var JOB_ROLES = ['보통인부', '배관공', '용접공', '공사', '안전', '품질'];
