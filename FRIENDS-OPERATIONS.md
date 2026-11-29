# Friends' instance: how it runs

Live: https://spliit-friends.vercel.app (Vercel Hobby, functions in fra1) with Neon Free Postgres 18 in fra1,
added through the Vercel Marketplace. Set up 29 Nov 2026.

## Decisions (with re-check triggers)

| Decision | Premise | Re-check when |
|---|---|---|
| Deploy the `live` branch (a release tag), by CLI only; no Git auto-deploy | upstream `main` carries unreleased DB migrations | a new Spliit release appears |
| Env: `POSTGRES_*` (injected by Neon), `BASE_URL`, `DEFAULT_CURRENCY_CODE=EUR`; receipts, AI scan, group deletion off | basic splitting is all the friends need | friends ask for receipt photos (use R2 via `S3_UPLOAD_ENDPOINT`) |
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
