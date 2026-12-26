'use client';

import { useActionState, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { loginAction, type LoginState } from '@/app/[locale]/login/actions';

/** 電郵登入：先電郵，後驗證碼。樣式跟 `ClaimForm`。 */
export function LoginForm({ next }: { next: string | null }) {
  const t = useTranslations('login');
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, null);
  /* 撳「重新寄」返去電郵嗰步；下一個 server 回覆會係新 object，自然失效 */
  const [restarted, setRestarted] = useState<LoginState>(null);
  const entering = state?.step === 'code' && restarted !== state;
  const label = 'block font-sans text-cap tracking-[0.16em] text-ink-3';

  return (
    <form key={entering ? 'code' : 'email'} action={action} className="mt-10 max-w-96">
      {next ? <input type="hidden" name="next" value={next} /> : null}

      {entering ? (
        <>
          <input type="hidden" name="email" value={state.email} />
          {state.acknowledged ? <input type="hidden" name="acknowledged" value="1" /> : null}
          <p role="status" className="mb-8 text-sm leading-[1.9] text-ink-2">
            {t('sent', { email: state.email })}
          </p>
          <label htmlFor="login-code" className={label}>
            {t('code')}
          </label>
          <input
            id="login-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={16}
            required
            autoFocus
            disabled={pending}
            className="ruled mt-3"
            aria-describedby={state.message ? 'login-msg' : undefined}
          />
        </>
      ) : (
        <>
          <label htmlFor="login-email" className={label}>
            {t('email')}
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state?.email ?? ''}
            disabled={pending}
            className="ruled mt-3"
            aria-describedby={state?.message ? 'login-msg' : undefined}
          />
          {state?.atRisk ? (
            <div role="alert" className="mt-8 border-y jielan py-5 text-sm leading-[1.9]">
              <p>{t('atRisk', { count: state.atRisk })}</p>
              <p className="mt-3">
                <Link href="/claim" className="lian">
                  {t('claimInstead')}
                </Link>
              </p>
              <label className="mt-4 flex items-start gap-3">
                <input type="checkbox" name="acknowledged" value="1" required className="mt-2" />
                <span>{t('acknowledge')}</span>
              </label>
            </div>
          ) : null}
        </>
      )}

      <button type="submit" disabled={pending} className="btn-mo mt-10">
        {pending ? t('working') : entering ? t('enter') : t('send')}
      </button>

      {state?.message && restarted !== state ? (
        <p id="login-msg" role="status" className="mt-6 text-sm leading-[1.9] text-cinnabar">
          {state.message}
        </p>
      ) : null}

      {entering ? (
        <p className="mt-8">
          <button type="button" disabled={pending} onClick={() => setRestarted(state)} className="lian text-sm">
            {t('restart')}
          </button>
        </p>
      ) : null}
    </form>
  );
}
