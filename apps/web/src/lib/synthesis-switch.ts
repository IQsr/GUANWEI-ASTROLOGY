/**
 * 綜合判讀層開關（docs/synthesis-switch-on-plan.md）：Vercel 環境變數 SYNTHESIS_BOOKS=1 先開，改完要 redeploy；只影響新書。
 * 起書、示範命書、本機預覽共用呢一個，免得訪客睇到嘅樣板同真書唔同（2026-12-30）。
 */
export const synthesisBooks = () => process.env.SYNTHESIS_BOOKS === '1';
