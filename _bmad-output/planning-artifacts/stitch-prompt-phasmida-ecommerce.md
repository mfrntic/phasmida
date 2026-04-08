# Stitch Prompt: Phasmida E-commerce Website

## Purpose
Design a modern, minimalist, and highly original e-commerce + educational website for **Phasmida** — a brand dedicated to stick insects (phasmids). The site takes a **holistic approach**: it does not just sell insects and gear, it teaches people how to understand, care for, and appreciate these remarkable creatures. Commerce and knowledge live side by side — every purchase decision is supported by education, and every piece of content gently connects back to the shop when relevant.

Launch species: **Medauroidea extradentata** (Vietnamese/Korean stick insect). The architecture must support adding more species over time.

The business currently sells:
- live stick insects (babies and nymphs)
- eggs (oothecae)
- curated terrarium/insectarium equipment and care essentials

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
- Make the Learn/Wiki section a first-class citizen, not an afterthought.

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

## Visual Foundation (More Defined)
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
- Always show a trust cue near primary conversion points (Add to Cart, Checkout, Subscribe).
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
| Trust cue | Sigurna dostava i jasne upute za početnike | Safe delivery and clear beginner guidance |
| Stock | Na zalihi | In stock |
| Stock | Trenutno nedostupno | Currently unavailable |
| Notify me | Obavijesti me kad stigne | Notify me when available |
| Learn link | Vodič za početnike | Beginner guide |
| Cart | Dodaj u košaricu | Add to cart |
| Checkout | Nastavi na plaćanje | Proceed to checkout |
| Nav: Learn | Enciklopedija | Encyclopedia |
| Nav: Blog | Naučite | Learn |
| Species profile CTA | Cijeli profil | Full profile |
| Buy from profile | Kupite ovu vrstu | Buy this species |
| Beginner prompt | Ne znate odakle početi? | Don't know where to start? |
| Reading time | min čitanja | min read |
| Guide tag | Vodič | Guide |
| Article tag | Članak | Article |
| Search placeholder | Pretražite enciklopediju... | Search the encyclopedia... |

## Reference Constraint
- Inspired by the **idea** behind insektenliebe.com.
- Do **not** copy the design.
- Create a cleaner, more curated, more modern interface with fewer products and better storytelling.

## Site Structure
### Homepage Section Blueprint (strict order)
The homepage must follow this exact sequence. Do not add extra sections or reorder.

**Section 1 — Hero (full viewport height)**
- Large cinematic hero featuring **Medauroidea extradentata** specifically.
- Immersive, atmospheric macro photography with gentle overlay.
- One bold headline (HR default), one primary CTA ("Započni s paličnjacima"), one secondary CTA ("Saznaj kako krenuti").
- Minimal nav bar overlaid on hero: logo left, Trgovina · Enciklopedija · Naučite center, language switcher + cart icons right.

**Section 2 — Brand intro (short)**
- 2-3 sentences positioning Phasmida as a holistic insect-keeping brand.
- Warm, confident tone. No bullet lists. Pure editorial feel.

**Section 3 — Two categories**
- Exactly two large visual cards: **Živi kukci** and **Oprema za insektarij**.
- Each card has a background image, category name, and a short descriptor.
- Cards should feel generous in size with hover state.

**Section 4 — Featured products (max 4)**
- A curated row of up to 4 products currently available.
- Each card: photo, name, species tag, price, care difficulty badge, stock indicator.
- "Pregledaj cijeli katalog" link at end.

**Section 5 — Species spotlight**
- Highlight **Medauroidea extradentata** as the flagship species.
- Large illustration or photo, key stats (difficulty, lifespan, temperament), and "Cijeli profil" CTA linking to its wiki page.
- This section bridges shop and learn — showing the species is both purchasable and deeply documented.

**Section 6 — Life cycle visual ("Čudo rasta")**
- Simple 3-stage visual: Jaje → Nimfa → Odrasla jedinka.
- Each stage with icon, short description, and subtle animation or illustration style.
- Educational and visually delightful.

**Section 7 — Learn teaser**
- 2-3 editorial cards linking to top wiki/blog articles.
- e.g. "Kako pripremiti insektarij", "Presvlačenje: što trebate znati", "Hranidba paličnjaka".
- Each card: featured image, title, reading time, topic tag.

**Section 8 — Trust & values**
- Compact trust strip: ethical care, beginner guidance, safe delivery, expert support.
- Icon + short label format. No more than 4 items.

**Section 9 — Newsletter / community CTA**
- Simple email capture with warm copy.
- "Pridružite se zajednici ljubitelja paličnjaka."

**Section 10 — Footer**
- Structured footer: brand description, shop links, learn links, legal, newsletter repeat, social.
- Language switcher also present in footer.

### 2) Shop
- Small curated catalog, card-based layout
- Filters: Type (Živi kukci, Oprema za insektarij), Difficulty, Availability
- Product cards with care difficulty, stock clarity, and quick facts
- Product detail pages include:
  - key specs
  - care level
  - what is included
  - shipping and handling notes
  - compatibility suggestions ("Often bought together")

### 3) Learn — Enciklopedija & Blog (First-Class Section)
This is **not a secondary feature**. The Learn section is a core pillar of the site, equal in importance to the Shop. It positions Phasmida as the go-to knowledge source for stick insect care in the Croatian (and broader) community.

#### 3a) Enciklopedija (Species Wiki)
- Each species gets a dedicated, richly designed profile page.
- Launch species: **Medauroidea extradentata**.
- Species profile template includes:
  - Hero image (macro photography of the species)
  - Common name (HR + EN + Latin)
  - Quick-reference stats panel: difficulty, adult size, lifespan, temperature range, humidity, food plants, reproduction type
  - Origin and natural habitat description
  - Detailed care guide (housing, feeding, humidity, handling)
  - Life cycle section with visual stages (egg → nymph instars → adult)
  - Breeding and egg care specifics
  - Common mistakes and troubleshooting
  - Photo gallery
  - "Kupite ovu vrstu" CTA linking to shop (contextual, not aggressive)
  - Related species (future-proofing for when more species are added)
- Species index page with card grid, searchable and filterable by difficulty, origin, size.
- Architecture must support 50+ species pages over time.

#### 3b) Vodič za početnike (Beginner Guides)
- Structured, step-by-step guides for newcomers:
  - "Vaš prvi paličnjak — kompletni vodič" (Your first stick insect — complete guide)
  - "Kako postaviti insektarij" (How to set up an insectarium)
  - "Hranidba paličnjaka: što, kako, koliko" (Feeding: what, how, how much)
  - "Presvlačenje (ekdiza): što trebate znati" (Molting: what you need to know)
  - "Razmnožavanje i briga o jajašcima" (Breeding and egg care)
  - "Česte greške početnika" (Common beginner mistakes)
- Each guide: hero visual, estimated reading time, difficulty tag, table of contents, step-by-step structure.
- Contextual product recommendations woven naturally into guide content (e.g. "Za ovaj korak preporučujemo..." with inline product card).

#### 3c) Blog / Novosti
- Regularly updated articles, tips, seasonal advice, community stories.
- Article types: care tips, species deep-dives, seasonal updates, behind-the-scenes, Q&A.
- Each post: featured image, author, date, reading time, tags, related articles.
- Blog listing page with tag filtering and search.

#### 3d) Learn Hub Landing Page
- Central entry point for all educational content.
- Sections: Featured article, Species profiles grid, Beginner guides list, Latest blog posts.
- Search bar with autocomplete across all Learn content.
- Prominent "Ne znate odakle početi?" (Don't know where to start?) CTA leading to the comprehensive beginner guide.

#### 3e) Content Interconnection Rules
- Every species profile links to purchasable products for that species.
- Every beginner guide links to relevant equipment in the shop.
- Every product detail page links back to the species profile and relevant care guides.
- Blog posts link to both species profiles and products when contextually relevant.
- This interconnection must feel natural and helpful, never spammy.

### 4) About / O nama
- Story-driven page: why Phasmida exists, who is behind it.
- Holistic insect-keeping philosophy: respect for the animal, education-first approach, sustainable practices.
- Visual: team/founder photo or illustration, combined with nature imagery.
- Mission statement, values, and ethical commitments.
- Link to Learn section as proof of commitment to education.

### 5) Help / FAQ / Pomoć
- Accordion-style FAQ organized by topic:
  - **Narudžba i dostava** (Ordering & Shipping): how live insects are shipped safely, delivery times, packaging.
  - **Briga o paličnjacima** (Stick insect care): quick answers linking to full guides in Learn.
  - **Jajašca i izlijeganje** (Eggs & Hatching): what to expect, timelines, storage.
  - **Oprema** (Equipment): sizing, compatibility, setup.
  - **Pravne informacije** (Legal): regulations for keeping/selling insects in Croatia/EU.
- Contact form or email CTA at bottom.
- "Niste pronašli odgovor?" (Can't find your answer?) fallback.

## E-commerce UX Requirements
- Very clear purchase flow with minimal friction.
- Strong trust cues near Add to Cart and checkout.
- Gentle educational nudges for first-time buyers.
- Smart cross-sell: babies + habitat essentials + food recommendations.
- Out-of-stock handling with notify-me flow.
- Starter bundle concept for beginners.

## Content Tone
- Expert but warm
- Educational, never intimidating
- Encouraging curiosity and responsible care

## Design System Expectations
- Reusable components and tokens (colors, spacing, type scale, cards, badges, callouts)
- Scalable navigation for future species expansion
- Accessibility-minded contrast and hierarchy
- Responsive behavior for desktop and mobile

## Final Generation Request (Paste This Into Stitch)

Design a modern, minimalist, and highly original e-commerce + educational website for **Phasmida** — a stick insect brand that takes a holistic approach: commerce and knowledge live side by side. This is not a typical webshop. Education is a first-class citizen.

### Hard Requirements
- Homepage begins with a **large cinematic hero section featuring Medauroidea extradentata** specifically (not another species). Full viewport height, atmospheric, premium.
- Exactly **two launch categories**: **Živi kukci** (Live insects) and **Oprema za insektarij** (Insectarium equipment).
- A rich **Learn section** (Enciklopedija + Beginner Guides + Blog) that is equal in visual weight and prominence to the Shop. This is a core differentiator.
- **Bilingual** (Croatian default, English secondary) with persistent language switcher.
- **Original art direction** — must not look like a standard e-commerce template.

### Visual Direction
- Jungle-earth palette: dirty off-white/yellowish base tones (`#F4EEDC`, `#F8F5EC`, `#E8DECB`), layered greens (`#2F4A34`, `#5F8A4A`, `#A9BE8B`), warm browns (`#5C4632`, `#7A6046`), amber accents (`#C28A2C`).
- Typography: Nunito Sans (body) + Alegreya Sans (headings) — slightly informal, highly readable, strong Croatian diacritic support.
- Macro insect photography, organic shapes, generous negative space, subtle textures.
- Mobile-first, fast-scanning, premium but friendly.

### Homepage Section Order (strict)
1. Cinematic hero (Medauroidea extradentata, primary + secondary CTA)
2. Brand intro (2-3 editorial sentences)
3. Two category cards (Živi kukci, Oprema za insektarij)
4. Featured products row (max 4 items)
5. Species spotlight (Medauroidea extradentata profile preview bridging shop ↔ wiki)
6. Life cycle visual (Jaje → Nimfa → Odrasla jedinka)
7. Learn teaser (2-3 editorial cards to top wiki/blog articles)
8. Trust & values strip (4 icons: ethical care, beginner guidance, safe delivery, expert support)
9. Newsletter / community CTA
10. Structured footer

### Pages to Generate
1. **Homepage** — follow the 10-section blueprint above.
2. **Shop listing** — card-based catalog with filters (type, difficulty, availability), care difficulty badges, stock indicators.
3. **Product detail** — specs, care level, what's included, shipping notes, cross-sell ("Often bought together"), contextual link to species wiki page.
4. **Learn hub** — central landing with featured article, species grid, beginner guides, latest blog posts, search with autocomplete.
5. **Species profile** (Medauroidea extradentata) — hero photo, quick-reference stats, full care guide, life cycle visual, breeding info, photo gallery, "Buy this species" CTA.
6. **Beginner guide** — step-by-step article layout with inline product recommendations.
7. **Blog listing** — tag filtering, search, article cards with reading time.
8. **About / O nama** — story-driven, philosophy, values.
9. **Help / FAQ** — accordion by topic, contact CTA.

### UX Principles Throughout
- Every product links to relevant care knowledge.
- Every knowledge article links to relevant products (naturally, not forced).
- A first-time visitor should leave feeling smarter, even if they buy nothing.
- Trust cues appear near every conversion point.
- The experience feels like a guided journey, not a catalog.

### Content Tone
- Expert but warm. Educational, never intimidating. Encouraging curiosity and responsible care.
- Croatian microcopy default; see bilingual microcopy table in the specification document for exact label pairs.

Generate a cohesive, production-ready design system and all listed pages with consistent components, tokens, and interaction patterns.
