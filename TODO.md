# Things you need to do

Human action list. The agent cannot do these for you.

## Unblock movie & web-series discovery

### First: your DNS is lying about TMDB

Checked from this machine: `api.themoviedb.org` and `www.themoviedb.org` both resolve to
`49.44.79.236`, which never accepts a connection (20 s timeout). Public resolvers return working
CloudFront addresses instead, so **TMDB itself is fine — the local resolver is the problem**.

Proof:

```bash
dig +short @1.1.1.1 api.themoviedb.org   # 13.224.245.x  (reachable)
dig +short @8.8.8.8 api.themoviedb.org   # 3.175.86.x    (reachable)
curl --resolve api.themoviedb.org:443:3.175.86.103 https://api.themoviedb.org/3/configuration
# {"status_code":7,"status_message":"Invalid API key..."}  ← the API is healthy
```

Fix it by pointing the Mac at a public resolver:

```bash
sudo networksetup -setdnsservers Wi-Fi 1.1.1.1 8.8.8.8
sudo dscacheutil -flushcache && sudo killall -HUP mDNSResponder
```

(Use `networksetup -listallnetworkservices` if your interface is not `Wi-Fi`. A VPN or phone
hotspot also works.) Undo with `sudo networksetup -setdnsservers Wi-Fi Empty`.

A temporary alternative is pinning the current CloudFront IP in `/etc/hosts`, but those addresses
rotate, so fixing DNS is the durable fix.

- [x] **TMDB API key** — added to `.env`; `GET /api/search` now reports `tmdb: ok` and movies and
      web series can be added from Discover. (DNS was set to `1.1.1.1` / `8.8.8.8` to make the API
      reachable; the steps above are kept in case the resolver resets.)

  How to get it:

  1. Create a free account at <https://www.themoviedb.org/signup>.
  2. Open <https://www.themoviedb.org/settings/api> and request an API key (developer use).
  3. Put it in `.env` (never commit `.env`):

     ```bash
     TMDB_API_KEY=your_key_here
     ```

  4. Restart the API (`pnpm dev`). `GET /api/health` stays the same; search's source report should
     change from `tmdb: disabled` to `tmdb: ok`.

  Until this is done, the manual workaround was intentionally skipped.

## Before public launch

Pulled from `AGENTS.md` §10 and `docs/product-specs/12-release-and-cutover.md`.

- [ ] Add the required TMDB attribution to the UI ("This product uses the TMDB API but is not
      endorsed or certified by TMDB." plus the TMDB logo) before any public deployment.
- [ ] Choose the transactional email provider (Resend / Postmark / SES) and the sending domain.
- [ ] Choose the hosting provider and region.
- [ ] Choose the public domain (product name is settled: Omnibus).
- [ ] Choose the license for the new code.
- [ ] Keep the written fork permission; tag the original `v1-original`; credit the author.
- [ ] Decide whether imports ship in v1 or v1.1.
- [ ] Decide whether accounts get multiple profiles.
- [ ] Decide the season/episode sub-model.

## Local environment (already done here)

- [x] Node 20+, pnpm, Docker
- [x] `.env` with `DATABASE_URL`, `REDIS_URL` and local secrets
- [x] `pnpm db:up`, `pnpm db:migrate`, `pnpm db:seed`
- [x] API on `:3001`, web app on `:5173`
