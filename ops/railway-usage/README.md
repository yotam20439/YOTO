# railway-usage

The Railway cost numbers on the admin page (`/admin`, the "השימוש ב-Railway" panel).

A Railway **cron service** (`railway-usage`, hourly). It reads the project's usage from Railway's API, writes the
result to the database (`settings`, key `railway_usage`) and exits. The website only reads that row, so the public
site (`web`) holds no Railway token at all.

Variables on this service (never on `web`):

- `RAILWAY_API_TOKEN`: a **project token** for this project (Project Settings → Tokens). A workspace token also works,
  but a project token is enough and gives away less if it ever leaks. It is tried first as a project token.
- `DATABASE_URL`: `${{Postgres.DATABASE_URL}}`
- `RAILWAY_PROJECT_ID`: set by Railway itself.

Run by hand: `npm start`.
