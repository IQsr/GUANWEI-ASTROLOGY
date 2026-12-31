import { it, expect } from 'vitest';
import { cast, type BirthInput } from '@guanwei/ziwei';
import { citation, synthYearBrief } from '@guanwei/content';
import { createBookChapters } from '@/lib/mingshu';
import { englishChapters } from '@/lib/english';
import { japaneseChapters } from '@/lib/japanese';
import { readingOf } from '@/lib/chapter-reading';

/* 給你的話跟最終版章節（2026-12-30）：以前書尾先寫好、財帛同這一年先換綜合判讀版，60 本有 7 本書尾同今年章講反。 */
const HAN = /[一-鿿]/;
const books = Array.from({ length: 24 }, (_, i) => {
  const input: BirthInput = { solar: { y: 1952 + ((i * 37) % 55), m: 1 + ((i * 5) % 12), d: 1 + ((i * 11) % 28) }, time: { h: (i * 7) % 24, min: 10 }, tz: 'Asia/Hong_Kong',
    place: { lng: 114.17, lat: 22.32, label: '香港' }, sex: i % 2 ? 'male' : 'female' };
  const c = cast(input);
  if (!c.ok) throw Error(c.code);
  return createBookChapters(c.value, { seed: `e${i}`, year: 2027, solar: input.solar, place: '香港', birthSex: input.sex, birthInput: input, synthesis: true })!;
});
const of = (book: (typeof books)[number], slug: string) => book.find((c) => c.slug === slug)!;

it('書尾「這一年」跟今年章總覽；冇總覽就唔講今年', () => {
  let checked = 0;
  for (const book of books) {
    const year = of(book, '這一年'), end = of(book, '給你的話');
    if (year.reading?.writer !== 'synthesis-v1') continue;
    const brief = synthYearBrief(year.reading.segments);
    expect(end.text.match(/這一年，[^；。]*/)?.[0] ?? null).toBe(brief);
    // 英日舊版快照都係同一句
    expect(end.reading!.international.text.match(/這一年，[^；。]*/)?.[0] ?? null).toBe(brief);
    if (brief) checked++;
  }
  expect(checked).toBeGreaterThan(10);
});

it('書尾講錢嗰段就係財帛章第一段嘅判斷，出處亦只跟嗰段', () => {
  let checked = 0;
  for (const book of books) {
    const money = of(book, '財帛').reading!, end = of(book, '給你的話').reading!;
    const seg = end.segments.find((s) => s.statements?.some((l) => l.source_ids[0] === 'epilogue.selected.財帛'));
    if (money.writer !== 'synthesis-v1' || !seg) continue;
    expect(seg.text).toBe(money.segments[0]!.statements!.filter((l) => l.kind !== 'evidence').map((l) => l.text).join(''));
    expect(seg.statements![0]!.citations).toEqual([...new Set(money.segments[0]!.statements!.flatMap((l) => l.citations))]);
    checked++;
  }
  expect(checked).toBeGreaterThan(10);
});

it('存檔資料照讀得返；冇編輯筆記；英日書尾冇譯漏', () => {
  for (const book of books) {
    for (const ch of book) if (ch.reading) expect(readingOf(ch.reading, ch.text), ch.slug).not.toBeNull();
    expect(book.map((c) => c.text).join('')).not.toMatch(/樣稿|選段/);
    for (const l of of(book, '給你的話').reading!.segments.flatMap((s) => s.statements ?? [])) for (const id of l.citations) expect(citation(id), id).not.toBeNull();
    // 英文書尾係由新中文譯，唔可以退返舊版快照（舊版第一格係「結論」）
    const at = book.findIndex((c) => c.slug === '給你的話');
    expect(englishChapters(book)[at]!.map((s) => s.text).join(' ')).not.toMatch(HAN);
    expect(englishChapters(book)[at]!.map((s) => s.slot)).toEqual(of(book, '給你的話').slots);
    const ja = japaneseChapters(book)[at]!.find((s) => s.slot === '時間');
    if (ja) expect(ja.text).toMatch(/[ぁ-ん]/);
  }
});

it('synthYearBrief：揀啱方面，身體唔做慢一步', () => {
  const brief = (text: string) => synthYearBrief([{ statements: [{ text, source_ids: ['syn.year.overview'] }] }]);
  expect(brief('今年整體來看：有轉好機會的是「收入」；要放慢、多留神的是「身體」「工作」。下面逐項講原因。')).toBe('這一年，力氣放在錢的安排，工作慢一步');
  expect(brief('今年整體來看：有機會、同時要防的是「收入」；要放慢、多留神的是「身體」。下面逐項講原因。')).toBe('這一年，錢的安排進退都要想清楚');
  expect(brief('今年整體來看：要放慢、多留神的是「長輩、上司」「身體」。下面逐項講原因。')).toBe('這一年，和長輩、上司之間的事慢一步');
  expect(synthYearBrief([{ statements: [{ text: '今年…', source_ids: ['x'] }] }])).toBeNull();
});
