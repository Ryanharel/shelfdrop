# ShelfDrop AI — Brand Guidelines

> Generated using the `/brand` framework (`ui-ux-pro-max-skill`) aligned with `/unslop` and `taste-skill` (v2.6) craft standards.

---

## 1. Brand Positioning & Product Essence

- **Product:** ShelfDrop AI turns a phone photo of a retail shelf, rack, or single garment into verified, multi-photo marketplace listings ready for Shopify, Shopee, Lazada, TikTok Shop, eBay, Amazon, and WooCommerce.
- **Audience:** Cross-border resellers, sourcing agents, boutique owners, and local merchants in the **United States** and **Thailand** (plus Hebrew-speaking founders/operators).
- **Differentiator vs. Vendoo / Photoroom:** Competitors process one item at a time. ShelfDrop separates an entire shelf or garment photo, matches exact SKUs visually via Google Lens, pulls official brand photography and live market prices, applies bulk `±%` margins, and exports cleanly for both US and Southeast Asian marketplaces.
- **Brand Character (3 Concrete Words):** **Precise, Merchandising-first, Grounded** *(never generic "futuristic / neon / AI-magic")*.
- **Brand World:** A physical retail merchandising studio — warm off-white photo sweep, crisp hangtags, thermal shelf price labels, barcode precision, and shipping-label typography.

---

## 2. Visual Identity & Color System

> **Rule:** Quiet neutral surfaces so the seller's **actual product photography** carries the color. Zero purple-to-pink gradients, zero glowing buttons, zero decorative blobs.

| Role | Name | Hex | Usage |
|---|---|---|---|
| **Page Background** | Studio Paper | `#FAF9F6` | Main canvas background (warm daylight sweep) |
| **Card / Surface** | Pure Sweep | `#FFFFFF` | Product cards, studio image boxes, modals |
| **Elevated Panel** | Stone Tint | `#F3F2EE` | Secondary controls, table headers, subtle grouped trays |
| **Border Hairline** | Ink 9% | `rgba(17, 19, 21, 0.09)` | Quiet structural borders on cards and inputs |
| **Text Primary** | Carbon Ink | `#111315` | Headlines, prices, product titles |
| **Text Secondary** | Slate Ink | `#4B525A` | Descriptions, body copy, navigation links |
| **Text Muted** | Label Gray | `#78808A` | SKUs, shelf row metadata, helper captions |
| **Primary Accent** | Hangtag Vermilion | `#D94826` | Primary CTA button, active selection, margin highlight (4.7:1 contrast on white / crisp white text on `#C23B1B`) |
| **Accent Hover** | Deep Vermilion | `#B83718` | Button hover state |
| **Semantic Positive** | Verified Moss | `#15803D` | Verified Google Lens match, positive profit margin, export ready |
| **Semantic Warning** | Tag Ochre | `#B45309` | Discounted margin (`-%`), credit threshold notice |
| **Semantic Error** | Alert Crimson | `#B91C1C` | Auth errors, failed API publish |

---

## 3. Typography & Numeric Precision

- **Primary UI & Display Family:** `Plus Jakarta Sans` (Latin) + `Noto Sans Thai` (Thai) + `Heebo` (Hebrew) — crisp geometric clarity across LTR and RTL scripts.
- **Numeric / SKU / Price Family:** `JetBrains Mono` / `IBM Plex Mono` with `font-variant-numeric: tabular-nums` on every price, margin `%`, SKU, and credit count.
- **Weight Discipline:** Use weights `400`, `500`, and `600` (avoid heavy `900 / font-black` shouting). Let **size and contrast** carry hierarchy.
- **Casing:** Sentence case everywhere. No `UPPERCASE TRACKED EYEBROWS`, no italic emphasis.

---

## 4. Logo & Signature Detail

- **Logo Mark:** Flat monochrome solid Carbon Ink (`#111315`) geometric viewfinder frame + hangtag notch alongside the wordmark `ShelfDrop` (medium-semibold) with quiet muted `AI` tag — **no gradient tile, no sparkle icon**.
- **Signature Detail (Used Consistently Everywhere):** The **Price-Tag Margin Pill** (`฿169 → +35% → $6.90` in `tabular-nums` mono with a subtle hairline border) — connects what is physically on the shelf tag to what gets listed online.

---

## 5. Brand Voice & Copy Guidelines

| Do | Do Not |
|---|---|
| Plain merchant language: *"Snap a shelf. Export ready listings."* | Hype words: *"Supercharge", "Revolutionize", "Unlock AI magic", "Seamless"* |
| Real numbers & platform names: *"Shopify, Shopee, Lazada, eBay, Amazon CSV"* | Unverified claims: *"10x faster", "Loved by 10,000+ sellers"* |
| Calm, concise labels: *"Upload photos"*, *"Set margin"* | Exclamation marks (`!`, `!!`) or emoji clutter (`✨🚀🔥`) in UI chrome |
| Honest product scope: Marketplaces handle shipping/returns; Quick Catalog is for DM/chat | Overpromising logistics features that belong to marketplaces |

---

## 6. Design Token Mapping (Tailwind / CSS Variables)

```css
:root {
  --sd-bg: #FAF9F6;
  --sd-surface: #FFFFFF;
  --sd-surface-subtle: #F3F2EE;
  --sd-border: rgba(17, 19, 21, 0.09);
  --sd-ink: #111315;
  --sd-ink-secondary: #4B525A;
  --sd-ink-muted: #78808A;
  --sd-accent: #C93D1D;
  --sd-accent-hover: #AD3216;
  --sd-verified: #15803D;
  --sd-radius-control: 10px;
  --sd-radius-card: 14px;
  --sd-radius-panel: 18px;
}
```
