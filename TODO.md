# Things you need to do

Human action list. The agent cannot do these for you.

# Email Providers for OTP:
Chosen: **Resend** (ADR-036, `EMAIL_PROVIDER=resend`). Remaining human steps: create the API key,
verify a sending subdomain (e.g. `mail.omnibus.app`), and publish SPF, DKIM and DMARC.
Rotation across providers is deferred until volume justifies it; the links below are the options.
1. https://www.mailgun.com/pricing/
2. https://elasticemail.com/email-api-pricing
3. https://www.zoho.com/cpaas/pricing.html

# DB hosting platforms (postgres):
We need to have some way to migrate our database from one platform to another platform without any hassle. Or we will need to have some way to store user data into their own google drive.
1. https://layerbase.com/pricing

# GitHub CI — fixed (pnpm was pinned twice: action `version: 10` vs `packageManager`).
First green run: `659a6df`. History: https://github.com/adarsh27april/omnibus/actions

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
