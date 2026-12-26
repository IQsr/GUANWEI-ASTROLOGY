'use server';

import { headers } from 'next/headers';
import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { loginRedirect } from '@/lib/auth-callback';
import { emailOn } from '@/lib/email-switch';
import { safeNext } from '@/lib/journey';
import { finishLogin, startLogin, type LoginResult } from '@/lib/login';
import { serverLogin } from '@/lib/login.server';

export type LoginState = {
  step: 'email' | 'code';
  email: string;
  acknowledged: boolean;
  /** 本機有幾多本未認領嘅書；有就要剔選先繼續。 */
  atRisk?: number;
  message?: string;
} | null;

/** 兩步行同一個 action：表單有 `code` 就係入碼嗰步。 */
export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const next = safeNext(formData.get('next')) ?? '/shelf';
  const typed = String(formData.get('email') ?? '').slice(0, 320);
  const acknowledged = formData.get('acknowledged') === '1';
  const entering = formData.has('code');
  const step = entering ? 'code' : 'email';
  const t = await getTranslations('login');
  if (!emailOn()) {
    return { step: 'email', email: typed, acknowledged, message: (await getTranslations('emailClosed'))('notOpen') };
  }

  let result: LoginResult;
  try {
    if (entering) {
      result = await finishLogin(serverLogin(), typed, formData.get('code'), acknowledged);
    } else {
      const h = await headers();
      const host = h.get('host');
      const proto = h.get('x-forwarded-proto') ?? 'https';
      result = await startLogin(serverLogin(), typed, acknowledged, host ? loginRedirect(`${proto}://${host}`, next) : undefined);
    }
  } catch (error) {
    console.error('[login]', error);
    return { step, email: typed, acknowledged, message: t('errors.unknown') };
  }

  if (!result.ok) {
    if (result.code === 'wouldLose') {
      return { step: 'email', email: result.email, acknowledged: false, atRisk: result.count };
    }
    if (result.code === 'already') {
      return { step: 'email', email: typed, acknowledged, message: t('already', { email: result.email ?? '' }) };
    }
    return { step, email: typed, acknowledged, message: t(`errors.${result.code}`) };
  }
  if (!entering) return { step: 'code', email: result.email, acknowledged };

  /* ⚠ redirect 靠 throw，唔可以放入上面個 try */
  return redirect({ href: next, locale: await getLocale() });
}
