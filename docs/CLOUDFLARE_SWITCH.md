# Moving RentaFlow from Vercel to Cloudflare

Nothing here has been done yet. Until you follow it, the live site stays on
Vercel (branch `main`). Cloudflare work lives on the branch `cloudflare`.

All commands are for Windows PowerShell, from the project folder:

    cd "C:\Users\illegal boss\Desktop\rent website"

---

## Part A. Keeping the two versions in sync

Do this after every update to `main`.

1. `git checkout cloudflare`
2. `git merge main`
3. `npm install`
4. `npm ci --prefix server`
5. Put the update on the test link: `npm run cf:build`, then `npx wrangler deploy --env test`
6. Test with the demo account only. **The test link uses the real database.**
7. Go back: `git checkout main`, then `npm ci --prefix server`
   (the two branches use different Prisma versions, so this step matters)

Never merge `cloudflare` into `main`: that would put Prisma 6 on Vercel.

### If the merge reports a CONFLICT

Git lists the files. To cancel safely and change nothing: `git merge --abort`

To fix it, open each file and look for `<<<<<<<`, `=======`, `>>>>>>>`:

| File | Keep |
|---|---|
| `server/src/config/prisma.js`, `middleware/rateLimit.js`, `services/mailer.js`, `services/fontData.js`, `server/worker*.js`, `wrangler.jsonc` | the `cloudflare` version |
| `server/package.json` | `cloudflare`'s Prisma 6 lines, plus anything new from `main` |
| `server/package-lock.json` | either; then run `npm install --prefix server` |
| `server/prisma/schema.prisma` | the new tables/columns from `main`, with `engineType = "client"` at the top |
| anything else | normally `main`'s version |

Then: `git add .` and `git commit`

---

## Part B. Before switch day

- [ ] The test link works: landlord, secretary and tenant login, PDFs, document upload, History log
- [ ] A domain name (for example `rentaflow.com`) added to your Cloudflare account
- [ ] Paystack business account approved for **live** payments
- [ ] Brevo **API key** (Brevo > SMTP & API > API Keys). This is not the SMTP password
- [ ] Database password changed, then updated in **both** places: Vercel and Hyperdrive
      (Cloudflare dashboard > Storage & Databases > Hyperdrive > `rentaflow-db`)
- [ ] Hyperdrive **caching stays disabled** (it is off now). When it is on, a payment just
      recorded can be missing from balances for up to a minute
- [ ] Tell landlords and tenants the new address. **The installed app belongs to the old
      address**: everyone must open the new address and install again

---

## Part C. Switch day

Choose a quiet time. Keep Vercel running throughout.

### 1. Upgrade Cloudflare
- [ ] Workers & Pages > Plans > **Workers Paid** ($5/month). The production edition
      (3.3 MB) does not fit the free plan

### 2. Add the secrets (including live Paystack keys)
Each command asks for the value. Paste it there; never put it in a file or a chat.

    npx wrangler secret put JWT_SECRET
    npx wrangler secret put CLOUDINARY_URL
    npx wrangler secret put BREVO_API_KEY
    npx wrangler secret put MAIL_FROM
    npx wrangler secret put CLIENT_URL
    npx wrangler secret put CORS_ORIGINS
    npx wrangler secret put PAYSTACK_SECRET_KEY
    npx wrangler secret put PAYSTACK_PUBLIC_KEY

- `JWT_SECRET`: a new long random value (everyone logs in again at the new address anyway)
- `CLIENT_URL` and `CORS_ORIGINS`: the new address, for example `https://rentaflow.com`
- `PAYSTACK_...`: the **live** keys (`sk_live_...`, `pk_live_...`)

### 3. Switch payments on
In `wrangler.jsonc`, in the **top** `vars` section (not the one under `test`):

- [ ] `"PAYMENTS_ENABLED": "true"`
- [ ] `"PAYSTACK_ALLOW_LIVE": "true"` (live keys are refused without this)
- [ ] Leave `PAYMENTS_ENABLED` off on Vercel

### 4. Publish and connect the domain
- [ ] `git checkout cloudflare`, `npm install`, `npm ci --prefix server`
- [ ] `npm run cf:deploy`
- [ ] Workers & Pages > `rentaflow` > Settings > Domains & Routes > Add > **Custom domain**.
      Cloudflare sets the DNS record itself. If the domain currently points to Vercel,
      write down the old record first: you need it to roll back
- [ ] Paystack > Settings > API Keys & Webhooks > **Live** webhook URL:
      `https://YOUR-DOMAIN/api/v1/paystack/webhook`
- [ ] Login protection. The app's own limiter is off on Cloudflare, so this is **required**:
      your domain > Security > Security rules > Rate limiting rules. Path contains
      `/api/v1/auth/`, more than about 10 requests in 10 seconds from one IP, action Block

### 5. Test
- [ ] Landlord login; Overview and General Account figures match Vercel
- [ ] Secretary login; edit something small; it appears in the landlord's History log
- [ ] Tenant login; balance is right
- [ ] Download a receipt PDF: the Naira sign prints
- [ ] Upload and open a document
- [ ] "Forgot password" email arrives
- [ ] **One real small payment.** The app always charges the unit's full rent, so create a
      test unit with rent of N100 and a test tenant. Check that it is recorded **once**, that
      Paystack shows it, and that the landlord's payout is right. Then remove the test tenant's payment

### 6. Watch it for a few days
- [ ] Workers & Pages > `rentaflow` > Logs: look for errors
- [ ] Compare Paystack's payment list with Rent & Payments every day for the first week

---

## Part D. Rolling back to Vercel

Vercel uses the same database, so no records are lost.

1. In `wrangler.jsonc` set the top `PAYMENTS_ENABLED` to `"false"`, then
   `npx wrangler deploy`. New online payments stop within a minute
2. Check Paystack for payments made in the last hour. Record any that are missing by hand
3. Workers & Pages > `rentaflow` > Settings > Domains & Routes: remove the domain
4. Put back the old DNS record you wrote down (or simply send people to
   `https://smartrent-web.vercel.app`, which never stopped working)
5. People log in again. Everything else is as it was

Only one bad update? You don't need to leave Cloudflare:
`npx wrangler rollback` returns to the previous version.
