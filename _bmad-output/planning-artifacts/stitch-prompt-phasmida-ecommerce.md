# Stitch Prompt: Phasmida E-commerce Website

## Purpose
Design a modern, minimalist, and highly original **hybrid platform** for **Phasmida** — a stick insect brand that combines curated e-commerce, education, and a controlled community exchange. The site takes a **holistic approach**: it does not just sell insects and gear, it teaches people how to understand, care for, and appreciate these remarkable creatures, while enabling vetted partners to sell through Phasmida standards. Commerce, knowledge, and community live side by side.

Market positioning for v1 is **EU-friendly (HR + EN)**, with no global expansion scope outside EU.

Launch species: **Medauroidea extradentata** (Vietnamese/Korean stick insect). The architecture must support adding more species over time.

Commercial model (v1):
- **Burza (Phasmida Exchange)** is the single sales channel for all categories.
- **Phasmida Brand Seller** and **Verified Partner Seller** both list products through the same Burza listing architecture.
- Live stick insects, eggs, equipment, ready-made terrariums, and branded care essentials are all represented as listings with explicit seller labels.
- Payment and payout infrastructure must be **EU-native**, with Mangopay as the preferred v1 marketplace payments provider.

The platform also supports:
- vetted partner breeders selling live insects and eggs through a controlled marketplace layer ("Burza")
- founder-led quality standards, listing rules, and trust badges
- transparent buyer protection policies and care-first partner guidelines
- an official Discord community channel for beginner support, announcements, and retention

Fulfillment model (v1):
- Platform designs the entire delivery process but does **not** handle physical logistics.
- Sellers must purchase **Phasmida Shipping Kits** (branded boxes + pre-printed QR labels) before activating live insect/egg listings.
- Each QR code is a unique shipment identity with full lifecycle tracking (PACKED → HANDED_OVER → IN_TRANSIT → DELIVERED), visible to seller, buyer, and platform.
- Sellers choose their own delivery method (personal pickup, personal delivery, or any carrier) and bear full responsibility for shipment.
- Buyers confirm delivery; platform provides immutable audit trail and dispute workflow.
- Fee bonuses reward sellers who use Phasmida kits, deliver personally, and close orders cleanly.
- Details: see [burza-dostava-v1.md](burza-dostava-v1.md).

The brand ethos is rooted in responsible, informed insect-keeping with a contemporary, Korean-inspired minimalist aesthetic.

## Holistic Philosophy
This is not a typical webshop. The site is built around the idea that **buying an insect is the beginning of a relationship, not a transaction**. Every screen should reflect this:
- Education is never hidden behind a menu — it surfaces contextually.
- Products always link to relevant care knowledge.
- Knowledge articles always link to relevant products (when appropriate, never forced).
- Community participation is enabled, but trust is centralized through Phasmida rules.
- Partner listings are curated, quality-scored, and educationally contextualized.
- The user journey flows naturally between learning and buying.
- A first-time visitor should leave feeling smarter, even if they buy nothing.

## Core UX Goals
- Build trust for beginners through visible expertise and transparency.
- Make buying simple and clear with minimal friction.
- Combine commerce, education, and community exchange in one holistic, seamless experience.
- Keep the catalog intentionally small at launch, with a scalable structure for adding more species later.
- Enable partner selling without becoming a generic classifieds portal.
- Keep Phasmida as the central authority: standards, moderation, and quality control.
- Support bilingual experience (Croatian and English) with Croatian as default.
- Keep the design original and distinctive, while staying minimalist.
- Make the Learn/Wiki section a first-class citizen, not an afterthought.
- Make EU-native infrastructure visible as a trust and brand signal, especially around checkout and partner onboarding.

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
| Nav: Community | Zajednica | Community |
| Nav: Exchange | Burza | Exchange |
| Species profile CTA | Cijeli profil | Full profile |
| Buy from profile | Kupite ovu vrstu | Buy this species |
| Partner CTA | Postani partner uzgajivač | Become a partner breeder |
| Partner badge | Provjereni uzgajivač | Verified breeder |
| Listing status | Odobreno od Phasmide | Approved by Phasmida |
| Beginner prompt | Ne znate odakle početi? | Don't know where to start? |
| Reading time | min čitanja | min read |
| Guide tag | Vodič | Guide |
| Article tag | Članak | Article |
| Search placeholder | Pretražite enciklopediju... | Search the encyclopedia... |
| Shipping kit badge | Phasmida certificirano pakiranje | Phasmida certified shipping |
| Verified shipper | Verificirani pošiljatelj | Verified Shipper |
| Order tracking | Praćenje pošiljke | Track shipment |
| Shipment status: packed | Zapakirano | Packed |
| Shipment status: handed over | Predano | Handed over |
| Shipment status: in transit | U prijevozu | In transit |
| Shipment status: delivered | Isporučeno | Delivered |
| Confirm delivery | Potvrdi primitak | Confirm delivery |
| Delivery method: pickup | Osobno preuzimanje | Personal pickup |
| Delivery method: personal | Osobna dostava | Personal delivery |
| Delivery method: carrier | Kurir/pošta | Carrier/postal |
| Dispute CTA | Prijavi problem | Report an issue |

## Reference Constraint
- Inspired by the **idea** behind insektenliebe.com.
- Do **not** copy the design.
- Create a cleaner, more curated, more modern interface with fewer products and better storytelling.

## Site Structure
### 0) Navigation Taxonomy and Sitemap (Implementation-Critical)
This section is mandatory and overrides any generic template navigation.
Do not invent extra top-level navigation nodes.

#### 0a) Canonical Navigation Taxonomy
Use these route IDs as the canonical information architecture source of truth.

1. `home`
- HR label: `Naslovnica`
- EN label: `Home`
- URL: `/`
- Nav level: top-level

2. `burza`
- HR label: `Burza`
- EN label: `Exchange`
- URL: `/burza`
- Nav level: top-level
- Purpose: single sales channel entry

3. `learn_hub`
- HR label: `Naučite`
- EN label: `Learn`
- URL: `/nauci` (HR), `/learn` (EN)
- Nav level: top-level
- Purpose: educational hub landing

4. `encyclopedia`
- HR label: `Enciklopedija`
- EN label: `Encyclopedia`
- URL: `/enciklopedija` (HR), `/encyclopedia` (EN)
- Nav level: top-level

5. `about`
- HR label: `O nama`
- EN label: `About`
- URL: `/o-nama` (HR), `/about` (EN)
- Nav level: top-level

6. `help`
- HR label: `Pomoć`
- EN label: `Help`
- URL: `/pomoc` (HR), `/help` (EN)
- Nav level: utility/footer + optional top-level desktop

7. `partner_program`
- HR label: `Partner program`
- EN label: `Partner Program`
- URL: `/partner-program`
- Nav level: utility/footer + CTA surface

8. `cart`
- HR label: `Košarica`
- EN label: `Cart`
- URL: `/kosarica` (HR), `/cart` (EN)
- Nav level: utility icon in header

9. `community`
- HR label: `Zajednica`
- EN label: `Community`
- URL: `/zajednica` (HR), `/community` (EN)
- Nav level: utility/footer + CTA surface
- Note: primary destination is official Discord invite flow

#### 0b) Canonical Sitemap Tree (v1)
Follow this exact hierarchy in navigation logic:

1. `/` (`home`)
2. `/burza` (`burza`)
3. `/burza/zivi-kukci`
4. `/burza/jaja`
5. `/burza/gotovi-terariji`
6. `/burza/oprema`
7. `/burza/dodaci-za-brigu`
8. `/burza/listing/{listing-slug}`
9. `/nauci` (HR) or `/learn` (EN) (`learn_hub`)
10. `/nauci/vodici` (HR) or `/learn/guides` (EN)
11. `/nauci/blog` (HR) or `/learn/blog` (EN)
12. `/enciklopedija` (HR) or `/encyclopedia` (EN)
13. `/enciklopedija/vrsta/{species-slug}` (HR) or `/encyclopedia/species/{species-slug}` (EN)
14. `/o-nama` (HR) or `/about` (EN)
15. `/pomoc` (HR) or `/help` (EN)
16. `/partner-program` (`partner_program`)
17. `/pravila-burze` (HR) or `/exchange-policy` (EN)
18. `/welfare-pravila` (HR) or `/welfare-policy` (EN)
19. `/sporovi-i-povrati` (HR) or `/disputes-and-refunds` (EN)
20. `/dostava-i-isporuka` (HR) or `/shipping` (EN)
21. `/zajednica` (HR) or `/community` (EN) -> official Discord invite/landing

#### 0c) Header Navigation Spec (Desktop)
Header must include these zones in this order:

1. Left: logo (links to `/`)
2. Center primary nav: `Burza`, `Enciklopedija`, `Naučite`
3. Right utility: `HR | EN`, search icon, cart icon

Rules:
- Do not place `O nama`, `Pomoć`, and `Partner program` in center primary nav.
- Surface `O nama`, `Pomoć`, `Partner program`, and `Zajednica` in utility dropdown and footer.
- If space allows on wide desktop, `Pomoć` may appear as right-side text link.

#### 0d) Mobile Navigation Spec
Use hamburger drawer with this exact order:

1. `Burza`
2. `Enciklopedija`
3. `Naučite`
4. `O nama`
5. `Pomoć`
6. `Partner program`
7. `Zajednica`
8. Language switch (`HR | EN`)

Utility row remains visible in header: search + cart.

#### 0e) Burza Navigation and Filters Mapping
Burza sub-navigation must map 1:1 to taxonomy category level 1:

1. `Živi kukci` -> `/burza/zivi-kukci`
2. `Jaja` -> `/burza/jaja`
3. `Gotovi terariji` -> `/burza/gotovi-terariji`
4. `Oprema` -> `/burza/oprema`
5. `Dodaci za brigu` -> `/burza/dodaci-za-brigu`

No additional category links in top bar.

#### 0f) Learn Navigation Mapping
Learn structure must always expose 3 entry points:

1. Learn hub landing (`/nauci` or `/learn`)
2. Beginner guides index (`/nauci/vodici` or `/learn/guides`)
3. Blog index (`/nauci/blog` or `/learn/blog`)

Encyclopedia is a standalone top-level node, not nested under Learn in primary nav.

#### 0g) Breadcrumb Rules
Enable breadcrumbs on all pages except homepage.
Use these patterns:

1. Listing detail: `Naslovnica > Burza > [Kategorija] > [Listing]`
2. Species profile: `Naslovnica > Enciklopedija > [Vrsta]`
3. Guide detail: `Naslovnica > Naučite > Vodiči > [Naziv vodiča]`
4. Blog post: `Naslovnica > Naučite > Blog > [Naslov članka]`

#### 0h) Navigation Copy Rules
- Use beginner-first labels in primary nav.
- Keep one canonical HR label and one canonical EN label per route ID.
- Do not mix synonyms in main nav (e.g. avoid alternating `Trgovina`, `Shop`, `Store` for Burza).
- Keep primary nav item count to 3 core entries for focus and clarity.

### Homepage Section Blueprint (strict order)
The homepage must follow this exact sequence. Do not add extra sections or reorder.

**Section 1 — Hero (full viewport height)**
- Large cinematic hero featuring **Medauroidea extradentata** specifically.
- Immersive, atmospheric macro photography with gentle overlay.
- One bold headline (HR default), one primary CTA ("Započni s paličnjacima"), one secondary CTA ("Saznaj kako krenuti").
- Minimal nav bar overlaid on hero: logo left, Trgovina · Enciklopedija · Naučite center, language switcher + cart icons right.

**Section 2 — Brand intro (short)**
- 2-3 sentences positioning Phasmida as a holistic insect-keeping brand.
- Treat this as the primary textual statement section (editorial centerpiece), not a small filler block.
- Typography must be visibly larger than standard body copy (target visual scale roughly 24-32px on desktop, 20-24px on mobile).
- Text block must be centered horizontally with centered alignment and generous whitespace above/below.
- Background should be bright white/ivory and visually calm (no heavy texture).
- Add a very subtle organic line-art watermark behind the text (stick insect or leaf-inspired), low opacity, decorative only.
- Warm, confident tone. No bullet lists in rendered content. Pure editorial feel.

**Section 3 — Two categories**
- Exactly two large visual cards: **Živi kukci** and **Oprema za insektarij**.
- Both cards route to filtered Burza listings (same marketplace, different category filters).
- Each card has a background image, category name, and a short descriptor.
- Cards should feel generous in size with hover state.

**Section 4 — Featured products (max 4)**
- A curated row of up to 4 products currently available.
- Each card: photo, name, species tag, price, care difficulty badge, stock indicator.
- "Pregledaj cijeli katalog" link at end.

**Section 5 — Species spotlight**
- Highlight **Medauroidea extradentata** as the flagship species.
- Large illustration or photo, key stats (difficulty, lifespan, temperament), and "Cijeli profil" CTA linking to its wiki page.
- This section bridges marketplace and learn — showing the species is both purchasable and deeply documented.

**Section 6 — Life cycle visual ("Čudo rasta")**
- Simple 3-stage visual: Jaje → Nimfa → Odrasla jedinka.
- Each stage with icon, short description, and subtle animation or illustration style.
- Educational and visually delightful.

**Section 7 — Learn teaser**
- 2-3 editorial cards linking to top wiki/blog articles.
- e.g. "Kako pripremiti insektarij", "Presvlačenje: što trebate znati", "Hranidba paličnjaka".
- Each card: featured image, title, reading time, topic tag.

**Section 8 — Trust & values**
- Compact trust strip: ethical care, beginner guidance, QR-tracked delivery, expert support.
- Icon + short label format. No more than 4 items.

**Section 9 — Newsletter / community CTA**
- Combined block: newsletter sign-up + Discord invite CTA.
- Keep one short sentence and two clear actions (email subscribe, join Discord).
- "Pridružite se zajednici ljubitelja paličnjaka."

**Section 10 — Footer**
- Structured footer: brand description, marketplace links, learn links, legal, newsletter repeat, social.
- Language switcher also present in footer.

Homepage compact visual specs (for Stitch):
1. Section 1 Hero: 100vh min-height, dark image overlay 25-35%, headline max-width 14-16 words, CTA group gap 12-16px.
2. Section 2 Brand intro: max-width 820px centered, text `clamp(1.25rem, 2.2vw, 2rem)`, line-height 1.45, watermark opacity 0.06-0.1.
3. Section 3 Two categories: 2-column desktop, 1-column mobile, card radius 20-24px, image ratio near 4:5, hover lift 4-6px.
4. Section 4 Featured products: 4-up desktop / 2-up tablet / 1-up mobile, consistent card height, stock and difficulty badges always visible above fold.
5. Section 5 Species spotlight: split layout 50/50 desktop and stacked mobile, key stats in compact chip row, one dominant CTA only.
6. Section 6 Life cycle: 3 equal stages desktop and vertical timeline mobile, icon size 56-72px, connector line subtle (10-15% contrast).
7. Section 7 Learn teaser: 3 editorial cards with mixed image crops, card title max 2 lines, meta row for tag + reading time.
8. Section 8 Trust strip: exactly 4 items, monochrome line icons, concise labels (2-4 words — e.g. "QR praćenje", "Sigurna dostava"), high contrast on light background.
9. Section 9 Newsletter CTA: single input + primary button in one row desktop and stacked mobile, short supportive copy under title.
10. Section 9 Discord CTA: secondary action in the same block, button label clearly says Discord (avoid generic "Join").
11. Section 10 Footer: 4 logical columns desktop and accordion mobile, legal links smallest hierarchy, language switcher persistent.

### 2) Burza Marketplace (Single Catalog)
- Small curated marketplace listing grid
- Filters: Category (Zivi kukci, Jaja, Gotovi terariji, Oprema, Dodaci), Difficulty, Availability, Seller type (Phasmida Brand Seller, Verified Partner Seller)
- Listing cards with care difficulty, stock clarity, quick facts, and visible seller label
- Product/listing detail pages include:
  - key specs
  - care level
  - what is included
  - delivery section: seller's offered delivery methods, cost, timeframe, and "Phasmida certificirano pakiranje" badge (if seller uses Phasmida Shipping Kit)
  - "Verified Shipper" badge on sellers who have completed kit activation
  - compatibility suggestions ("Often bought together")

### 2b) Community Exchange / Burza Governance
- Controlled marketplace for partner breeders; not a free-form classifieds board.
- All listings require partner verification and Phasmida moderation workflow.
- Burza is the exclusive sales channel for all categories in v1.
- Listing cards include: breeder profile, trust badge, "Verified Shipper" badge, location region, hatch date/stage, care score, delivery options.
- Seller identity is always explicit: Phasmida Brand Seller or Verified Partner Seller.
- Live insect/egg listings require seller to have purchased and activated a Phasmida Shipping Kit (QR-verified).
- Payment logic should assume Phasmida checkout + partner fulfillment with EU-native marketplace split payouts.
- Payments provider assumption for v1: Mangopay primary, Lemonway fallback.
- Buyers can filter by: species, life stage, breeder rating, delivery method, region.
- Each listing must link to relevant encyclopedia and care guides before purchase.
- Include clear marketplace policy page: eligibility, prohibited practices, welfare standards, refund rules.

### 3) Learn — Enciklopedija & Blog (First-Class Section)
This is **not a secondary feature**. The Learn section is a core pillar of the site, equal in importance to the Burza Marketplace. It positions Phasmida as the go-to knowledge source for stick insect care in the Croatian (and broader) community.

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
  - "Kupite ovu vrstu" CTA linking to Burza listings for that species (contextual, not aggressive)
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
- Every beginner guide links to relevant equipment listings in the Burza marketplace.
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
  - **Narudžba i dostava** (Ordering & Shipping): how QR-tracked Phasmida Shipping Kits work, what the buyer sees during tracking (PACKED → DELIVERED), how to confirm delivery, delivery methods (personal pickup, personal delivery, carrier), seller responsibility model, and dispute process.
  - **Briga o paličnjacima** (Stick insect care): quick answers linking to full guides in Learn.
  - **Jajašca i izlijeganje** (Eggs & Hatching): what to expect, timelines, storage.
  - **Oprema** (Equipment): sizing, compatibility, setup.
  - **Partner prodaja** (Partner Selling): how breeder onboarding, listing approval, and payouts work.
  - **Pravne informacije** (Legal): regulations for keeping/selling insects in Croatia/EU.
- Contact form or email CTA at bottom.
- "Niste pronašli odgovor?" (Can't find your answer?) fallback.

### 6) Partner Program / Standardi
- Dedicated page describing Phasmida Partner Standard (care, ethics, packaging, communication, legal compliance).
- Transparent onboarding stages: Apply -> Review -> Kit Purchase -> Kit Activation (QR scan) -> Trial listing -> Verified Shipper badge -> Verified status.
- Public trust framework:
  - Verified breeder badge
  - "Verified Shipper" badge (earned after kit purchase and activation)
  - Response-time and fulfillment metrics
  - Quality score influenced by delivery outcomes and buyer feedback
  - Fee bonus transparency: sellers who use Phasmida kits, deliver personally, and maintain clean delivery records earn reduced platform fees
- Explain that Phasmida remains the central curator and may remove listings that violate standards.
- Explain that live insect/egg listings are gated behind Shipping Kit purchase and activation.

## Commerce and Marketplace UX Requirements
- Very clear purchase flow with minimal friction.
- Strong trust cues near Add to Cart and checkout.
- Include an explicit EU-native payments trust cue near checkout and partner onboarding surfaces.
- Gentle educational nudges for first-time buyers.
- Smart cross-sell: babies + habitat essentials + food recommendations.
- Out-of-stock handling with notify-me flow.
- Starter bundle concept for beginners.
- Marketplace listing approval status is visible and human-readable.
- Partner profiles show only trust-relevant data, avoiding clutter.
- Report-listing flow for welfare, fraud, or inaccurate listing details.
- Governance UX should feel fair but firm: community-driven, founder-controlled quality.
- **Order tracking page**: after purchase, buyer sees real-time QR-based shipment status (PACKED → HANDED_OVER → IN_TRANSIT → DELIVERED) with timestamps, "Confirm delivery" button, and "Report an issue" option.
- **Delivery method display**: on listing detail and checkout, clearly show seller's offered delivery methods (personal pickup, personal delivery, carrier) with associated costs and timeframes.
- **Verified Shipper badge**: visible on listing cards, listing detail, seller profile, and order tracking — signals seller has completed kit activation.
- **Phasmida certified shipping indicator**: visible on listings shipped in Phasmida branded boxes (QR-verified).

## Content Tone
- Expert but warm
- Educational, never intimidating
- Encouraging curiosity and responsible care

## Design System Expectations
- Reusable components and tokens (colors, spacing, type scale, cards, badges, callouts)
- Scalable navigation for future species expansion
- Accessibility-minded contrast and hierarchy
- Responsive behavior for desktop and mobile

## Taxonomy Alignment Constraint
- Listing architecture, filters, and seller labels must align with [burza-taxonomy-v1.md](burza-taxonomy-v1.md).
- Do not invent category names or listing field semantics that conflict with taxonomy v1.

## Final Generation Request (Paste This Into Stitch)

Design a modern, minimalist, and highly original hybrid website for **Phasmida** — a stick insect brand that combines curated Burza marketplace, educational hub, and controlled community exchange. This is not a generic classifieds board. Education is first-class, and trading is governed by Phasmida standards.

### Hard Requirements
- Homepage begins with a **large cinematic hero section featuring Medauroidea extradentata** specifically (not another species). Full viewport height, atmospheric, premium.
- Exactly **two launch categories**: **Živi kukci** (Live insects) and **Oprema za insektarij** (Insectarium equipment).
- A rich **Learn section** (Enciklopedija + Beginner Guides + Blog) that is equal in visual weight and prominence to the Burza marketplace. This is a core differentiator.
- Include a dedicated **Burza / Exchange** section for vetted partner listings with trust badges and moderation states.
- Enforce single-channel commerce in v1: **all purchasable items go through Burza listings**, with clear seller labels (Phasmida Brand Seller vs Verified Partner Seller).
- **Fulfillment model**: sellers must purchase Phasmida Shipping Kits (branded boxes + pre-printed QR labels) to activate live listings. Platform provides full QR-based shipment tracking. Seller handles packing and shipping. Include **"Verified Shipper" badge** and **"Phasmida certified shipping" indicator** throughout listing cards, detail pages, and order tracking.
- **Order tracking page**: buyers see QR-based real-time shipment status (PACKED → HANDED_OVER → IN_TRANSIT → DELIVERED), confirm delivery, and can open disputes.
- **EU-friendly bilingual** (Croatian and English) with persistent language switcher.
- **Original art direction** — must not look like a standard e-commerce template.
- Respect the "Homepage compact visual specs (for Stitch)" block as implementation guidance for sections 1-10.
- Include official Discord community entry points in v1 (Section 9 CTA and footer), while keeping Burza as the only sales channel.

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
5. Species spotlight (Medauroidea extradentata profile preview bridging marketplace ↔ wiki)
6. Life cycle visual (Jaje → Nimfa → Odrasla jedinka)
7. Learn teaser (2-3 editorial cards to top wiki/blog articles)
8. Trust & values strip (4 icons: ethical care, beginner guidance, QR-tracked delivery, expert support)
9. Newsletter / community CTA
10. Structured footer

### Pages to Generate
1. **Homepage** — follow the 10-section blueprint above.
2. **Burza listing marketplace** — card-based listing catalog with filters (category, seller type, difficulty, availability), care difficulty badges, stock indicators.
3. **Product detail** — specs, care level, what's included, delivery section (seller's methods, costs, timeframe, Phasmida certified shipping badge, Verified Shipper badge), cross-sell ("Often bought together"), contextual link to species wiki page.
4. **Learn hub** — central landing with featured article, species grid, beginner guides, latest blog posts, search with autocomplete.
5. **Burza listing hub** — vetted partner listings with filters, trust indicators, listing status, and policy links.
6. **Partner breeder profile** — bio, standards compliance, ratings, active listings, shipping methods, "Verified Shipper" badge status, Phasmida kit usage indicator.
7. **Species profile** (Medauroidea extradentata) — hero photo, quick-reference stats, full care guide, life cycle visual, breeding info, photo gallery, "Buy this species" CTA.
8. **Beginner guide** — step-by-step article layout with inline product recommendations.
9. **Blog listing** — tag filtering, search, article cards with reading time.
10. **About / O nama** — story-driven, philosophy, values.
11. **Help / FAQ** — accordion by topic, contact CTA.
12. **Partner Program / Standardi** — onboarding workflow (including Kit Purchase + Activation steps), trust framework, governance rules, fee bonus explanation.
13. **Community / Zajednica** — lightweight landing with official Discord invite, community rules summary, and expectations.
14. **Order Tracking** — QR-based shipment status page showing lifecycle states (PACKED → HANDED_OVER → IN_TRANSIT → DELIVERED) with timestamps, delivery confirmation button, and dispute option.

### UX Principles Throughout
- Every product links to relevant care knowledge.
- Every knowledge article links to relevant products (naturally, not forced).
- Every partner listing links to species care knowledge and welfare notes.
- Channel clarity is explicit: Burza is the single commerce channel; seller label is always visible.
- Community contribution is enabled, but quality gates are explicit and centralized.
- A first-time visitor should leave feeling smarter, even if they buy nothing.
- Trust cues appear near every conversion point.
- The experience feels like a guided journey, not a catalog.

### Content Tone
- Expert but warm. Educational, never intimidating. Encouraging curiosity and responsible care.
- Croatian microcopy default; see bilingual microcopy table in the specification document for exact label pairs.

Generate a cohesive, production-ready design system and all listed pages with consistent components, tokens, and interaction patterns.
