import { lunarFromSolarDate } from '@guanwei/ziwei';

/**
 * 某一刻屬於邊個農曆年（R-001：正月初一換年，唔係元旦，亦唔係立春）。
 *
 * `annual()` 收嘅係**農曆年**。2026-12-26 發現起盤一直畀緊 `getFullYear()`：
 * 元旦到年初一之間成嘅書會早咗一年 —— 流年干支、四化、虛歲全部錯，而且寫死咗喺書入面。
 *
 * ⚠ 「今日」用香港時間。農曆以東八區計日，而 server 行 UTC ——
 * 唔換嘅話年初一朝早八點前仲會當係舊年。
 *
 * ⚠ 成書（cast）同讀書（juan.server，用 `created_at`）一定要行同一個函數，
 * 否則正文同盤面會各講各嘅年。
 */
const HONG_KONG_OFFSET_MS = 8 * 60 * 60 * 1000;

export function lunarYearAt(at: Date): number {
  const d = new Date(at.getTime() + HONG_KONG_OFFSET_MS);
  const lunar = lunarFromSolarDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  if (!lunar.ok) throw new Error(lunar.message);
  return lunar.value.y;
}
