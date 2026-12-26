import 'server-only';
import { supabaseServer } from '@/lib/supabase.server';
import type { ChapterMeta, JuanPort } from '@/lib/juan-view';
import { lunarYearAt } from '@/lib/lunar-year';

/**
 * 命書嘅真 adapter（工單 F1）
 *
 * ⚠ 同 `identity.server.ts`、`shelf.server.ts` 一樣：**冇跑過**，所以冇判斷。
 * 撈唔到就 `throw` —— 上面 `contentsView()` 接住，出「一時搵不到」。
 *
 * ⚠ 正文一定要行 `chapter_body()`，唔可以 `select body`：
 * G1 將 `body` 呢一欄嘅權限收咗，未買嘅深度章會回 `null`。
 * **一個只靠前端唔 render 嘅 paywall，唔係 paywall。**
 *
 * ⚠ 而家實際上撈唔到嘢：題名之後本書未寫落 DB（E5 留低嗰條 backlog）。
 * 所以呢條路而家一定行到 `unavailable` —— 呢個係一個已知狀態，
 * 唔係一個壞咗嘅頁。
 */
/**
 * 未登入（連匿名 session 都冇）就當搵唔到。
 *
 * 0004（2026-10-08）收咗 anon 對表嘅權限：以前未登入讀表係 RLS 回空，
 * 依家係 permission denied —— 唔先問一句，打開人哋分享嘅書連結會變成「一時讀唔到」。
 */
async function signedIn(sb: ReturnType<typeof supabaseServer>): Promise<boolean> {
  const { data } = await sb.auth.getUser();
  return Boolean(data.user);
}

export function serverJuan(): JuanPort {
  return {
    async contents(bookId) {
      const sb = supabaseServer();
      if (!(await signedIn(sb))) return null;

      const { data: book, error } = await sb
        .from('books')
        .select('title, last_read_chapter')
        .eq('id', bookId)
        .maybeSingle();
      if (error) throw error;
      if (!book) return null;

      const { data: rows, error: chapterError } = await sb
        .from('chapters')
        .select('id, slug, title, ord, tier')
        .eq('book_id', bookId)
        .order('ord');
      if (chapterError) throw chapterError;

      /*
       * 裁開咗未（重新設計第三期）。之前目次淨係睇 `tier`，
       * 付完款之後深度章照樣寫住「未裁」。問同一個 `has_entitlement()`，
       * 同 `/pay` 嗰邊一樣 —— 唔喺前端自己估。
       */
      /* 2026-11-13：改問 `book_open()`（0013）= 有票，或者限時全開期間。`/pay` 照舊問 has_entitlement。 */
      const { data: cut, error: cutError } = await sb.rpc('book_open', { p_book: bookId });
      if (cutError) throw cutError;

      return {
        /* 未題名：畫面自己出「未題名」（messages `shelf.untitled`） */
        title: book.title ?? null,
        chapters: (rows ?? []) as ChapterMeta[],
        lastRead: book.last_read_chapter ?? null,
        cut: Boolean(cut),
      };
    },

    async body(bookId, slug) {
      const sb = supabaseServer();
      if (!(await signedIn(sb))) return null;
      const { data: row, error } = await sb
        .from('chapters')
        .select('id, slots')
        .eq('book_id', bookId)
        .eq('slug', slug)
        .maybeSingle();
      if (error) throw error;
      if (!row) return null;

      /* ⚠ 正文一定要行 `chapter_body()`；`slots` 就直接 select 得到（0006）。 */
      const { data, error: bodyError } = await sb.rpc('chapter_body', { p_chapter: row.id });
      if (bodyError) throw bodyError;
      /* 2026-11-12 舊版書刪晒之後，每本書每章都有成書時存低嘅 reading（0010） */
      let reading: unknown;
      if (data !== null) {
        const result = await sb.rpc('chapter_reading', { p_chapter: row.id });
        if (result.error) throw result.error;
        reading = result.data;
      }
      return { text: (data as string | null) ?? null, slots: (row.slots as string[]) ?? [], ...(reading ? { reading } : {}) };
    },

    async chart(bookId) {
      const sb = supabaseServer();
      if (!(await signedIn(sb))) return null;
      const { data, error } = await sb
        .from('books')
        .select('created_at, charts(payload)')
        .eq('id', bookId)
        .maybeSingle();
      if (error) throw error;
      const chart = Array.isArray(data?.charts) ? data?.charts[0] : data?.charts;
      if (!chart?.payload) return null;
      /* 寫書嗰個農曆年：同成書嗰陣畀 `annual()` 嘅年行同一個函數 */
      return { payload: chart.payload, year: lunarYearAt(new Date(data!.created_at as string)) };
    },

    async leads(bookId) {
      const sb = supabaseServer();
      if (!(await signedIn(sb))) return [];
      /* ⚠ 只開第一段同一句引文（0008）；全章正文照舊行 `chapter_body()` */
      /* 0012 v3：多咗英日新版首段（reading.localized） */
      const { data, error } = await sb.rpc('chapter_leads_v3', { p_book: bookId });
      if (error) throw error;
      return ((data ?? []) as { slug: string; lead: string | null; quote: string | null; international_lead: string | null; citations: string[] | null; en_lead?: string | null; ja_lead?: string | null }[]).map((r) => {
        const cites = r.citations ?? [];
        const localized = { ...(r.en_lead ? { en: { answer: r.en_lead, citations: cites } } : {}), ...(r.ja_lead ? { ja: { answer: r.ja_lead, citations: cites } } : {}) };
        return {
          slug: r.slug,
          lead: r.lead ?? '',
          quote: r.quote ?? null,
          ...(r.international_lead != null ? { internationalLead: r.international_lead } : {}),
          ...(r.citations != null ? { citations: r.citations } : {}),
          ...(Object.keys(localized).length ? { localized } : {}),
        };
      });
    },
  };
}
