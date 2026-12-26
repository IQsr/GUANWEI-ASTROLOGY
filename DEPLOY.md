# 上線：Supabase ＋ Vercel

> 呢份係**你做嘅步驟**。我做唔到嘅原因好簡單：開戶同貼 key 要你張憑證，
> 而嗰樣嘢唔應該經過對話。

---

## 零、先明白你而家解鎖緊乜

而家冇 DB 之下，六幕行得完，但**行完乜都冇留低**：
書齋永遠空、`/book/[id]` 永遠撈唔到嘢。

接咗 Supabase 之後解鎖：書齋、命書目錄同正文、未裁之頁、認領。

⚠ **同時亦都係四個 adapter 第一次真係行。**
`identity.server.ts`、`shelf.server.ts`、`juan.server.ts`、`chengshu.server.ts`
到今日為止一句都冇跑過 —— 判斷同文案全部抽咗出去測過，
但「接唔接得通」呢一半，只有你部 instance 答得到。

**所以預咗第一次會有嘢爆。** 下面第四節有一張對住嚟報錯嘅清單。

---

## 一、Supabase

### 1. 開一個 project

`supabase.com` → New project。地區揀近英國嗰個（`eu-west-2` London）。
資料庫密碼佢會叫你設一個 —— **嗰個唔使畀我，亦都唔使記落 repo**。

### 2. 跑 schema

SQL Editor → New query → 貼 `packages/db/migrations/0001_baseline.sql` 成個檔 → Run。

⚠ 呢個檔冇 `IF NOT EXISTS`，跑第二次會撞 "already exists"。
噉樣係**特登**嘅：一個靜靜雞跑得第二次嘅 migration，
就係一個你永遠唔知跑到邊一步嘅 migration。

（2026-09-30：原本 0001–0012 十二隻檔同 `all.sql` 合併成呢一個 baseline，
合併前逐項對比過兩個資料庫一模一樣。之後有改動由 `0002_…` 開始加。）

跑完應該見到 `Success. No rows returned`。

### 3. ⚠ 開匿名登入（最易漏嗰步）

Authentication → Sign In / Providers → **Anonymous Sign-ins** → 開。

漏咗呢步，成書會靜靜雞失敗 —— 因為 `keepBook()` 接住所有錯之後
回 `null`（唔擋住題名，架構 §8）。即係話你會見到六幕行得好地地，
但書架永遠係空，而**畫面上一個錯都唔會出**。

### 4. 攞兩條環境變數

Project Settings → API：

```
NEXT_PUBLIC_SUPABASE_URL       = Project URL
NEXT_PUBLIC_SUPABASE_ANON_KEY  = anon / public key
```

⚠ **仲有第三條，同 Supabase 無關但一定要入**（工單 H1 量到嘅）：

```
NEXT_PUBLIC_SITE_URL           = https://<你個 domain>
```

`lib/site.ts` 冇呢條就 fallback 去 `http://localhost:3000`。
唔入嘅話，全站 canonical、每個 OG URL、`sitemap.xml` 全部 37 條、
同 `robots.txt` 嗰句 `Sitemap:` —— **一律指住 localhost**。
藏經閣係全站唯一嘅流量入口，所以呢條漏咗等於個站收唔到錄。

⚠ 同一版嗰個 **service_role key 唔好掂**。佢 bypass 晒 RLS，
即係話 `packages/db` 嗰十五條 RLS 測試一次過失效，而個 app 會照樣行得好地地。
而家冇任何一段 code 用得著佢（要到 G3 Stripe webhook 先要）。

**唔好貼落對話、issue、截圖、或者任何 `NEXT_PUBLIC_` 開頭嘅變數度。**

---

## 一之二、Stripe（工單 G3）

⚠ **價錢而家係一個明顯假嘅數（US$1.00），而且 `PRICE.placeholder` 標住佢係假。**
真價錢未定 —— 先行 test mode 通條路。

1. `dashboard.stripe.com` → 右上角轆去 **Test mode**
2. Developers → API keys → 抄 **Secret key**（`sk_test_…`）做 `STRIPE_SECRET_KEY`
3. Developers → Webhooks → Add endpoint
   - URL：`https://<你個 domain>/api/stripe/webhook`
   - 事件：**只揀 `checkout.session.completed`**
   - 建立之後抄 **Signing secret**（`whsec_…`）做 `STRIPE_WEBHOOK_SECRET`

本機試嘅話唔使開 endpoint，用 CLI：

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

佢會印一條 `whsec_…` 出嚟 —— 嗰條先係本機用嗰條，同 dashboard 嗰條唔同。

⚠ **兩條 Stripe key 都唔好貼落對話、issue 或者截圖度**，同 service role key 一樣。
報錯就貼錯誤訊息本身。

⚠ **Webhook 係唯一發票嘅路。** 個人畀完錢之後返唔返到我哋版頁，我哋控制唔到
（熄 tab、斷線、撳返上一頁）。如果 endpoint 未開，佢畀咗錢但攞唔到書 ——
而 Stripe dashboard 嗰邊會見到一條一直紅嘅紀錄。

## 一之三、跑 migration（工單 G3 · G4）

新 project：SQL Editor 貼 `packages/db/migrations/0001_baseline.sql`，跑一次。

已經接咗 Supabase（線上嗰個 2026-09-30 已經係 baseline 嘅狀態）：**唔好再跑 baseline**。
之後加嘅 `0002_…` 起，順住跑未跑過嗰幾隻。

## 二、Vercel（2026-10-08 更新：試部署 `*.vercel.app`）

1. `vercel.com` → Add New → Project → Import 你個 GitHub repo
2. **Root Directory** 揀 `apps/web`（唔係 repo 根目錄）。Vercel 會自己認到 pnpm workspace，
   `packages/ziwei`、`packages/content` 會跟住裝
3. Framework 佢會自己認到 Next.js；Build Command、Install Command 留預設
4. **Environment Variables**（Production 同 Preview 都加；**自己喺 Vercel 度貼，唔好貼畀我**）：

   | 變數 | 值 | 而家要唔要 |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL | ✅ |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key | ✅ |
   | `NEXT_PUBLIC_SITE_URL` | `https://<你個項目>.vercel.app`（第一次 deploy 完先知，填完再 Redeploy 一次） | ✅ |
   | `STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`、`PAY_WEBHOOK_TOKEN` | 見一之二 | 開咗 Stripe 先加 |
   | `GUANWEI_TOKENS` | — | ❌ **唔好設**（設咗 `/tokens` 樣板頁會公開） |
   | `GUANWEI_INDEXABLE` | `1` | ❌ 試部署唔好設；正式域名上線先設（冇佢全站 `X-Robots-Tag: noindex`） |
   | `GUANWEI_EMAIL` | `1` | ❌ 寄信設定好先設（冇佢就收起「留電郵認領」同登入）。**開始收費之前一定要開** |

   ⚠ **service role key 唔使**（2026-09-29 起網站唔再用）。

5. Deploy
6. Deploy 完之後：
   - 抄個 `*.vercel.app` 網址，填返 `NEXT_PUBLIC_SITE_URL`，再撳 **Redeploy**
   - **Supabase** → Authentication → URL Configuration → **Redirect URLs** 加
     `https://<你個項目>.vercel.app/api/auth/callback`（漏咗認領信條連結會失效）
   - **Supabase** → Authentication → Emails → **SMTP Settings**：駁自己嘅寄信服務。
     唔駁嘅話，Supabase 只會寄信畀你個 organization 嘅成員，讀者認領同登入都收唔到信
   - Supabase → Authentication → Emails → **Magic link or OTP** 範本：加 `{{ .Token }}`（登入驗證碼）。
     漏咗嘅話封信只得連結，而連結只喺寄信嗰部瀏覽器開得到
   - Supabase → Authentication → Rate Limits：匿名登入每個 IP 每個鐘 **20**

`apps/web/vercel.json` 將 function 擺喺都柏林（`dub1`）：線上 Supabase 喺 `eu-west-1`（Ireland），
2026-10-09 經 Supabase connector 確認。換 project 就跟返佢嘅區。

Migration：線上 Supabase 已經跑到 `0006`（`0007` 見 git log）。新 project 就由 `0001_baseline.sql` 順住跑到最新。

Stripe webhook（開咗戶先做）：URL `https://<domain>/api/stripe/webhook`，
事件揀 **`checkout.session.completed`** 同 **`charge.refunded`**。

⚠ **Build Command 一定要係 `pnpm build`，唔係 `pnpm build && pnpm verify`。**

`verify` 係十四層驗收掃描 —— 佢會起一個 server、開一個 headless Chromium，
逐頁量闊度、動畫時序、有幾多個掣、有冇價錢出現過。
嗰啲喺 CI 同你部機跑，**喺 Vercel 上面跑唔到**（冇 Chromium）。
兩個指令特登分開就係為咗呢件事。

### 本機想跑埋十四層掃描

```bash
pnpm --filter @guanwei/web exec playwright install chromium   # 一次就夠
pnpm build
pnpm verify
```

---

## 三、跑完之後先試呢六樣

順住試，每一樣都試埋失敗嗰邊：

| | 試乜 | 應該點 |
|---|---|---|
| 1 | 開首頁 → 落款五步 → 成書 | 題名幕行完之後，本書下面有一行「讀下去」 |
| 2 | 撳「讀下去」 | 去到 `/book/<id>`，目錄列住 序 · 命宮 · 身宮與五行局 ＋ 十一章「未裁」 |
| 3 | 撳「序 · 你的命盤」 | 見到五段：章首、生辰、盤面、體系（版權頁）、留白 |
| 4 | 撳任何一章「未裁」 | 見到「這一頁還沒有裁開」，**唔係** 404、**唔係**正文 |
| 5 | 返 `/shelf` | 見到書脊，唔係空架，亦唔係「一時搵唔到」 |
| 6 | 「不知道時辰」再成書一次 | 書架多一條**虛線**書脊（待時辰），冇名 |

第 4 樣最緊要：嗰個係 paywall，而佢係 DB 嘅欄級權限擋住（`chapter_body()`），
唔係前端唔 render。如果你見到正文，即係 grant 出咗事 —— 即刻同我講。

---

## 四、預咗會撞到嘅嘢（對住嚟報）

| 症狀 | 多數係乜 |
|---|---|
| 六幕行得完，但書架永遠空、冇「讀下去」 | 匿名登入未開（第一節第 3 步），或者環境變數未入到 Production |
| `/shelf` 出「一時搵唔到」 | `shelf.server.ts` 接得通但 query 出錯。要 Vercel 嗰邊 function log |
| 目錄出到但撳入去一片白 | `chapter_body()` 嘅 grant。貼個 error 畀我 |
| 「認領」之後冇收到信 | Supabase 預設 SMTP 有好低嘅限額，要自己駁一個 |
| Supabase Table Editor 見唔到行 | 六張表全部 `force row level security` —— 冇 `auth.uid()` 就冇行。**呢個係啱嘅** |
| SQL Editor 跑 `0003` 嗰段撞權限 | 嗰度要喺 `auth.users` 上面開 trigger。貼個錯畀我，我改做另一條路 |

報錯嘅時候，**貼錯誤訊息本身**，唔好貼 key、唔好貼 URL 入面嘅 token。

---

## 五、⚠ 呢一步唔會解鎖嘅嘢

- **G3 收費** —— Stripe 未接。所有「裁開」撳落去會去到一版未做嘅 `/pay`
- **F4 未裁之頁** —— 而家係一句話，唔係毛邊（而且「一生播一次」嗰條仲未決）
- **G4 /account** —— 真刪除、匯出、重排，未做
- **H 線** —— 條款、私隱、上線稽核，未做

即係話：**呢一步之後個網行得通，但未收得錢，亦都未上得正式街。**
佢係一條你自己撳得入、send 得畀人試嘅連結 —— C10b 真人測試就係要呢樣。
