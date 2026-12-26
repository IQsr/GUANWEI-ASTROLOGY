import 'server-only';
import { supabaseServer } from '@/lib/supabase.server';
import { sendFailure, verifyFailure, type LoginPort } from '@/lib/login';

/** 電郵登入嘅真 adapter。判斷喺 `lib/login.ts`（測過），呢度淨係叫 Supabase。 */
export function serverLogin(): LoginPort {
  return {
    async currentReader() {
      const { data, error } = await supabaseServer().auth.getUser();
      /* 冇 session 都會有 error（AuthSessionMissingError）；連唔到就要 throw，唔好當冇人 */
      if (error && (error.name === 'AuthRetryableFetchError' || error.status === 429 || (error.status ?? 0) >= 500)) throw error;
      if (!data.user) return null;
      return { id: data.user.id, isAnonymous: data.user.is_anonymous ?? false, email: data.user.email ?? null };
    },

    async bookCount() {
      const { count, error } = await supabaseServer().from('books').select('id', { count: 'exact', head: true });
      if (error) throw error;
      if (count === null) throw new Error('books count missing');
      return count;
    },

    async sendCode(email, redirectTo) {
      const { error } = await supabaseServer().auth.signInWithOtp({
        email,
        /* 登入唔開新帳戶：書由認領嗰條路記名 */
        options: { shouldCreateUser: false, ...(redirectTo ? { emailRedirectTo: redirectTo } : {}) },
      });
      if (!error) return { ok: true };
      const code = sendFailure(error);
      if (code === null) return { ok: true };
      console.error('[login] send', error.code ?? error.status ?? error.name);
      return { ok: false, code };
    },

    async verifyCode(email, token) {
      const { error } = await supabaseServer().auth.verifyOtp({ email, token, type: 'email' });
      if (!error) return { ok: true };
      console.error('[login] verify', error.code ?? error.status ?? error.name);
      return { ok: false, code: verifyFailure(error) };
    },
  };
}
