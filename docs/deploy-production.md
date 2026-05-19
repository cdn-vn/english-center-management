# EduFlow — Production Deploy Runbook

> Owner: harrynggg · Issue: [#24](https://github.com/harrynggg/english-center-management/issues/24)
> Last reviewed: 2026-05-19
> Status: **awaiting first human-driven provision**

This runbook describes how to provision and operate EduFlow's production
environment on Vercel + Supabase. It assumes you are running it for the first
time; once values are filled in `.pms/product.yml` (`production_deploy:` block)
this file becomes the steady-state operations reference.

---

## 1. Target Architecture

| Concern         | Provider | Region                          | Notes                                              |
| --------------- | -------- | ------------------------------- | -------------------------------------------------- |
| Edge / SSR      | Vercel   | `sin1` (Singapore)              | Closest Vercel region to Vietnam users             |
| Database / Auth | Supabase | `ap-southeast-1` (Singapore)    | Same continent as primary user base                |
| DNS / TLS       | Vercel   | n/a                             | Auto via Vercel-managed cert                       |
| Auto-deploy     | Vercel   | `main`                          | Push to `main` triggers production deploy          |

The host names are intentionally close (sin1 ↔ ap-southeast-1) so DB latency
stays under ~5ms.

---

## 2. Prerequisites (one-time per operator)

| Tool         | Install                                              |
| ------------ | ---------------------------------------------------- |
| Node.js 20 LTS | `nvm install --lts`                                |
| Vercel CLI   | `npm install -g vercel`                              |
| Supabase CLI | `npm install -g supabase`                            |
| GitHub CLI   | `brew install gh` / `apt install gh` then `gh auth login` |

Accounts needed:

- Vercel team owner or member with **deploy** permission for `eduflow`.
- Supabase organisation owner.
- GitHub admin on `harrynggg/english-center-management`.

---

## 3. First-time Provisioning (manual checklist)

There is a guided script at [`scripts/deploy-setup.sh`](../scripts/deploy-setup.sh)
that walks every step interactively. The list below is the same flow in case
the script cannot run (e.g. headless CI).

### 3.1 Link the Vercel project

```bash
vercel login
vercel link --project eduflow            # creates .vercel/ in repo (gitignored)
vercel git connect https://github.com/harrynggg/english-center-management
```

What this does:

- Creates the Vercel project named `eduflow` (if missing).
- Connects the GitHub repo so any push to `main` auto-deploys.
- Adds `sin1` as the only serverless region (driven by `vercel.json`).

### 3.2 Create the Supabase production project

```bash
supabase login
supabase projects create eduflow-prod \
  --region ap-southeast-1 \
  --db-password '<STRONG-PASSWORD>'
```

Copy the printed `project-ref` (e.g. `abcdefghijklmno`) — you'll need it twice
more.

### 3.3 Link & push migrations

```bash
supabase link --project-ref <project-ref>
supabase db push     # applies every file in supabase/migrations/
```

Run `supabase migration list` afterwards to confirm every local migration shows
as applied remotely.

### 3.4 Set environment variables on Vercel

Every variable listed in [`.env.production.example`](../.env.production.example)
must be present in the Vercel **production** scope. The minimum that MUST be
real (not placeholders) for the first deploy:

| Variable                       | Source                                    |
| ------------------------------ | ----------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`     | Supabase dashboard → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase dashboard → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY`    | Supabase dashboard → Project Settings → API |
| `SUPABASE_DB_URL`              | `postgresql://postgres:<db-pwd>@db.<ref>.supabase.co:5432/postgres` |
| `NEXT_PUBLIC_APP_URL`          | Vercel-assigned domain                    |
| `AUTH_HOOK_SECRET`             | `openssl rand -hex 32`                    |
| `HEALTH_CHECK_TOKEN`           | `openssl rand -hex 16`                    |

Set each with:

```bash
vercel env add NEXT_PUBLIC_SUPABASE_URL production
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production
vercel env add SUPABASE_SERVICE_ROLE_KEY production
vercel env add SUPABASE_DB_URL production
vercel env add NEXT_PUBLIC_APP_URL production
vercel env add AUTH_HOOK_SECRET production
vercel env add HEALTH_CHECK_TOKEN production
```

The following are required by code paths gated on feature flags and are
**TBD until vendor onboarding completes**. Add them as soon as available:

```bash
vercel env add ZALO_OA_APP_ID production
vercel env add ZALO_OA_APP_SECRET production
vercel env add ZALO_OA_ACCESS_TOKEN production
vercel env add ZALO_OA_REFRESH_TOKEN production
vercel env add ZALO_OA_WEBHOOK_SECRET production
vercel env add MISA_API_BASE_URL production
vercel env add MISA_API_KEY production
vercel env add MISA_TENANT_ID production
```

### 3.5 Trigger the first deploy

```bash
vercel --prod
```

…or push any commit to `main` and watch the Vercel deployments tab.

### 3.6 Update `.pms/product.yml`

After provisioning, replace the `TBD` placeholders in the `production_deploy`
block of `.pms/product.yml`:

```yaml
production_deploy:
  platform: vercel
  status: live
  production_url: https://<real-domain>
  region: ap-southeast-1
  vercel:
    project_name: eduflow
    project_id: <prj_xxxxxxxxxxxxxxxx>
    region: sin1
    auto_deploy_branch: main
  supabase:
    project_ref: <real-ref>
    region: ap-southeast-1
    db_url: postgresql://postgres:***@db.<real-ref>.supabase.co:5432/postgres
```

Open a follow-up PR with the change so the registry stays in source control.
Never commit raw secrets — only IDs and URLs are safe.

---

## 4. Post-deploy Verification

| # | Check                                                                | How                                                                                          |
| - | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1 | Vercel deployment succeeded                                          | Vercel dashboard → `eduflow` → Deployments → newest entry shows green                        |
| 2 | Production URL returns HTTP 200                                      | `curl -fsSL -o /dev/null -w '%{http_code}\n' "$NEXT_PUBLIC_APP_URL"` → `200`               |
| 3 | `/api/health` endpoint healthy                                       | `curl -fsSL "$NEXT_PUBLIC_APP_URL/api/health"` → `{"status":"ok"}`                          |
| 4 | Supabase region correct                                              | Supabase dashboard → Project Settings → General → Region shows `Southeast Asia (Singapore)` |
| 5 | Auto-deploy works                                                    | Push a no-op commit to `main` → confirm new Vercel deployment fires within ~10s              |
| 6 | Migrations applied                                                   | `supabase migration list` (linked to prod) — all rows show `applied`                         |

If any of the above fails, capture the exact error in a new GitHub issue with
label `production-incident` and follow §6.

---

## 5. Steady-state Operations

- **Deploys** are automatic on every merge to `main`. Preview deploys spin up
  for every PR.
- **DB migrations** must be authored in `supabase/migrations/` and applied via
  `supabase db push` against the prod-linked CLI **before** the matching code
  hits `main`. Never deploy code that depends on an unmigrated column.
- **Env var changes**: use `vercel env add` / `vercel env rm`. Trigger a
  redeploy after rotation via `vercel --prod` or by pushing an empty commit.
- **Backups**: Supabase auto-snapshots daily on the Pro tier. Verify the
  retention policy in dashboard → Database → Backups.

---

## 6. Rollback Procedure

Front-end / SSR rollback (Vercel) takes < 30 seconds:

1. Vercel dashboard → `eduflow` → Deployments.
2. Find the last known-good deployment (green check, before the incident).
3. Click "…" → **Promote to Production**.
4. Confirm — production traffic instantly serves the older bundle.

Database rollback (Supabase) is irreversible past the migration boundary and
must be done carefully:

1. Identify the offending migration filename in `supabase/migrations/`.
2. Author a NEW migration that undoes the change (drop column, restore index,
   etc.). Do **not** delete the broken migration file — that breaks history.
3. Apply via `supabase db push`.
4. If the data is corrupted: restore from the most recent Supabase backup via
   dashboard → Database → Backups → Restore.

Always pair an app rollback with a migration-compat check: if the rolled-back
code expects an older schema, you may need to also revert the schema.

---

## 7. Open Items (pending human)

The script and this doc prepare every artifact, but the actual provisioning
must be done by a human with the right accounts. The following ACs from
issue #24 remain pending until that happens:

- [ ] Run `scripts/deploy-setup.sh` end-to-end with real credentials.
- [ ] Replace `TBD` placeholders in `.pms/product.yml` → `production_deploy:`.
- [ ] Confirm production URL returns 200 (verification #2 above).
- [ ] Obtain Zalo OA credentials and add to Vercel env.
- [ ] Obtain Misa/Bravo API keys and add to Vercel env.
- [ ] Re-run this checklist and tick all boxes in §4.

---

## 8. References

- Vercel docs: <https://vercel.com/docs/cli>
- Supabase CLI: <https://supabase.com/docs/reference/cli/introduction>
- Vercel + Supabase integration: <https://vercel.com/integrations/supabase>
- `vercel.json` schema: <https://vercel.com/docs/projects/project-configuration>
- Issue tracking: [#24](https://github.com/harrynggg/english-center-management/issues/24)
