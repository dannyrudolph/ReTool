# ReTool

A marketplace for machine shops to list and trade cutting tools. Shops list
tools they no longer need; other shops browse, search, and message each other
to set up trades or sales.

## Features

- Browse and search by manufacturer, part number, EDP, tool type, or free text.
- Manufacturer autocomplete from a curated list of ~70 cutting-tool brands.
- AI auto-fill of tool specs — enter manufacturer + part number/EDP, click
  *Auto-fill specs* and Claude takes a best-effort guess at flutes, material,
  coating, geometry, etc.
- Photo upload (camera-direct on phones).
- Built-in messaging between shops, threaded by listing.
- Lite identity — no passwords; shops are identified by their contact email.
- Mobile-friendly throughout: stacked layouts, touch-sized targets, no iOS zoom.

## Stack

- Node.js 22.5+ (uses built-in `node:sqlite` — no native build step)
- Express, multer, dotenv
- Anthropic SDK (`@anthropic-ai/sdk`) for the auto-fill endpoint
- Plain HTML/CSS/JS frontend, no framework

## Setup

```bash
cd retool
npm install
cp .env.example .env
# edit .env and add your ANTHROPIC_API_KEY (optional — site works without it,
# the auto-fill button just shows an error if the key is missing)
npm start
```

Open <http://localhost:3000>.

## Environment

| Var                 | Required | Default                     | Notes                                                              |
| ------------------- | -------- | --------------------------- | ------------------------------------------------------------------ |
| `ANTHROPIC_API_KEY` | for AI   | —                           | Without this, AI auto-fill is disabled. Everything else works.     |
| `ANTHROPIC_MODEL`   | no       | `claude-haiku-4-5-20251001` | Swap to a stronger model for better spec recall.                   |
| `PORT`              | no       | `3000`                      |                                                                    |

## Files

```
retool/
├─ server.js              Express server + node:sqlite + Anthropic
├─ package.json
├─ .env.example
├─ README.md
├─ public/
│  ├─ index.html          Browse + search
│  ├─ post.html           New listing form
│  ├─ listing.html        Single listing detail + message form
│  ├─ inbox.html          Threaded inbox keyed by email
│  ├─ styles.css          Mobile-first responsive styles
│  ├─ app.js              Shared frontend utilities
│  └─ manufacturers.js    Curated manufacturer list (edit to add brands)
└─ uploads/               Photos (gitignored)
```

## API

```
GET    /api/listings?q=&manufacturer=&tool_type=&status=
GET    /api/listings/:id
POST   /api/listings              (multipart: photo + form fields)
DELETE /api/listings/:id?email=…  (must match poster)
POST   /api/listings/:id/status   {email, status: available|traded|removed}

POST   /api/autofill              {manufacturer, part_number, edp}

POST   /api/messages              {listing_id, from_shop_name, from_email, body}
POST   /api/messages/reply        {listing_id, my_email, my_shop_name, other_email, body}
GET    /api/inbox?email=…
POST   /api/inbox/mark-read       {email, listing_id, other_email}
```

## Adding more manufacturers

Open `public/manufacturers.js` and append entries to the `MANUFACTURERS` array.
No rebuild needed — refresh the page.

## Security notes (prototype caveats)

Before opening this to the public internet you'd want:

1. **Email verification** (magic-link login) — without it anyone can post or
   message as any email address.
2. **Rate limiting / CAPTCHA** on `POST /api/listings`, `/api/messages`,
   and `/api/autofill` (the last one costs Anthropic tokens per call).
3. **File-upload hardening** — multer caps at 8 MB and accepts images only;
   in production you'd add virus scanning and probably off-box storage (S3).
4. **HTTPS** in production.

## Deploying

Single Node process + a SQLite file + an `uploads/` directory. Deploys
cleanly to anything with persistent disk:

- **Render** — connect repo, attach a 1 GB persistent disk, set
  `ANTHROPIC_API_KEY`. ~$1–7/month.
- **Railway** — connect repo, add a volume. Usage-based, typically ~$5/month.
- **Fly.io** — a small `fly.toml`, mount a volume. Free allowance covers
  small apps.
- **A VPS** — `npm install && npm start` behind nginx + systemd. Cheapest
  long-term (~$4–6/month).

**Not a fit:** Vercel/Netlify — they don't persist SQLite or uploaded photos
between requests. You'd need to swap to Postgres + S3 to use them.
