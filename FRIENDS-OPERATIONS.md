# Friends' instance: how it runs

Live: https://spliit-friends.vercel.app (Vercel Hobby, functions in fra1) with Neon Free Postgres 18 in fra1,
added through the Vercel Marketplace. Set up 29 Nov 2026.

## Decisions (with re-check triggers)

| Decision | Premise | Re-check when |
|---|---|---|
| Deploy the `live` branch (a release tag), by CLI only; no Git auto-deploy | upstream `main` carries unreleased DB migrations | a new Spliit release appears |
| Env: `POSTGRES_*` (injected by Neon), `BASE_URL`, `DEFAULT_CURRENCY_CODE=EUR`; receipts, AI scan, group deletion off | basic splitting is all the friends need | friends ask for receipt photos (use R2 via `S3_UPLOAD_ENDPOINT`) |
| Shared password (`SITE_PASSWORD`) instead of accounts; Web Push per device (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`) | owner wants only to keep strangers out (29 Nov 2026); SplitPro was the alternative if real accounts are needed | friends ask who changed what, or want real accounts |
| Anyone in the group can pick any name and edit any expense (no per-person identity) | same as Tricount: link holders get full access and "who are you" only sets defaults (tricount.com FAQ, checked 29 Nov 2026); every change notifies the others | a dispute about who changed what; then build personal codes (about 1 day) |
| Backup: private repo `Ansansan/spliit-friends-backup`, nightly `pg_dump` committed to git | Neon Free keeps 6 h history; artifacts expire in 90 days | the dump passes ~50 MB, or a run fails |

## Update to a new Spliit release

```bash
git fetch upstream --tags
git switch live && git merge --ff-only <new-tag>   # or rebase the vercel.json commit onto it
npx vercel@latest deploy --prod                     # the build runs prisma migrate deploy
curl https://spliit-friends.vercel.app/api/health/readiness
```

Run the backup workflow before an update: `gh workflow run nightly-backup -R Ansansan/spliit-friends-backup`.

## Known upstream bugs to tell the friends

- #670: removing a participant can delete every expense they paid. Never remove a participant.
- #678 / #691: editing an uneven split can rebalance or reset other amounts. Check amounts before saving.
- #681: currency/category selectors misbehave on iOS Safari.

## Our own changes (keep when merging upstream)

- `src/proxy.ts`, `src/lib/site-gate.ts`, `src/app/unlock/`, `src/app/api/unlock/`: password gate.
- `src/lib/push.ts`, `src/trpc/routers/push/`, `src/app/groups/[groupId]/notification-button.tsx`, push handlers at
  the end of `public/sw.js`, `PushSubscription` in `prisma/schema.prisma` + migration `20261129000000_add_push_subscriptions`,
  3 `notifyExpenseChange` calls in `src/lib/api.ts`, `Notifications`/`Unlock` keys in `messages/{en-US,es,zh-CN}.json`.
- Change the password: `npx vercel@latest env rm SITE_PASSWORD production`, add the new one, redeploy. Every device must
  type it again.
- Rotating VAPID keys breaks every subscription; friends must turn the bell on again.
- iPhone: push works only from the Home Screen app (iOS 16.4+).
