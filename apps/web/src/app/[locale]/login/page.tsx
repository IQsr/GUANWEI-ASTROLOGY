import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Juanshou } from '@/components/Juanshou';
import { EmailClosed } from '@/components/EmailClosed';
import { LoginForm } from '@/components/LoginForm';
import { Link } from '@/i18n/navigation';
import { emailOn } from '@/lib/email-switch';
import { safeNext } from '@/lib/journey';
import type { Reader } from '@/lib/identity';
import { serverLogin } from '@/lib/login.server';

/** 電郵登入：認領過書嘅人喺另一部機攞返啲書。noindex：私密層（架構 §9）。 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'login' });
  return { title: t('metaTitle'), robots: { index: false, follow: false } };
}

/* 逐個 session 唔同，唔准烘做靜態頁（見 shelf/page.tsx） */
export const dynamic = 'force-dynamic';

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const query = await searchParams;
  const t = await getTranslations('login');
  if (!emailOn()) return <EmailClosed title={t('title')} />;

  /* 問唔到就照出表單：寄信同入碼兩步都會再問一次，嗰度問唔到會停 */
  let reader: Reader | null = null;
  try {
    reader = await serverLogin().currentReader();
  } catch (error) {
    console.error('[login] page', error instanceof Error ? error.message : error);
  }
  const signedIn = reader !== null && !reader.isAnonymous;

  return (
    <main className="juan tai">
      <Juanshou back="shelf" title={t('title')} />
      {signedIn ? (
        <div className="banxin flex flex-col gap-6 text-body leading-[1.95]">
          <p>{t('already', { email: reader?.email ?? '' })}</p>
          <p>
            <Link href="/shelf" className="lian">
              {t('toShelf')}
            </Link>
          </p>
        </div>
      ) : (
        <>
          <div className="banxin flex flex-col gap-4 text-body leading-[1.95]">
            <p>{t('intro')}</p>
            {query.link === 'failed' ? <p className="text-ink">{t('linkFailed')}</p> : null}
          </div>
          <div className="banxin">
            <LoginForm next={safeNext(query.next)} />
          </div>
        </>
      )}
    </main>
  );
}
