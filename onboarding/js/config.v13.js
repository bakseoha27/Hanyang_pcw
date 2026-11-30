/* 연결 정보 — anon(공개) 키만 사용합니다. 서비스롤 키는 절대 넣지 않습니다. */
var CFG = {
  url: 'https://vmsqlnmetmxpgrjnhmml.supabase.co',
  anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZtc3Fsbm1ldG14cGdyam5obW1sIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2MjY2MzMsImV4cCI6MjExMTIwMjYzM30.Ut8WFZ9Qmbw6Z0YIa7x8Q9NsAMVAVGFkn8-dtkrzkJA',
  bucket: 'onboarding-docs',
  table: 'onboarding_submissions',
  adminFn: '/functions/v1/onboarding-admin',
  otpFn: '/functions/v1/onboarding-otp',
  maxFileMB: 25
};

/* welder: 용접사(용접공)일 때만 화면에 나오는 항목 (2026-12-01) */
var DOC_TYPES = [
  { key: 'idcard',  label: '신분증',     icon: '🪪', required: true },
  { key: 'edu',     label: '기초이수증', icon: '📜', required: true },
  { key: 'bank',    label: '통장사본',   icon: '🏦', required: true },
  { key: 'photo',   label: '증명사진',   icon: '🙂', required: true },
  { key: 'health',  label: '건강검진',   icon: '🏥', required: false },
  { key: 'opinion', label: '소견서',     icon: '🗒️', required: false },
  { key: 'medicine', label: '약봉투',   icon: '💊', required: false },
  { key: 'career',  label: '경력증명서', icon: '📄', required: true },
  { key: 'insurance', label: '자격득실확인서', icon: '📄', required: false, welder: true },
  { key: 'transfer', label: '용접이관서류', icon: '📦', required: false, welder: true }
];
