/**
 * 「留電郵」總開關（2026-12-26，Issac 拍板暫時收起）
 *
 * 未有網域同寄信服務，讀者填完電郵可能收唔到信。
 * 所以認領同登入預設收起，換成一句「本書只存在呢部瀏覽器」嘅提醒。
 *
 * 開返：SMTP 同驗證碼範本設定好（DEPLOY.md）→ Vercel 加 `GUANWEI_EMAIL=1` → redeploy。
 * ⚠ 開始收費之前一定要開：匿名讀者一清瀏覽器，畀咗錢嘅書都會冇。
 *
 * 淨係 server 讀到（冇 NEXT_PUBLIC）；client component 要由 server 傳落去。
 */
export function emailOn(): boolean {
  return process.env.GUANWEI_EMAIL === '1';
}
