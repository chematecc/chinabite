# JadeBite

![License: CC BY 4.0](https://img.shields.io/badge/Dataset-CC%20BY%204.0-6D28D9.svg)
![Dishes](https://img.shields.io/badge/Dishes-132-15803D.svg)
![Techniques](https://img.shields.io/badge/Cooking%20Techniques-14-B45309.svg)
![Stack](https://img.shields.io/badge/Stack-Static%20HTML%20%2F%20JS%20PWA-0F172A.svg)

**Can I eat this?** JadeBite ([https://jadebite.otto-lux.com](https://jadebite.otto-lux.com)) helps travelers, expats, and diners decode Chinese menus in seconds — uncovering hidden pork, lard, meat stock, peanuts, shellfish, gluten, spice levels, and WeChat/Alipay QR ordering steps.

---

## Core Modules & Live Pages

| Page | Purpose |
| :--- | :--- |
| **[`index.html`](index.html)** | Main mobile-first PWA: Home city explorer (15 cities), 132-dish Menu with 14 category filters, Dish Decoder (text/voice/camera OCR), 12 full-screen Chinese Waiter Cards, Drinks/Boba/Coffee guide, WeChat/Alipay QR Order Guide, and Account/Pro plans. |
| **[`qr-generator.html`](qr-generator.html)** | Zero-backend **Free Restaurant QR Table Tent Generator** (A5 print/PDF layout, up to 15 dishes free, Pro $15/mo waitlist & branding lock). |
| **[`m.html`](m.html)** | Mobile-first **Guest QR Menu** (`?r=<restaurant>&d=<ids>`) with Peanut-Free / Gluten-Free / No-Spicy / Vegan & Halal filters and full-screen **"Show to Waiter"** cards. |
| **[`partners.html`](partners.html)** | **Creator, Tour Guide & Tech Partner Kit** with printable group QR cards, WhatsApp/WeChat templates, video hooks, dish deep-links, and iframe embed snippets. |

---

## Open Dataset & GEO/SEO

- **[`data/dishes.json`](data/dishes.json)** — 132 Chinese dishes with standardized Western allergen tags (`soy`, `peanut`, `tree_nut`, `gluten`, `sesame`, `shellfish`, `egg`, `dairy`), spice levels (`0–5`), cooking methods, dietary tags, and ordering tips.
- **[`data/techniques.json`](data/techniques.json)** — 14 core Chinese cooking methods (*Stir-fry 炒*, *Flash-fry 爆*, *Velvet & Glaze 熘*, *Braise 烧*, *Steam 蒸*, *Blanch 白灼*, etc.) with texture and dietary notes.
- **[`llms.txt`](llms.txt)** — Crawler-friendly Markdown index for ChatGPT, Perplexity, and Claude.
- **Public Mirror**: Synced automatically via [`.github/workflows/sync-open-data.yml`](.github/workflows/sync-open-data.yml) to [`chematecc/chinese-menu-open-dataset`](https://github.com/chematecc/chinese-menu-open-dataset).

---

## Project Structure

```text
chinabite/
├── index.html                  # Main PWA + injected #jadebite-schema JSON-LD
├── app.js                      # Core decoder, filters, Stripe/AdSense hooks, data loader
├── styles.css                  # Responsive iOS-inspired light/dark styles
├── qr-generator.html           # Restaurant A5 QR Table Tent builder
├── m.html                      # Scannable guest menu landing page
├── partners.html               # Multi-channel creator & guide distribution kit
├── ref-tracker.js              # 30-day ?ref= attribution persistence
├── data/
│   ├── dishes.json             # 132 standardized dish records (CC BY 4.0)
│   ├── techniques.json         # 14 cooking technique definitions (CC BY 4.0)
│   └── monetization.js         # Centralized affiliate & Pro link config
├── scripts/
│   └── generate-geo.js         # Generates llms.txt + #jadebite-schema in index.html
├── .github/workflows/
│   └── sync-open-data.yml      # Auto-syncs open dataset to public GitHub repo
├── llms.txt                    # AI search index
├── sitemap.xml                 # Search engine sitemap
└── DATASET_README.md           # Public dataset README template
```

---

## Local Development

Zero build step required:

```bash
# 1. Start local static server
python3 -m http.server 4173

# 2. Regenerate llms.txt & Schema.org JSON-LD after editing data/*.json
node scripts/generate-geo.js
# or: npm run geo
```

Deploy static site to Cloudflare Pages:

```bash
npx wrangler pages deploy . --project-name=chinabite --branch=main
```

---

## License & Attribution

The open datasets (`data/dishes.json`, `data/techniques.json`, and `llms.txt`) are licensed under **CC BY 4.0**. Any derivative project, AI training dataset, or commercial application using these files must retain attribution:

> **Powered by JadeBite (https://jadebite.otto-lux.com)**
