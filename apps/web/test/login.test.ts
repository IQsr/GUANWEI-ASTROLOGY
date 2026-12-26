import { beforeEach, describe, expect, it, vi } from 'vitest';
import { failedHref, loginRedirect } from '@/lib/auth-callback';
import type { Reader } from '@/lib/identity';
import { loginHref } from '@/lib/journey';
import { finishLogin, normaliseCode, sendFailure, startLogin, verifyFailure, type LoginPort } from '@/lib/login';

const auth = vi.hoisted(() => ({ user: null as null | { id: string; is_anonymous?: boolean }, signOut: vi.fn(async () => ({ error: null as null | Error })) }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase.server', () => ({
  supabaseServer: () => ({ auth: { getUser: async () => ({ data: { user: auth.user }, error: null }), signOut: auth.signOut } }),
}));

const anon: Reader = { id: 'a', isAnonymous: true, email: null };
const claimed: Reader = { id: 'c', isAnonymous: false, email: 'old@example.com' };

function fake(reader: Reader | null, books = 0, over: Partial<LoginPort> = {}) {
  const calls: string[] = [];
  const port: LoginPort = {
    currentReader: async () => reader,
    bookCount: async () => books,
    sendCode: async (email) => { calls.push(`send ${email}`); return { ok: true }; },
    verifyCode: async (email, code) => { calls.push(`verify ${email} ${code}`); return { ok: true }; },
    ...over,
  };
  return { port, calls };
}

describe('寄碼', () => {
  it('新機冇 session：執乾淨個電郵，寄', async () => {
    const { port, calls } = fake(null);
    expect(await startLogin(port, ' Me@Example.com ', false)).toEqual({ ok: true, email: 'me@example.com' });
    expect(calls).toEqual(['send me@example.com']);
  });

  it('電郵唔似樣唔寄', async () => {
    const { port, calls } = fake(null);
    expect(await startLogin(port, 'me@', false)).toEqual({ ok: false, code: 'invalid' });
    expect(calls).toEqual([]);
  });

  it('已經登入咗唔寄', async () => {
    const { port, calls } = fake(claimed);
    expect(await startLogin(port, 'me@example.com', true)).toEqual({ ok: false, code: 'already', email: 'old@example.com' });
    expect(calls).toEqual([]);
  });
});

describe('⚠ 本機未認領嘅書唔准靜靜雞冇咗', () => {
  it('有書又未剔選：寄碼同入碼兩步都擋', async () => {
    const { port, calls } = fake(anon, 2);
    const blocked = { ok: false, code: 'wouldLose', email: 'me@example.com', count: 2 };
    expect(await startLogin(port, 'me@example.com', false)).toEqual(blocked);
    expect(await finishLogin(port, 'me@example.com', '123456', false)).toEqual(blocked);
    expect(calls).toEqual([]);
  });

  it('剔選咗，或者匿名但冇書：照行', async () => {
    expect((await startLogin(fake(anon, 2).port, 'me@example.com', true)).ok).toBe(true);
    expect((await startLogin(fake(anon, 0).port, 'me@example.com', false)).ok).toBe(true);
  });

  it('數唔到有幾多本：停，唔當冇書', async () => {
    const { port, calls } = fake(anon, 0, { bookCount: async () => { throw new Error('down'); } });
    await expect(startLogin(port, 'me@example.com', false)).rejects.toThrow('down');
    expect(calls).toEqual([]);
  });
});

describe('入碼', () => {
  it.each([['123456', '123456'], [' 123 456 ', '123456'], ['１２３４５６', '123456'], ['12345678', '12345678']])('「%s」→ %s', (raw, code) => expect(normaliseCode(raw)).toBe(code));
  it.each(['', '12345', 'abcdef', '12345678901', null])('「%s」唔收', (raw) => expect(normaliseCode(raw)).toBeNull());

  it('啱格式先拎去驗', async () => {
    const { port, calls } = fake(null);
    expect(await finishLogin(port, 'me@example.com', 'abc', false)).toEqual({ ok: false, code: 'badCode' });
    expect(calls).toEqual([]);
    expect(await finishLogin(port, 'me@example.com', '123 456', false)).toEqual({ ok: true, email: 'me@example.com' });
    expect(calls).toEqual(['verify me@example.com 123456']);
  });
});

describe('Supabase 錯誤', () => {
  it('⚠ 電郵冇帳戶當寄咗，唔畀人試邊個用過', () => {
    expect(sendFailure({ code: 'otp_disabled', status: 422, message: 'Signups not allowed for otp' })).toBeNull();
  });
  it('寄唔到（例如未設 SMTP）唔准扮寄咗', () => {
    expect(sendFailure({ code: 'email_address_not_authorized', status: 400, message: 'Email address not authorized' })).toBe('unknown');
    expect(sendFailure({ code: 'over_email_send_rate_limit', status: 429, message: '' })).toBe('rate_limited');
  });
  it('碼錯、過期同連唔到分得開', () => {
    expect(verifyFailure({ code: 'otp_expired', status: 403 })).toBe('badCode');
    expect(verifyFailure({ status: 429 })).toBe('rate_limited');
    expect(verifyFailure({ status: 500 })).toBe('unknown');
  });
});

describe('網址', () => {
  it('登入連結失效返登入頁，認領嘅照舊返認領頁', () => {
    const q = new URL(loginRedirect('https://x.test', '/book/1')).searchParams;
    expect(q.get('next')).toBe('/book/1');
    expect(failedHref(q, '/book/1')).toBe('/login?link=failed&next=%2Fbook%2F1');
    expect(failedHref(new URLSearchParams(), '/shelf')).toBe('/claim?link=failed&next=%2Fshelf');
  });
  it('帶住 next', () => {
    expect(loginHref('/pay/1?ch=a')).toBe('/login?next=%2Fpay%2F1%3Fch%3Da');
    expect(loginHref(null)).toBe('/login');
  });
});

describe('登出', () => {
  beforeEach(() => auth.signOut.mockClear());
  it.each([[null], [{ id: 'a', is_anonymous: true }]])('⚠ 匿名或者冇 session 唔准登出：%j', async (user) => {
    auth.user = user;
    const { signOutClaimed } = await import('@/lib/account.server');
    expect(await signOutClaimed()).toBe(false);
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  it('已認領：淨係登出呢部瀏覽器', async () => {
    auth.user = { id: 'c', is_anonymous: false };
    const { signOutClaimed } = await import('@/lib/account.server');
    expect(await signOutClaimed()).toBe(true);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});
