# Things you need to do

Human action list. The agent cannot do these for you.

# Email Providers for OTP:
There should be some provision to include all three on rotation basis so that we do not exhaust the free limits. Some LLD patterns we must use to navigate this.
1. https://www.mailgun.com/pricing/
2. https://elasticemail.com/email-api-pricing
3. https://www.zoho.com/cpaas/pricing.html

# DB hosting platforms (postgres):
We need to have some way to migrate our database from one platform to another platform without any hassle. Or we will need to have some way to store user data into their own google drive.
1. https://layerbase.com/pricing

# GitHub CI is failing- check why and how to fix it.
https://github.com/adarsh27april/omnibus/actions/runs/46828238750/job/143278567422

# Before public launch

Pulled from `AGENTS.md` §10 and `docs/product-specs/12-release-and-cutover.md`.

-  [ ] Choose the hosting provider and region.
- [ ] Choose the public domain (product name is settled: Omnibus).
- [ ] Choose the license for the new code.
- [ ] Keep the written fork permission; tag the original `v1-original`; credit the author.
- [ ] Decide whether imports ship in v1 or v1.1.
- [ ] Decide whether accounts get multiple profiles.
- [ ] Decide the season/episode sub-model.

## Local environment (already done here)

- [x] Node 20+, pnpm, Docker
- [x] `.env` with `DATABASE_URL` and local secrets
- [x] `pnpm db:up`, `pnpm db:migrate`, `pnpm db:seed`
- [x] API on `:3001`, web app on `:5173`
