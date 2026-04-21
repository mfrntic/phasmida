# Stitch Prompt: Phasmida Phase 0 — Direct Shop

## Purpose
Design a modern, minimalist, and highly original **hybrid platform** for **Phasmida** — a stick insect brand that combines a curated direct shop, educational knowledge base, and community building. The site takes a **holistic approach**: it does not just sell insects and gear, it teaches people how to understand, care for, and appreciate these remarkable creatures. Commerce, knowledge, and community live side by side.

**Phase 0 scope**: Phasmida is the only seller. There are no partner sellers, no marketplace split payments, no moderation queues, no trust ladders. This is a **direct shop** with a strong educational component. The architecture is designed to be extensible — a controlled multi-seller marketplace ("Burza") can be layered on later — but Phase 0 is intentionally simple.

Market positioning: **EU-friendly (HR + EN)**, with no global expansion scope outside EU. Croatian is default, English as second language (EN can launch after initial weeks if needed).

Launch species: **Medauroidea extradentata** (Vietnamese/Korean stick insect). The architecture must support adding more species over time.

Commercial model (Phase 0):
- **Trgovina (Shop)** is the single sales channel. Phasmida is the only seller.
- Products: live stick insects, eggs, equipment, starter kits, branded care essentials.
- Payment: **Stripe standard** (no split payments, no escrow — money goes directly to Phasmida).
- No platform fee mechanics — this is direct retail with in-house margins.
- Order flow: PAID → SHIPPED → COMPLETED (simple, no settlement timers).

The platform also supports:
- a rich species wiki and educational content hub as a core differentiator
- an official Discord community channel for beginner support, announcements, and retention
- contextual cross-linking between products and educational content

Fulfillment model (Phase 0):
- Phasmida packs and ships all orders directly. No third-party fulfillment complexity.
- Live insect shipping rules: Monday–Wednesday only, seasonal packing guidelines (heat/cold protection), live arrival guarantee.
- Delivery methods: personal pickup, personal delivery, Croatian Post / GLS / courier.
- Order tracking: simple email notifications (order confirmed, shipped with tracking number, delivered).

The brand ethos is rooted in responsible, informed insect-keeping with a contemporary, Korean-inspired minimalist aesthetic.

## Holistic Philosophy
This is not a typical webshop. The site is built around the idea that **buying an insect is the beginning of a relationship, not a transaction**. Every screen should reflect this:
- Education is never hidden behind a menu — it surfaces contextually.
- Products always link to relevant care knowledge.
- Knowledge articles always link to relevant products (when appropriate, never forced).
- The user journey flows naturally between learning and buying.
- A first-time visitor should leave feeling smarter, even if they buy nothing.

## Core UX Goals
- Build trust for beginners through visible expertise and transparency.
- Make buying simple and clear with minimal friction.
- Combine commerce and education in one holistic, seamless experience.
- Keep the catalog intentionally small at launch, with a scalable structure for adding more species later.
- Support bilingual experience (Croatian and English) with Croatian as default.
- Keep the design original and distinctive, while staying minimalist.
- Make the Wiki and Learn sections first-class citizens, not afterthoughts.
- Keep navigation shallow and beginner-friendly.

## Language and Localization
- Website must support **Croatian (HR)** and **English (EN)**.
- Default language on first load must be **Croatian**.
- Include clear language switcher in header (HR | EN), visible on desktop and mobile.
- Ensure key e-commerce and educational flows are fully localized in both languages:
  - navigation
  - product names and descriptions
  - checkout-related labels and trust cues
  - educational content structure (guides/wiki/blog)
- Keep URLs and information architecture localization-ready for future scaling.
- EN version can launch after initial weeks — HR is priority for day 1.

## Brand and Visual Direction
- Nature-inspired, fresh, modern, premium but friendly.
- Avoid clutter and "pet shop overload".
- Use organic shapes, subtle textures, macro insect photography, and a calm earthy palette (moss green, bark brown, soft sand, leaf highlights).
- Typography should feel editorial and modern, with strong readability.
- Mobile-first and fast-scanning layout.

## Originality Guardrails
- Do not generate a generic storefront layout used by typical e-commerce templates.
- Keep a curated, art-directed composition with strong negative space.
- Prefer fewer sections with stronger visual impact instead of many repetitive blocks.
- Use asymmetry carefully to create personality while preserving clarity.
- Visual language should feel contemporary and premium, not rustic-craft cliche.

## Visual Foundation
### Color Palette (Jungle + Earth)
Use this as the base token set:

- `--forest-900`: `#1E2A1F` (deep jungle green, primary text on light backgrounds)
- `--forest-700`: `#2F4A34` (main brand green)
- `--leaf-500`: `#5F8A4A` (accent green for highlights)
- `--moss-300`: `#A9BE8B` (soft supportive green)
- `--bark-700`: `#5C4632` (warm brown for headings/details)
- `--bark-500`: `#7A6046` (secondary brown accent)
- `--sand-200`: `#E8DECB` (warm neutral background)
- `--ivory-dust`: `#F4EEDC` (dirty off-white/yellowish base surface)
- `--fog-100`: `#F8F5EC` (light section contrast)
- `--alert-amber`: `#C28A2C` (stock/notice accents)

Usage rules:
- Keep 70% of surfaces in `--ivory-dust`, `--fog-100`, and `--sand-200`.
- Use greens for primary actions and navigational emphasis.
- Use browns for depth, framing, and product detail accents.
- Reserve `--alert-amber` for alerts and low-stock/important states only.

### Typography (Web-Optimized, Slightly Informal, Highly Readable)
- Primary UI/body font: **Nunito Sans** (friendly, readable, strong Croatian character support)
- Heading font: **Alegreya Sans** (human tone, soft personality, still clean)
- Fallback stack: `"Nunito Sans", "Alegreya Sans", "Segoe UI", sans-serif`

Type guidance:
- Body text minimum: 16px
- Long-form educational text: 17-18px with generous line-height
- Button/CTA text: medium to semibold, never all-caps for long labels
- Preserve clear rhythm: distinct spacing scale and consistent heading hierarchy

## Baseline UX Guidelines
- Keep navigation shallow and beginner-friendly (max 2 levels before product/guide detail).
- Always show a trust cue near primary conversion points (Add to Cart, Checkout).
- Pair each commerce section with a contextual learning link ("How to care", "Before you buy").
- Use plain-language labels first, expert terms second.
- Keep product card density low: prioritize clarity over quantity.
- Provide immediate visibility of availability, care difficulty, and beginner suitability.
- Ensure language switch is persistent and does not reset cart/session context.
- Keep first-screen messaging focused on one value proposition and one primary action.

## Bilingual Microcopy Starter (HR/EN)
Use or adapt these starter labels so Stitch preserves tone consistency.

| Context | HR (default) | EN |
|---|---|---|
| Main CTA | Započni s paličnjacima | Start with stick insects |
| Secondary CTA | Saznaj kako krenuti | Learn how to begin |
| Category | Živi kukci | Live insects |
| Category | Oprema za insektarij | Insectarium equipment |
| Category | Starter paketi | Starter kits |
| Trust cue | Sigurna dostava i jasne upute za početnike | Safe delivery and clear beginner guidance |
| Trust cue | Živi dolazak garantiran | Live arrival guaranteed |
| Stock | Na zalihi | In stock |
| Stock | Trenutno nedostupno | Currently unavailable |
| Notify me | Obavijesti me kad stigne | Notify me when available |
| Learn link | Vodič za početnike | Beginner guide |
| Cart | Dodaj u košaricu | Add to cart |
| Checkout | Nastavi na plaćanje | Proceed to checkout |
| Nav: Shop | Trgovina | Shop |
| Nav: Wiki | Wiki | Wiki |
| Nav: Learn | Naučite | Learn |
| Nav: Community | Zajednica | Community |
| Species profile CTA | Cijeli profil | Full profile |
| Buy from profile | Kupite ovu vrstu | Buy this species |
| Beginner prompt | Ne znate odakle početi? | Don't know where to start? |
| Reading time | min čitanja | min read |
| Guide tag | Vodič | Guide |
| Article tag | Članak | Article |
| Search placeholder | Pretražite wiki... | Search the wiki... |
| Delivery: shipping | Dostava kursom/poštom | Courier/postal delivery |
| Delivery: pickup | Osobno preuzimanje | Personal pickup |
| Delivery: live rules | Slanje živih kukaca: pon–sri | Live insect shipping: Mon–Wed |

## Reference Constraint
- Inspired by the **idea** behind insektenliebe.com.
- Do **not** copy the design.
- Create a cleaner, more curated, more modern interface with fewer products and better storytelling.

## Site Structure

### 0) Navigation Taxonomy and Sitemap

#### 0a) Canonical Navigation Taxonomy

1. `home`
   - HR label: `Naslovnica`
   - EN label: `Home`
   - URL: `/`
   - Nav level: top-level

2. `shop`
   - HR label: `Trgovina`
   - EN label: `Shop`
   - URL: `/trgovina` (HR), `/shop` (EN)
   - Nav level: top-level
   - Purpose: single sales channel (Phasmida direct)

3. `wiki`
   - HR label: `Wiki`
   - EN label: `Wiki`
   - URL: `/wiki`
   - Nav level: top-level
   - Purpose: species profiles and insectarium knowledge base

4. `learn_hub`
   - HR label: `Naučite`
   - EN label: `Learn`
   - URL: `/nauci` (HR), `/learn` (EN)
   - Nav level: top-level
   - Purpose: educational hub (guides + blog)

5. `about`
   - HR label: `O nama`
   - EN label: `About`
   - URL: `/o-nama` (HR), `/about` (EN)
   - Nav level: utility/footer

6. `help`
   - HR label: `Pomoć`
   - EN label: `Help`
   - URL: `/pomoc` (HR), `/help` (EN)
   - Nav level: utility/footer + optional top-level desktop

7. `cart`
   - HR label: `Košarica`
   - EN label: `Cart`
   - URL: `/kosarica` (HR), `/cart` (EN)
   - Nav level: utility icon in header

8. `community`
   - HR label: `Zajednica`
   - EN label: `Community`
   - URL: `/zajednica` (HR), `/community` (EN)
   - Nav level: utility/footer + CTA surface
   - Note: primary destination is official Discord invite flow

#### 0b) Canonical Sitemap Tree (Phase 0)

1. `/` (`home`)
2. `/trgovina` (HR) or `/shop` (EN) (`shop`)
3. `/trgovina/zivi-kukci` — Live insects & eggs
4. `/trgovina/oprema` — Equipment & terrariums
5. `/trgovina/starter-paketi` — Starter kits & bundles
6. `/trgovina/proizvod/{product-slug}` — Product detail
7. `/wiki` (`wiki`)
8. `/wiki/vrsta/{species-slug}` (HR) or `/wiki/species/{species-slug}` (EN)
9. `/nauci` (HR) or `/learn` (EN) (`learn_hub`)
10. `/nauci/vodici` (HR) or `/learn/guides` (EN)
11. `/nauci/blog` (HR) or `/learn/blog` (EN)
12. `/o-nama` (HR) or `/about` (EN)
13. `/pomoc` (HR) or `/help` (EN)
14. `/zajednica` (HR) or `/community` (EN) → Discord invite/landing

#### 0c) Header Navigation Spec (Desktop)
Header must include these zones in this order:

1. Left: logo (links to `/`)
2. Center primary nav: `Trgovina` · `Wiki` · `Naučite`
3. Right utility: `HR | EN`, search icon, cart icon

Rules:
- Do not place `O nama`, `Pomoć` in center primary nav.
- Surface `O nama`, `Pomoć`, and `Zajednica` in utility dropdown and footer.
- If space allows on wide desktop, `Pomoć` may appear as right-side text link.

#### 0d) Mobile Navigation Spec
Use hamburger drawer with this exact order:

1. `Trgovina`
2. `Wiki`
3. `Naučite`
4. `O nama`
5. `Pomoć`
6. `Zajednica`
7. Language switch (`HR | EN`)

Utility row remains visible in header: search + cart.

#### 0e) Shop Navigation and Categories
Shop sub-navigation categories:

1. `Živi kukci i jaja` → `/trgovina/zivi-kukci`
2. `Oprema i terariji` → `/trgovina/oprema`
3. `Starter paketi` → `/trgovina/starter-paketi`

Simple, flat. No deep taxonomy for Phase 0.

#### 0f) Learn Navigation Mapping
Learn structure exposes 3 entry points:

1. Learn hub landing (`/nauci` or `/learn`)
2. Beginner guides index (`/nauci/vodici` or `/learn/guides`)
3. Blog index (`/nauci/blog` or `/learn/blog`)

Wiki is a standalone top-level node, not nested under Learn in primary nav.

#### 0g) Breadcrumb Rules
Enable breadcrumbs on all pages except homepage.

1. Product detail: `Naslovnica > Trgovina > [Kategorija] > [Proizvod]`
2. Species profile: `Naslovnica > Wiki > [Vrsta]`
3. Guide detail: `Naslovnica > Naučite > Vodiči > [Naziv vodiča]`
4. Blog post: `Naslovnica > Naučite > Blog > [Naslov članka]`

#### 0h) Navigation Copy Rules
- Use beginner-first labels in primary nav.
- Keep one canonical HR label and one canonical EN label per route ID.
- Keep primary nav item count to 3 core entries for focus and clarity.

---

### Homepage Section Blueprint (strict order)
The homepage must follow this exact sequence. Do not add extra sections or reorder.

**Section 1 — Hero (full viewport height)**
- Large cinematic hero featuring **Medauroidea extradentata** specifically.
- Immersive, atmospheric macro photography with gentle overlay.
- One bold headline (HR default), one primary CTA ("Započni s paličnjacima"), one secondary CTA ("Saznaj kako krenuti").
- Minimal nav bar overlaid on hero: logo left, Trgovina · Wiki · Naučite center, language switcher + cart icons right.

**Section 2 — Brand intro (short)**
- 2-3 sentences positioning Phasmida as a holistic insect-keeping brand.
- Editorial centerpiece, not a small filler block.
- Typography visibly larger than standard body copy (target 24-32px desktop, 20-24px mobile).
- Centered horizontally with generous whitespace above/below.
- Bright white/ivory background.
- Subtle organic line-art watermark behind text (stick insect or leaf-inspired), low opacity, decorative only.
- Warm, confident tone. No bullet lists. Pure editorial feel.

**Section 3 — Two categories**
- Exactly two large visual cards: **Živi kukci** and **Oprema za insektarij**.
- Each card routes to the corresponding shop category.
- Background image, category name, and short descriptor.
- Generous sizing with hover state.

**Section 4 — Featured products (max 4)**
- Curated row of up to 4 products currently available.
- Each card: photo, name, species tag, price, care difficulty badge, stock indicator.
- "Pogledaj sve proizvode" link at end.

**Section 5 — Species spotlight**
- Highlight **Medauroidea extradentata** as the flagship species.
- Large illustration or photo, key stats (difficulty, lifespan, temperament), and "Cijeli profil" CTA linking to its wiki page.
- Bridges shop and wiki — showing the species is both purchasable and deeply documented.

**Section 6 — Life cycle visual ("Čudo rasta")**
- Simple 3-stage visual: Jaje → Nimfa → Odrasla jedinka.
- Each stage with icon, short description, and subtle animation or illustration style.
- Educational and visually delightful.

**Section 7 — Learn teaser**
- 2-3 editorial cards linking to top wiki/blog articles.
- e.g. "Kako pripremiti insektarij", "Presvlačenje: što trebate znati", "Hranidba paličnjaka".
- Each card: featured image, title, reading time, topic tag.

**Section 8 — Trust & values**
- Compact trust strip: ethical care, beginner guidance, safe delivery, live arrival guarantee.
- Icon + short label format. No more than 4 items.

**Section 9 — Newsletter / community CTA**
- Combined block: newsletter sign-up + Discord invite CTA.
- One short sentence and two clear actions (email subscribe, join Discord).
- "Pridružite se zajednici ljubitelja paličnjaka."

**Section 10 — Footer**
- Structured footer: brand description, shop links, learn links, legal, newsletter repeat, social.
- Language switcher also present in footer.

Homepage compact visual specs (for Stitch):
1. Section 1 Hero: 100vh min-height, dark image overlay 25-35%, headline max-width 14-16 words, CTA group gap 12-16px.
2. Section 2 Brand intro: max-width 820px centered, text `clamp(1.25rem, 2.2vw, 2rem)`, line-height 1.45, watermark opacity 0.06-0.1.
3. Section 3 Two categories: 2-column desktop, 1-column mobile, card radius 20-24px, image ratio near 4:5, hover lift 4-6px.
4. Section 4 Featured products: 4-up desktop / 2-up tablet / 1-up mobile, consistent card height, stock and difficulty badges always visible above fold.
5. Section 5 Species spotlight: split layout 50/50 desktop and stacked mobile, key stats in compact chip row, one dominant CTA only.
6. Section 6 Life cycle: 3 equal stages desktop and vertical timeline mobile, icon size 56-72px, connector line subtle (10-15% contrast).
7. Section 7 Learn teaser: 3 editorial cards with mixed image crops, card title max 2 lines, meta row for tag + reading time.
8. Section 8 Trust strip: exactly 4 items, monochrome line icons, concise labels (2-4 words), high contrast on light background.
9. Section 9 Newsletter CTA: single input + primary button in one row desktop and stacked mobile, short supportive copy under title.
10. Section 9 Discord CTA: secondary action in the same block, button label clearly says Discord (avoid generic "Join").
11. Section 10 Footer: 4 logical columns desktop and accordion mobile, legal links smallest hierarchy, language switcher persistent.

---

### 2) Trgovina / Shop
- Clean product grid with simple category tabs (Živi kukci i jaja, Oprema i terariji, Starter paketi).
- Filters: Category, Care difficulty, Availability, Price range.
- Product cards: photo, name, price, care difficulty badge, stock indicator.
- Keep product card density low — clarity over quantity.
- Starter kit cards should be visually prominent (highlighted border or badge: "Za početnike").
- No seller type filters — there is only one seller (Phasmida).

### 3) Product Detail Page
- Hero product image with gallery (2-5 images).
- Key specs panel: price, stock, care difficulty, species (if live), what's included.
- Description with contextual care tips.
- Delivery section:
  - Available delivery methods (pickup, courier/post).
  - Shipping cost or flat rate.
  - For live insects: "Slanje pon–sri" notice, seasonal packing info, live arrival guarantee badge.
  - Estimated delivery time.
- Cross-sell: "Često kupljeno zajedno" (Often bought together) — e.g. insects + terrarium + substrate.
- Contextual link to species wiki page (for live insect products).
- Contextual link to relevant beginner guide (for equipment products).
- Add to Cart + trust cue near CTA.

### 4) Wiki — Insektarij Wiki (Species Knowledge Base)
This section replaces "Enciklopedija" with a more approachable name. It is a **top-level navigation item** and a core pillar of the site.

#### 4a) Wiki Hub / Species Index
- Card grid of all documented species.
- Searchable and filterable by difficulty, origin, size.
- Launch with one species: **Medauroidea extradentata**.
- Architecture must support 50+ species pages over time.
- Prominent search bar: "Pretražite wiki..."
- "Ne znate odakle početi?" CTA leading to beginner guide.

#### 4b) Species Profile Template
Each species gets a dedicated, richly designed profile page:
- Hero image (macro photography of the species)
- Common name (HR + EN + Latin)
- Quick-reference stats panel: difficulty, adult size, lifespan, temperature range, humidity, food plants, reproduction type
- Origin and natural habitat description
- Detailed care guide (housing, feeding, humidity, handling)
- Life cycle section with visual stages (egg → nymph instars → adult)
- Breeding and egg care specifics
- Common mistakes and troubleshooting
- Photo gallery
- "Kupite ovu vrstu" CTA linking to shop products for that species (contextual, not aggressive)
- Related species section (future-proofing for when more species are added)

### 5) Learn — Guides & Blog (First-Class Section)
The Learn section is a core pillar equal in importance to the Shop. It positions Phasmida as the go-to knowledge source for stick insect care.

#### 5a) Beginner Guides
Structured, step-by-step guides for newcomers:
- "Vaš prvi paličnjak — kompletni vodič" (Your first stick insect — complete guide)
- "Kako postaviti insektarij" (How to set up an insectarium)
- "Hranidba paličnjaka: što, kako, koliko" (Feeding: what, how, how much)
- "Presvlačenje (ekdiza): što trebate znati" (Molting: what you need to know)
- "Razmnožavanje i briga o jajašcima" (Breeding and egg care)
- "Česte greške početnika" (Common beginner mistakes)

Each guide: hero visual, estimated reading time, difficulty tag, table of contents, step-by-step structure.
Contextual product recommendations woven naturally into guide content (e.g. "Za ovaj korak preporučujemo..." with inline product card).

#### 5b) Blog / Novosti
- Regularly updated articles, tips, seasonal advice.
- Article types: care tips, species deep-dives, seasonal updates, behind-the-scenes.
- Each post: featured image, author, date, reading time, tags, related articles.
- Blog listing page with tag filtering and search.

#### 5c) Learn Hub Landing Page
- Central entry point for all educational content.
- Sections: Featured article, Species profiles grid, Beginner guides list, Latest blog posts.
- Search bar with autocomplete across all Learn content.
- Prominent "Ne znate odakle početi?" CTA leading to the comprehensive beginner guide.

#### 5d) Content Interconnection Rules
- Every species profile links to purchasable products for that species.
- Every beginner guide links to relevant equipment in the shop.
- Every product detail page links back to the species profile and relevant care guides.
- Blog posts link to both species profiles and products when contextually relevant.
- This interconnection must feel natural and helpful, never spammy.

### 6) About / O nama
- Story-driven page: why Phasmida exists, who is behind it.
- Holistic insect-keeping philosophy: respect for the animal, education-first approach.
- Visual: founder photo or illustration, combined with nature imagery.
- Mission statement, values.
- Link to Learn section as proof of commitment to education.

### 7) Help / FAQ / Pomoć
Accordion-style FAQ organized by topic:
- **Narudžba i dostava** (Ordering & Shipping): how ordering works, delivery methods, shipping days (Mon–Wed for live), tracking, delivery times, costs.
- **Živi dolazak** (Live arrival): live arrival guarantee policy, what to do if DOA, photo within 24h, refund/replacement.
- **Briga o paličnjacima** (Stick insect care): quick answers linking to full guides in Wiki/Learn.
- **Jajašca i izlijeganje** (Eggs & Hatching): what to expect, timelines, storage.
- **Oprema** (Equipment): sizing, compatibility, setup.
- **Pravne informacije** (Legal): keeping stick insects in Croatia/EU.
- Contact form or email CTA at bottom.
- "Niste pronašli odgovor?" fallback.

### 8) Community / Zajednica
- Lightweight landing page with official Discord invite.
- Community rules summary.
- What to expect: Q&A za početnike, setup showcase, announcements.
- CTA: "Pridružite se na Discord" with clear button.
- Note: Discord is community only — all purchases happen through the Shop.

---

## Commerce UX Requirements (Phase 0)
- Clear, simple purchase flow with minimal friction.
- Strong trust cues near Add to Cart and checkout:
  - Sigurna dostava (Safe delivery)
  - Živi dolazak garantiran (Live arrival guaranteed)
  - Jasne upute za početnike (Clear beginner guidance)
- Gentle educational nudges for first-time buyers.
- Smart cross-sell: insects + habitat essentials + food recommendations.
- Out-of-stock handling with notify-me flow.
- Starter bundle concept visually prominent for beginners.
- Checkout: Stripe standard — clean, simple, no marketplace split.
- Order confirmation email with: order summary, estimated shipping date, care tips link.
- Shipping notification email with: tracking number, delivery estimate, live arrival guarantee reminder.

---

## Content Tone
- Expert but warm
- Educational, never intimidating
- Encouraging curiosity and responsible care

## Design System Expectations
- Reusable components and tokens (colors, spacing, type scale, cards, badges, callouts)
- Scalable navigation for future species expansion
- Accessibility-minded contrast and hierarchy
- Responsive behavior for desktop and mobile

---

## Final Generation Request (Paste This Into Stitch)

Design a modern, minimalist, and highly original hybrid website for **Phasmida** — a stick insect brand that combines a curated direct shop and an educational knowledge hub. This is Phase 0: Phasmida is the only seller. Commerce is simple, education is deep. The architecture supports future expansion to a multi-seller marketplace.

### Hard Requirements
- Homepage begins with a **large cinematic hero section featuring Medauroidea extradentata** specifically. Full viewport height, atmospheric, premium.
- Exactly **three shop categories**: **Živi kukci i jaja** (Live insects & eggs), **Oprema i terariji** (Equipment & terrariums), **Starter paketi** (Starter kits).
- Homepage highlights two big visual categories: **Živi kukci** and **Oprema za insektarij**.
- A rich **Wiki + Learn section** (Species Wiki + Beginner Guides + Blog) that is equal in visual weight and prominence to the Shop. This is a core differentiator.
- **Single seller**: Phasmida is the only seller. No partner seller UI, no seller badges, no moderation queues, no trust ladders.
- **Simple checkout**: Stripe standard payment. No split payments, no escrow.
- **Simple order flow**: PAID → SHIPPED → COMPLETED. No complex tracking UI.
- **Delivery info on product pages**: methods, costs, live insect shipping rules (Mon-Wed), live arrival guarantee.
- **EU-friendly bilingual** (Croatian and English) with persistent language switcher.
- **Original art direction** — must not look like a standard e-commerce template.
- Respect the "Homepage compact visual specs" block as implementation guidance for sections 1-10.
- Include official Discord community entry points (Section 9 CTA and footer).

### Visual Direction
- Jungle-earth palette: dirty off-white/yellowish base tones (`#F4EEDC`, `#F8F5EC`, `#E8DECB`), layered greens (`#2F4A34`, `#5F8A4A`, `#A9BE8B`), warm browns (`#5C4632`, `#7A6046`), amber accents (`#C28A2C`).
- Typography: Nunito Sans (body) + Alegreya Sans (headings) — slightly informal, highly readable, strong Croatian diacritic support.
- Macro insect photography, organic shapes, generous negative space, subtle textures.
- Mobile-first, fast-scanning, premium but friendly.

### Homepage Section Order (strict)
1. Cinematic hero (Medauroidea extradentata, primary + secondary CTA)
2. Brand intro (2-3 editorial sentences, centered oversized typography, white/ivory background, subtle line-art watermark)
3. Two category cards (Živi kukci, Oprema za insektarij)
4. Featured products row (max 4 items)
5. Species spotlight (Medauroidea extradentata profile preview bridging shop ↔ wiki)
6. Life cycle visual (Jaje → Nimfa → Odrasla jedinka)
7. Learn teaser (2-3 editorial cards to top wiki/blog articles)
8. Trust & values strip (4 icons: ethical care, beginner guidance, safe delivery, live arrival guarantee)
9. Newsletter / community CTA (email + Discord)
10. Structured footer

### Pages to Generate
1. **Homepage** — follow the 10-section blueprint above.
2. **Shop listing page** — product grid with category tabs (Živi kukci i jaja, Oprema i terariji, Starter paketi), care difficulty badges, stock indicators, simple filters.
3. **Product detail** — specs, care level, what's included, delivery section (methods, cost, live insect rules, live arrival guarantee), cross-sell ("Često kupljeno zajedno"), contextual link to species wiki page.
4. **Wiki hub** — species index with search, card grid, filterable by difficulty. Launch species: Medauroidea extradentata. Scalable to 50+ species.
5. **Species profile** (Medauroidea extradentata) — hero photo, quick-reference stats, full care guide, life cycle visual, breeding info, photo gallery, "Kupite ovu vrstu" CTA.
6. **Learn hub** — central landing with featured article, beginner guides, latest blog posts, search with autocomplete, "Ne znate odakle početi?" CTA.
7. **Beginner guide** — step-by-step article layout with inline product recommendations.
8. **Blog listing** — tag filtering, search, article cards with reading time.
9. **About / O nama** — story-driven, philosophy, values.
10. **Help / FAQ** — accordion by topic (ordering, delivery, live arrival, care, eggs, equipment, legal), contact CTA.
11. **Community / Zajednica** — lightweight Discord invite landing, community rules, expectations.

### UX Principles Throughout
- Every product links to relevant care knowledge.
- Every knowledge article links to relevant products (naturally, not forced).
- A first-time visitor should leave feeling smarter, even if they buy nothing.
- Trust cues appear near every conversion point.
- The experience feels like a guided journey, not a catalog.
- Live arrival guarantee is visible wherever live insects are sold.

### Content Tone
- Expert but warm. Educational, never intimidating. Encouraging curiosity and responsible care.
- Croatian microcopy default; see bilingual microcopy table in this document for exact label pairs.

Generate a cohesive, production-ready design system and all listed pages with consistent components, tokens, and interaction patterns.

---

## Phase 0 → Phase 1 Migration Notes
When traffic and revenue validate the model, these additions layer on top of Phase 0:

| Addition | What changes |
|----------|-------------|
| Partner sellers | Trgovina → Burza (Exchange), add seller labels, onboarding flow, moderation queue |
| Split payments | Stripe standard → Stripe Connect or Mangopay |
| Trust system | Add seller trust states, Verified Packer badge, trust ladder |
| Complex tracking | PAID/SHIPPED/COMPLETED → SENT/DELIVERED/CLOSED/DISPUTED + settlement timers |
| Partner Program page | New page with onboarding stages and governance rules |
| Order tracking page | Full tracking UI with packing photos, carrier integration, dispute flow |
| Partner profile page | Seller bio, ratings, active listings |
| Foto verification | Mandatory packing photo per order |
| Platform fee | 10% flat fee on partner transactions |

Reference documents for Phase 1: `burza-operating-model-v2.md`, `burza-fulfillment-v2.md`, `prd-partner-seller-ops-v2.md`.
