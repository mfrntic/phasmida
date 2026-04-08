# Phasmida Burza Taxonomy v1

## Purpose
Define a single, implementation-ready taxonomy for the Phasmida Burza marketplace.
This taxonomy standardizes how listings are created, validated, filtered, and displayed across HR/EN.

## Scope
- In scope: EU-friendly v1 marketplace taxonomy
- In scope: listing structure for both seller types (Phasmida Brand Seller and Verified Partner Seller)
- Out of scope: global compliance automation, advanced ML ranking

## Core Principle
Burza is a single commerce channel. Every purchasable item is a listing.
There is no separate "direct shop" model.

## Seller Taxonomy

### Seller Types
1. `phasmida_brand_seller`
- Platform-owned seller profile
- Can list all allowed categories after internal QA

2. `verified_partner_seller`
- Externally onboarded and approved seller
- Can list categories allowed by partner policy and verification level

### Seller Trust States
1. `trial`
2. `verified`
3. `paused`
4. `removed`

## Listing Taxonomy

### Category Tree (Level 1)
1. `live-insects`
2. `eggs`
3. `ready-terrariums`
4. `equipment`
5. `care-addons`

### Category Subtypes (Level 2)
1. `live-insects`
- `nymph`
- `subadult`
- `adult`
- `mixed-stage-pack`

2. `eggs`
- `single-species-oothecae`
- `egg-starter-pack`

3. `ready-terrariums`
- `starter-kit`
- `classroom-kit`
- `premium-display-kit`

4. `equipment`
- `enclosure`
- `substrate`
- `humidity-tools`
- `feeding-tools`
- `climbing-decor`

5. `care-addons`
- `care-guide-pack`
- `maintenance-bundle`
- `replacement-consumables`

## Common Listing Schema (Required for All Listings)

### Identity
- `listing_id` (system generated)
- `seller_id`
- `seller_type` (`phasmida_brand_seller` or `verified_partner_seller`)
- `category_l1`
- `category_l2`
- `title_hr`
- `title_en`
- `description_hr`
- `description_en`

### Pricing and Availability
- `currency` (EUR only in v1)
- `price_gross`
- `stock_status` (`in_stock`, `low_stock`, `out_of_stock`, `preorder`)
- `quantity_available` (integer)

### Fulfillment
- `ship_from_country` (ISO-2)
- `ship_from_region`
- `delivery_methods` (array)
- `dispatch_time_days_min`
- `dispatch_time_days_max`

### Quality and Governance
- `listing_status` (`pending`, `approved`, `paused`, `removed`)
- `care_difficulty` (`beginner`, `intermediate`, `advanced`)
- `last_reviewed_at`
- `policy_flags` (array)

### Media
- `cover_image_url`
- `gallery_image_urls` (min 1, max 10)

### Content Links
- `species_profile_links` (array)
- `care_guide_links` (array)

## Category-Specific Required Fields

### A) Live Insects
- `species_latin`
- `species_common_hr`
- `species_common_en`
- `life_stage`
- `hatch_window`
- `sexing_status` (`unsexed`, `mixed`, `sexed`)
- `feeding_plants`
- `temp_range_c`
- `humidity_range_pct`
- `welfare_note`

### B) Eggs
- `species_latin`
- `collection_date`
- `estimated_hatch_window`
- `incubation_temp_range_c`
- `incubation_humidity_range_pct`
- `storage_instructions`
- `viability_note`

### C) Ready Terrariums
- `tank_size_label` (`S`, `M`, `L`)
- `dimensions_cm` (LxWxH)
- `included_items` (array)
- `recommended_species`
- `recommended_life_stage`
- `care_readiness_score` (0-100)

### D) Equipment
- `spec_type`
- `material`
- `dimensions_or_volume`
- `compatibility_tags` (array)
- `usage_notes`

### E) Care Addons
- `addon_type`
- `included_items` (array)
- `intended_use`
- `renewal_frequency_hint`

## Validation Rules (v1)

### Hard Validation
1. Listing cannot be approved without both HR and EN title/description.
2. Listing cannot be approved without seller label and trust state.
3. Live insects and eggs require species and welfare fields.
4. Price must be > 0 and currency must be EUR.
5. Dispatch window must be logical: `min <= max`.
6. At least one care content link required before approval.

### Soft Validation (Warnings)
1. Image quality below threshold.
2. Description too short (< 120 characters).
3. Missing optional FAQ block.

## Filtering and Facets

### Global Facets
- Category
- Seller type
- Seller trust state
- Price range
- Availability
- Care difficulty
- Ship-from country
- Delivery method

### Biological Facets (Live Insects and Eggs)
- Species
- Life stage
- Hatch window
- Temperature range
- Humidity range

### Kit/Equipment Facets
- Kit size (S/M/L)
- Compatibility tags
- Included components

## Sorting Rules (v1)
1. `relevance`
2. `newest`
3. `price_asc`
4. `price_desc`
5. `trust_priority` (Verified over Trial)

## Listing Lifecycle
1. `draft`
2. `submitted`
3. `pending_review`
4. `approved`
5. `paused`
6. `removed`

## Moderation Checklist (Minimum)
1. Correct category and subtype
2. Seller label visible and correct
3. Mandatory fields complete
4. Welfare/care claims not misleading
5. Shipping promises realistic
6. Linked care content is relevant

## Taxonomy-Driven UX Requirements
1. Category navigation must map directly to `category_l1` and `category_l2`.
2. Seller label badge must appear on card and detail page.
3. Filters must be consistent between HR and EN versions.
4. Empty states should recommend nearby taxonomy branches.

## Navigation Taxonomy (Sitemap Contract v1)

### Canonical Route IDs
1. `home`
2. `burza`
3. `learn_hub`
4. `encyclopedia`
5. `about`
6. `help`
7. `partner_program`
8. `cart`

### Route Map (HR/EN)
1. `home` -> `/`
2. `burza` -> `/burza`
3. `learn_hub` -> `/nauci` (HR), `/learn` (EN)
4. `encyclopedia` -> `/enciklopedija` (HR), `/encyclopedia` (EN)
5. `about` -> `/o-nama` (HR), `/about` (EN)
6. `help` -> `/pomoc` (HR), `/help` (EN)
7. `partner_program` -> `/partner-program`
8. `cart` -> `/kosarica` (HR), `/cart` (EN)

### Burza Category-to-Route Mapping
1. `live-insects` -> `/burza/zivi-kukci`
2. `eggs` -> `/burza/jaja`
3. `ready-terrariums` -> `/burza/gotovi-terariji`
4. `equipment` -> `/burza/oprema`
5. `care-addons` -> `/burza/dodaci-za-brigu`

### Detail Route Patterns
1. Listing detail -> `/burza/listing/{listing-slug}`
2. Species profile -> `/enciklopedija/vrsta/{species-slug}` (HR), `/encyclopedia/species/{species-slug}` (EN)
3. Guides index -> `/nauci/vodici` (HR), `/learn/guides` (EN)
4. Blog index -> `/nauci/blog` (HR), `/learn/blog` (EN)

### Navigation Constraints
1. Primary desktop nav must prioritize exactly three core entries: Burza, Enciklopedija, Naučite/Learn.
2. About, Help, and Partner Program belong to utility/footer navigation.
3. Encyclopedia is top-level in navigation and must not be nested under Learn in primary navigation.
4. Route IDs and labels must remain canonical across localization to avoid navigation drift.

## API/Backend Contract Hints
Use enums for all taxonomy-controlled fields:
- `seller_type`
- `seller_trust_state`
- `category_l1`
- `category_l2`
- `listing_status`
- `care_difficulty`
- `stock_status`

## Analytics Events (Taxonomy-Aware)
1. `listing_view`
2. `filter_applied`
3. `seller_badge_clicked`
4. `care_link_clicked`
5. `add_to_cart`
6. `checkout_started`
7. `checkout_completed`

Track with dimensions:
- `category_l1`
- `category_l2`
- `seller_type`
- `seller_trust_state`

## Acceptance Criteria
1. Every listing can be mapped to one Level 1 category and one Level 2 subtype.
2. Every listing has valid seller label and trust state.
3. Approval workflow blocks listings with missing required taxonomy fields.
4. Filters and sorting can be implemented directly from this taxonomy without adding undocumented fields.
5. HR/EN listing fields support bilingual presentation with the same taxonomy identifiers.
