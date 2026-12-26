import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEGAL_VERSION } from '@/lib/legal';
import type { BookDraft } from '@/lib/chengshu';
import { lunarYearAt } from '@/lib/lunar-year';

const kept = vi.hoisted(() => ({ drafts: [] as BookDraft[], createdAt: '' }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/chengshu.server', () => ({
  castQuotaLeft: async () => null,
  serverChengshu: () => ({ create: async (d: BookDraft) => { kept.drafts.push(d); return 'test-book'; } }),
}));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'zh-Hant' }));
vi.mock('@/lib/supabase.server', () => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { created_at: kept.createdAt, charts: { payload: {} } }, error: null }) };
  return { supabaseServer: () => ({ auth: { getUser: async () => ({ data: { user: { id: 'r' } } }) }, from: () => query }) };
});

/* 2027 年初一 = 2027-02-06（香港時間） */
const CASES: [string, number][] = [
  ['2026-12-31T15:59:59Z', 2026],
  ['2027-01-01T00:00:00Z', 2026],
  ['2027-02-05T15:59:59Z', 2026], // 香港 23:59:59，仲係年三十
  ['2027-02-05T16:00:00Z', 2027], // 香港年初一零時
  ['2027-06-01T00:00:00Z', 2027],
];

describe('農曆年界：正月初一，唔係元旦', () => {
  beforeEach(() => { vi.useFakeTimers(); kept.drafts = []; });
  afterEach(() => vi.useRealTimers());

  it.each(CASES)('%s → %i', (iso, year) => expect(lunarYearAt(new Date(iso))).toBe(year));

  it.each(CASES)('讀書頁用成書時間 %s 計返同一年 %i', async (iso, year) => {
    kept.createdAt = iso;
    const { serverJuan } = await import('@/lib/juan.server');
    expect((await serverJuan().chart('b'))?.year).toBe(year);
  });

  it.each([
    ['2027-01-15T04:00:00Z', '二〇二六年是丙午年，你虛歲三十七'],
    ['2027-02-06T04:00:00Z', '二〇二七年是丁未年，你虛歲三十八'],
  ])('%s 起盤，「這一年」寫 %s', async (iso, slot) => {
    vi.setSystemTime(new Date(iso));
    const { castChart } = await import('@/app/[locale]/cast/actions');
    const { default: samples } = await import('./fixtures/sample-charts.json');
    const input = { ...samples[0]!.input, solar: { y: 1990, m: 5, d: 15 } };
    const r = await castChart({ ...input, timeBasis: 'birthplace', name: '年界', token: '11111111-1111-4111-8111-111111111111', terms: LEGAL_VERSION });
    expect(r.ok).toBe(true);
    const chapter = kept.drafts[0]!.chapters.find((c) => c.slug === '這一年')!;
    expect(JSON.stringify(chapter)).toContain(slot);
  }, 30_000);
});
