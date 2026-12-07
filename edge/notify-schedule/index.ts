// ============================================================
// notify-schedule — 일정에 태그(지정)된 당사자에게만 FCM 푸시 (v50 · 2026-12-07)
//  · 호출: Supabase DB 트리거(trg_push_schedule → pg_net) → 이 함수 (x-push-secret 헤더)
//  · 대상: schedules.target_ids 에 들어 있는 재직 기술인 (푸시 토큰 보유자)
//  · 만료/무효 토큰은 push_tokens 에서 자동 삭제
//  · target_ids 가 비어 있는 일정(전체 일정)은 트리거가 아예 호출하지 않는다
// ============================================================

const PROJECT_ID = "hanyang-pcw-push";
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const WEBHOOK_SECRET = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";
const SA_JSON = Deno.env.get("FIREBASE_SERVICE_ACCOUNT") ?? "";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-push-secret, authorization, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

function svc(path: string, init: RequestInit = {}) {
  return fetch(SB_URL + "/rest/v1" + path, {
    ...init,
    headers: {
      apikey: SB_KEY,
      Authorization: "Bearer " + SB_KEY,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
}

/* ---------- Google 서비스 계정 → OAuth2 액세스 토큰 ---------- */
function b64url(bytes: Uint8Array | string): string {
  let s: string;
  if (typeof bytes === "string") {
    s = btoa(bytes);
  } else {
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    s = btoa(bin);
  }
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToPkcs8(pem: string): Uint8Array {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let cachedToken: { value: string; exp: number } | null = null;

async function accessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.exp > now + 60) return cachedToken.value;

  const sa = JSON.parse(SA_JSON);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs8(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(header + "." + claims),
  ));
  const assertion = header + "." + claims + "." + b64url(sig);

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error("OAuth 실패: " + JSON.stringify(data));
  cachedToken = { value: data.access_token, exp: now + (data.expires_in || 3600) };
  return cachedToken.value;
}

function pushMessage(token: string, title: string, body: string, data: Record<string, string>) {
  return {
    message: {
      token,
      notification: { title, body },
      android: {
        priority: "HIGH",
        notification: {
          channel_id: "pcw_alarm",
          sound: "default",
          default_vibrate_timings: true,
          notification_priority: "PRIORITY_HIGH",
          visibility: "PUBLIC",
          icon: "ic_launcher",
          color: "#14213D",
        },
      },
      data,
    },
  };
}

async function sendOne(token: string, title: string, body: string, data: Record<string, string>, access: string) {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT_ID}/messages:send`, {
    method: "POST",
    headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
    body: JSON.stringify(pushMessage(token, title, body, data)),
  });
  let out: any = null;
  try { out = await res.json(); } catch { /* empty */ }
  const code = out?.error?.status || out?.error?.details?.[0]?.errorCode || "";
  const invalid = res.status === 404 || code === "NOT_FOUND" || code === "UNREGISTERED" ||
    code === "INVALID_ARGUMENT" ||
    (res.status === 400 && String(out?.error?.message || "").includes("registration token"));
  return { ok: res.ok, status: res.status, invalid, error: out?.error?.message || null };
}

/* 2026-12-08 → 12월 8일 (화) */
const WD = ["일", "월", "화", "수", "목", "금", "토"];
function dateLabel(d: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ""));
  if (!m) return String(d || "");
  const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${+m[2]}월 ${+m[3]}일 (${WD[dt.getUTCDay()]})`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);

  if (!WEBHOOK_SECRET || req.headers.get("x-push-secret") !== WEBHOOK_SECRET) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "invalid json" }, 400);
  }

  const row = payload?.record || payload?.row || payload;
  const raw = row?.target_ids;
  const ids: string[] = Array.isArray(raw)
    ? raw.map((x: any) => String(x || "").trim()).filter(Boolean)
    : (typeof raw === "string" && raw.trim() ? raw.replace(/[[\]"]/g, "").split(",").map((s: string) => s.trim()).filter(Boolean) : []);
  if (!ids.length) return json({ ok: true, sent: 0, reason: "대상자 없음" });

  try {
    const title = String(row?.title || "").trim() || "일정";
    const when = [dateLabel(row?.sched_date), String(row?.time_text || "").trim()].filter(Boolean).join(" ");
    const memo = String(row?.memo || "").trim().split("\n")[0].slice(0, 60);
    const pushTitle = `📅 일정 알림 · ${title}`.slice(0, 90);
    const pushBody = [when, memo].filter(Boolean).join(" · ") || "등록된 일정이 있습니다.";

    /* 재직 중인 대상자만 */
    const wRes = await svc(`/workers?id=in.(${ids.join(",")})&status=eq.active&select=id,name`);
    const ws: any[] = await wRes.json();
    const targetIds = (Array.isArray(ws) ? ws : []).map((w) => w.id).filter(Boolean);
    if (!targetIds.length) return json({ ok: true, sent: 0, reason: "재직 중인 대상자 없음" });

    const tRes = await svc(`/push_tokens?worker_id=in.(${targetIds.join(",")})&select=id,token,worker_id`);
    const tokens: any[] = await tRes.json();
    if (!Array.isArray(tokens) || !tokens.length) {
      return json({ ok: true, sent: 0, targets: targetIds.length, reason: "등록된 푸시 토큰 없음" });
    }

    const data: Record<string, string> = {
      kind: "schedule",
      id: String(row?.id || ""),
      url: "https://bakseoha27.github.io/Hanyang_pcw/",
    };
    const access = await accessToken();

    let sent = 0, failed = 0;
    const dead: string[] = [];
    for (let i = 0; i < tokens.length; i += 8) {
      const batch = tokens.slice(i, i + 8);
      const res = await Promise.all(batch.map(async (t) => {
        try { return { ...(await sendOne(t.token, pushTitle, pushBody, data, access)), token: t.token }; }
        catch (e) { return { ok: false, status: 0, invalid: false, error: String(e), token: t.token }; }
      }));
      for (const r of res) {
        if (r.ok) sent++;
        else { failed++; if (r.invalid) dead.push(r.token); }
      }
    }

    if (dead.length) {
      await svc(`/push_tokens?token=in.(${dead.map((t) => `"${t}"`).join(",")})`, {
        method: "DELETE",
        headers: { Prefer: "return=minimal" },
      });
    }

    return json({ ok: true, title: pushTitle, body: pushBody, targets: targetIds.length, tokens: tokens.length, sent, failed, removed: dead.length });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
});
