import { isEmail, normaliseEmail, type Reader } from '@/lib/identity';

/**
 * 電郵登入嘅判斷（2026-12-26）
 *
 * 認領之後，書記喺個電郵名下 —— 但一直冇一條路畀人用返個電郵入嚟，
 * 換機或者清咗瀏覽器資料就等於認領咗都攞唔返。
 *
 * 用驗證碼，唔靠連結：連結（PKCE）只喺寄信嗰部瀏覽器開得到，
 * 而喺電話開信、喺電腦登入正正係最常見嘅情況。
 *
 * ── ⚠ 登入會換走本機嘅匿名身分 ──
 *
 * 未認領嘅書只認得呢個匿名 session。登入另一個帳戶會蓋走佢，嗰啲書就永遠攞唔返。
 * 所以寄信之前先數，有就要讀者明確剔選先繼續；入碼嗰步再查一次（server action 係公開 endpoint）。
 * 數唔到就 throw —— 唔可以當「冇書」照登入。
 */
export type LoginFailure = 'invalid' | 'rate_limited' | 'badCode' | 'unknown';

export type LoginPort = {
  /** 冇 session 回 null；問唔到要 throw。 */
  currentReader(): Promise<Reader | null>;
  /** 而家呢個 session 有幾多本書；問唔到要 throw。 */
  bookCount(): Promise<number>;
  sendCode(email: string, redirectTo?: string): Promise<{ ok: true } | { ok: false; code: LoginFailure }>;
  verifyCode(email: string, code: string): Promise<{ ok: true } | { ok: false; code: LoginFailure }>;
};

export type LoginResult =
  | { ok: true; email: string }
  | { ok: false; code: LoginFailure }
  | { ok: false; code: 'already'; email: string | null }
  | { ok: false; code: 'wouldLose'; email: string; count: number };

/** 全形數字、空格、連字號都收；Supabase 嘅碼可以設 6–10 位。 */
export function normaliseCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.normalize('NFKC').replace(/[\s-]/g, '');
  return /^\d{6,10}$/.test(code) ? code : null;
}

/** 兩步共用嘅閘。過到就回 null。 */
async function gate(port: LoginPort, email: string, acknowledged: boolean): Promise<LoginResult | null> {
  if (!isEmail(email)) return { ok: false, code: 'invalid' };
  const reader = await port.currentReader();
  if (!reader) return null;
  if (!reader.isAnonymous) return { ok: false, code: 'already', email: reader.email };
  if (acknowledged) return null;
  const count = await port.bookCount();
  return count > 0 ? { ok: false, code: 'wouldLose', email, count } : null;
}

export async function startLogin(
  port: LoginPort,
  raw: unknown,
  acknowledged: boolean,
  redirectTo?: string,
): Promise<LoginResult> {
  const email = normaliseEmail(raw);
  const blocked = await gate(port, email, acknowledged);
  if (blocked) return blocked;
  const sent = await port.sendCode(email, redirectTo);
  return sent.ok ? { ok: true, email } : sent;
}

export async function finishLogin(
  port: LoginPort,
  rawEmail: unknown,
  rawCode: unknown,
  acknowledged: boolean,
): Promise<LoginResult> {
  const email = normaliseEmail(rawEmail);
  const blocked = await gate(port, email, acknowledged);
  if (blocked) return blocked;
  const code = normaliseCode(rawCode);
  if (!code) return { ok: false, code: 'badCode' };
  const verified = await port.verifyCode(email, code);
  return verified.ok ? { ok: true, email } : verified;
}

/**
 * 寄碼嘅錯誤。
 *
 * ⚠ 個電郵冇帳戶 → 當寄咗（回 null）。講「冇呢個電郵」等於畀人逐個試邊個用過星敘。
 * 畫面嗰句寫「如果這個電郵認領過書」，所以唔係講大話。
 */
export function sendFailure(error: { code?: string; status?: number; message: string }): LoginFailure | null {
  if (error.code === 'otp_disabled' || error.code === 'user_not_found' || /signups not allowed for otp/i.test(error.message)) return null;
  if (error.status === 429) return 'rate_limited';
  if (error.code === 'email_address_invalid' || error.code === 'validation_failed') return 'invalid';
  return 'unknown';
}

export function verifyFailure(error: { code?: string; status?: number }): LoginFailure {
  if (error.status === 429) return 'rate_limited';
  if (error.code === 'otp_expired' || error.status === 403 || error.status === 400) return 'badCode';
  return 'unknown';
}
