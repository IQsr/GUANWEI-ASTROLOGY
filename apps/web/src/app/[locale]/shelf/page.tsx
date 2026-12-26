import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { Juanshou } from '@/components/Juanshou';
import { Shelf } from '@/components/Shelf';
import { emailOn } from '@/lib/email-switch';
import { shelfView } from '@/lib/shelf';
import { serverShelf } from '@/lib/shelf.server';
import { bookTitleFor } from '@/lib/japanese';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/**
 * 書齋（工單 E3 · 架構 §4 · 視覺系統 §8）
 *
 * ── 書齋同書架係同一個地方 ──
 *
 * 工單簿 v0.2 將原本嘅 F3 書架併咗入嚟。所以呢一版唔係「我嘅書列表」，
 * 佢係**第二本書嘅起點**：永遠有一條虛線書脊「＋ 新書」。
 *
 * noindex 無 OG：私密層（架構 §9）。
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'shelf' });
  return { title: t('metaTitle'), robots: { index: false, follow: false } };
}

/**
 * ⚠ 呢一版一定要 dynamic，唔可以靜態。
 *
 * G4 嗰陣量到：冇呢一行，`pnpm build` 會將呢一版**預先 render 咗**
 * 落 `.next/server/app/<locale>/…html`。
 *
 * 而家佢僥倖冇事，因為 build 期冇 Supabase 環境變數，`publicEnv()`
 * 喺掂到 `cookies()` 之前就掟咗 —— 即係話 Next 由頭到尾見唔到一個
 * dynamic API，於是安心噉將「一時搵不到」嗰版烘咗做靜態頁。
 *
 * 兩個後果，兩個都唔好：
 *
 *   一、環境變數行得通嗰陣，呢一版會喺 build 期撈一次資料 ——
 *       而 build 期冇人登入，所以最好嘅情況係又一版「搵不到」。
 *   二、**更差**：烘咗之後佢就係一版靜態頁，所有人、所有 session
 *       見到同一份 HTML，直到下次部署為止。
 *
 * 一版講緊「你嘅書」嘅頁，唔應該有一份大家共用嘅 HTML。
 */
export const dynamic = 'force-dynamic';

export default async function ShelfPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations('shelf');
  const tNav = await getTranslations('nav');
  const view = await shelfView(serverShelf(), { untitled: t('untitled'), newBook: t('newBook') });

  if (view.kind === 'unavailable') {
    /*
     * ⚠ 呢度唔會出一個空書架。
     *
     * 撈唔到你有幾多本書嗰陣，唔應該請你開多一本 ——
     * 所以呢個狀態亦都冇「＋ 新書」。
     */
    return (
      <main className="juan tai">
        <Juanshou title={t('title')} nav="shelf" />
        <p className="banxin text-body leading-[1.95] text-ink-2">{t('unavailable')}</p>
      </main>
    );
  }

  /*
   * 2026-10-15 第二版：成版就係間書房。標題、一句講呢度係乜、去藏經閣／設定嘅細 nav
   * 寫喺書櫃上面嗰幅暗牆（`Shelf` 嘅 `head`），唔再係黑底上面一行卷首。
   */
  const head = (
    <>
      <h1 className="font-semibold tracking-[0.16em]">{t('title')}</h1>
      <p>{t('intro')}</p>
      <nav className="flex gap-6 font-sans text-cap tracking-[0.18em]">
        <Link href="/lexicon" className="transition-colors duration-200">
          {tNav('lexicon')}
        </Link>
        <Link href="/account" className="transition-colors duration-200">
          {tNav('account')}
        </Link>
        {view.signedIn || !emailOn() ? null : (
          <Link href="/login" className="transition-colors duration-200">
            {t('login')}
          </Link>
        )}
      </nav>
    </>
  );

  return (
    <main className="juan zhai-ye">
      {/* 簡體：書脊上嘅名（包括留空時嘅「無名」）由繁體轉 */}
      <Shelf head={head} spines={view.spines.map((s) => ({ ...s, label: bookTitleFor(locale, s.label) }))} />

      {/*
        * 認領提示第二個位：第二次回訪，書架下面**一條界欄**（架構 §4）。
        * 唔擋路、撳唔走 —— 佢本來就唔阻住你。
        */}
      {!emailOn() ? (
        /* 留電郵收起咗：有未認領嘅書就一直講，因為冇第二個方法救 */
        !view.signedIn && view.spines.some((s) => s.kind !== 'new') ? (
          <p className="banxin mt-10 border-y jielan py-4 font-sans text-sm leading-[1.9] zhai-tixing">
            {t('onlyHere')}
          </p>
        ) : null
      ) : view.prompt ? (
        <p className="banxin mt-10 border-y jielan py-4 font-sans text-sm leading-[1.9] text-ink-3">
          {t('claimPrompt')}
          <Link href="/claim" className="ms-2 text-indigo transition-colors duration-[240ms] hover:text-ink">
            {t('claimLink')}
          </Link>
        </p>
      ) : null}
    </main>
  );
}
