import { afterEach, describe, expect, it, vi } from 'vitest';

const sent = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'x.test' }) }));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'zh-Hant', getTranslations: async (ns: string) => (k: string) => `${ns}.${k}` }));
vi.mock('@/i18n/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/identity.server', () => ({
  serverIdentity: () => ({ currentReader: async () => ({ id: 'a', isAnonymous: true, email: null }), linkEmail: async (e: string) => { sent(e); return { ok: true }; } }),
}));
vi.mock('@/lib/login.server', () => ({
  serverLogin: () => ({ currentReader: async () => null, bookCount: async () => 0, sendCode: async (e: string) => { sent(e); return { ok: true }; }, verifyCode: async () => ({ ok: true }) }),
}));

import { claimAction } from '@/app/[locale]/claim/actions';
import { loginAction } from '@/app/[locale]/login/actions';
import { emailOn } from '@/lib/email-switch';

const form = () => { const f = new FormData(); f.set('email', 'me@example.com'); return f; };
afterEach(() => { vi.unstubAllEnvs(); sent.mockClear(); });

describe('留電郵總開關', () => {
  it.each(['', '0', 'true'])('⚠ 「%s」都係收起：兩個 action 一封信都唔寄', async (v) => {
    vi.stubEnv('GUANWEI_EMAIL', v);
    expect(emailOn()).toBe(false);
    expect(await claimAction(null, form())).toEqual({ ok: false, message: 'emailClosed.notOpen' });
    expect((await loginAction(null, form()))?.message).toBe('emailClosed.notOpen');
    expect(sent).not.toHaveBeenCalled();
  });
  it('設咗 1 就照行', async () => {
    vi.stubEnv('GUANWEI_EMAIL', '1');
    expect((await claimAction(null, form()))?.ok).toBe(true);
    expect((await loginAction(null, form()))?.step).toBe('code');
    expect(sent).toHaveBeenCalledTimes(2);
  });
});
