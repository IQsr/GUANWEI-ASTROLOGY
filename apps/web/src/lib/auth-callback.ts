import { safeNext } from '@/lib/journey';

/**
 * 認領驗證信嘅落腳點（2026-09-29 · 付款前嘅缺口）
 *
 * 認領（`/claim`）行 `updateUser({ email })`，Supabase 寄一封確認信。
 * 讀者撳信入面條連結，Supabase 驗完就帶佢返嚟 —— 帶嘅係以下其中一樣：
 *
 *   ?code=…                    PKCE（@supabase/ssr 預設）→ 要 `exchangeCodeForSession`
 *   ?token_hash=…&type=…        自訂信件範本嘅寫法 → 要 `verifyOtp`
 *   （乜都冇）                  舊式 implicit，session 已經喺 cookie 度
 *
 * 之前冇一條 route 接住佢：連結帶住 `code` 落咗喺 `/pay/…`，冇人換 session，
 * 讀者喺 DB 度已經認領咗（trigger 郁咗 `readers.is_anonymous`），
 * 但佢手上個 session 仲係舊嘅匿名 JWT —— 付款頁照樣當佢未認領。
 *
 * 呢度淨係決定做乜；route（`app/api/auth/callback`）照住做。
 */
export type CallbackPlan =
  | { kind: 'code'; code: string; next: string }
  | { kind: 'otp'; tokenHash: string; type: OtpType; next: string }
  | { kind: 'refresh'; next: string }
  | { kind: 'failed'; next: string };

export const OTP_TYPES = ['email_change', 'email', 'signup', 'magiclink', 'recovery', 'invite'] as const;
export type OtpType = (typeof OTP_TYPES)[number];

export function callbackPlan(params: URLSearchParams): CallbackPlan {
  const next = safeNext(params.get('next')) ?? '/shelf';
  /*
   * ⚠ Supabase 驗唔到（連結過期、用過、DB 彈咗）會帶 `error` / `error_code` 返嚟，冇 code。
   * 以前當咗 refresh 照樣帶去 `next`（付款頁）—— 讀者以為認領咗，其實冇（2026-09-30 實測）。
   */
  if (params.get('error') || params.get('error_code')) return { kind: 'failed', next };
  /* 實測見過 `?code=`（空）：確認喺 Supabase 嗰邊彈咗，冇碼。同樣當失敗 */
  if (params.has('code') && !params.get('code')) return { kind: 'failed', next };
  const code = params.get('code');
  if (code) return { kind: 'code', code, next };
  const tokenHash = params.get('token_hash');
  const type = params.get('type');
  if (tokenHash && type && (OTP_TYPES as readonly string[]).includes(type)) {
    return { kind: 'otp', tokenHash, type: type as OtpType, next };
  }
  return { kind: 'refresh', next };
}

/** 登入信如果係連結（未改範本）：同一個落腳點，失敗就返登入頁，唔係認領頁。 */
export function loginRedirect(origin: string, next: string): string {
  return `${claimRedirect(origin, next)}&flow=login`;
}

/** 連結換唔到 session 之後返去邊。 */
export function failedHref(params: URLSearchParams, next: string): string {
  const page = params.get('flow') === 'login' ? '/login' : '/claim';
  return `${page}?link=failed&next=${encodeURIComponent(next)}`;
}

/** 認領嗰陣畀 Supabase 嘅 `emailRedirectTo`：經 callback，再落返 `next`。 */
export function claimRedirect(origin: string, next: string): string {
  return `${origin}/api/auth/callback?next=${encodeURIComponent(next)}`;
}
