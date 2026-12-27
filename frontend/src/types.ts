export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  credits_balance?: number;
  plan_name?: string;
  created_at: string;
  last_login_at: string;
}

export interface PricingPlan {
  id: string;
  name: string;
  subtitle: string;
  billing_type: "one_time" | "monthly";
  credits: number;
  price_ils: number;
  price_usd: number;
  price_thb?: number;
  badge: string;
  features: string[];
  [key: string]: unknown;
}

export interface CreditLedgerEntry {
  id: number;
  delta: number;
  reason: string;
  ref_id: string;
  created_at: string;
}

export interface WalletStatus {
  credits_balance: number;
  plan_name: string;
  is_unlimited?: boolean;
  plans: PricingPlan[];
  ledger: CreditLedgerEntry[];
  live_checkout_configured: boolean;
}

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  nx1: number;
  ny1: number;
  nx2: number;
  ny2: number;
  confidence: number;
  label: string;
}

export interface WebMatch {
  title: string;
  url: string;
  snippet: string;
  image_url?: string | null;
  source: string;
}

export interface UnidentifiedBox {
  id: string;
  bbox: BoundingBox;
  shelf_row: number;
  reason: string;
  confidence: number;
}

export interface PublishedPlatformRef {
  platform: string;
  external_id: string;
  external_url: string;
  status: string;
  published_at: string;
  error: string;
}

export type ImageMode = "crop" | "studio" | "web";
export type RoundingMode = "whole" | "dot90" | "exact";

export interface ProductItem {
  id: string;
  scan_id: string;
  sku: string;
  title: string;
  brand: string;
  variant: string;
  category: string;
  short_summary?: string;
  description: string;
  highlights?: string[];
  how_to_use?: string;
  specs?: string;
  sizes?: string[];
  colors?: string[];
  cost_price?: number | null;
  source_store?: string;
  bin_location?: string;
  acquired_date?: string;
  condition?: string;
  shipping_profile?: string;
  sku_locked?: boolean;
  shelf_price: number | null;
  shelf_currency: string;
  sell_price: number;
  sell_currency: string;
  market_price?: number | null;
  market_price_low?: number | null;
  market_price_high?: number | null;
  market_currency?: string;
  market_source?: string;
  web_match_score?: number;
  facing_count: number;
  shelf_row: number;
  bbox: BoundingBox;
  all_bboxes: BoundingBox[];
  crop_url: string;
  studio_crop_url: string;
  selected_image_mode: ImageMode;
  web_image_url?: string | null;
  web_image_candidates: string[];
  extra_photo_urls?: string[];
  web_matches: WebMatch[];
  barcode?: string | null;
  ocr_raw_text: string;
  price_tag_text: string;
  tags: string[];
  social_caption: string;
  enriched: boolean;
  enrichment_source?: string;
  confidence: number;
  published: boolean;
  published_platforms?: Record<string, PublishedPlatformRef>;
}

export interface ScanRecord {
  id: string;
  user_id?: string;
  filename: string;
  image_url: string;
  annotated_url: string;
  width: number;
  height: number;
  created_at: string;
  detection_engine: string;
  raw_detection_count: number;
  product_count: number;
  shelf_currency: string;
  sell_currency: string;
  exchange_rate: number;
  markup_percent: number;
  rounding_mode: RoundingMode;
  store_name: string;
  export_unlocked?: boolean;
  auto_publish_summary?: PublishResult[];
  unidentified_boxes?: UnidentifiedBox[];
  products: ProductItem[];
}

export interface ScanSummary {
  id: string;
  filename: string;
  image_url: string;
  annotated_url: string;
  created_at: string;
  detection_engine: string;
  raw_detection_count: number;
  product_count: number;
  store_name: string;
}

export interface SampleImage {
  id: string;
  title: string;
  subtitle: string;
  image_url: string;
}

export interface ListingPreset {
  id: string;
  name: string;
  category: string;
  condition: string;
  shipping_profile: string;
  markup_percent: number;
  source_store: string;
  custom_description_footer: string;
}

export interface SavedDescriptionTemplate {
  id: string;
  name: string;
  body: string;
}

export interface HandoffState {
  scan_id: string;
  filename: string;
  product_count: number;
  device_label: string;
  saved_at: string;
}

export interface AppSettings {
  gemini_api_key: string;
  has_gemini_key: boolean;
  gemini_api_key_masked: string;
  gemini_model: string;
  default_shelf_currency: string;
  default_sell_currency: string;
  default_exchange_rate: number;
  default_markup_percent: number;
  default_rounding_mode: RoundingMode;
  detection_confidence: number;
  deduplicate_facings: boolean;
  auto_enrich_limit: number;
  auto_select_web_image: boolean;
  store_name: string;
  exchange_presets?: Record<string, number>;
  sku_format?: string;
  sku_counter?: number;
  saved_sources?: string[];
  listing_presets?: ListingPreset[];
  saved_descriptions?: SavedDescriptionTemplate[];
  handoff_state?: HandoffState | null;
}

export interface IntegrationsView {
  has_gemini_key: boolean;
  gemini_api_key_masked: string;
  gemini_model: string;
  has_openai_key: boolean;
  openai_api_key_masked: string;
  openai_model: string;

  has_serpapi_key: boolean;
  serpapi_api_key_masked: string;
  has_google_cse_key: boolean;
  google_cse_api_key_masked: string;
  google_cse_cx: string;
  auto_select_web_image: boolean;

  shopify_shop_domain: string;
  has_shopify_token: boolean;
  shopify_access_token_masked: string;
  shopify_api_version: string;
  shopify_auto_publish: boolean;
  shopify_ready: boolean;

  woo_store_url: string;
  has_woo_key: boolean;
  woo_consumer_key_masked: string;
  has_woo_secret: boolean;
  woo_consumer_secret_masked: string;
  woo_auto_publish: boolean;
  woo_ready: boolean;

  shopee_partner_id?: string;
  has_shopee_partner_key?: boolean;
  shopee_partner_key_masked?: string;
  shopee_shop_id?: string;
  has_shopee_token?: boolean;
  shopee_access_token_masked?: string;
  shopee_region?: string;
  shopee_auto_publish?: boolean;
  shopee_ready?: boolean;

  tiktok_app_key?: string;
  has_tiktok_app_secret?: boolean;
  tiktok_app_secret_masked?: string;
  tiktok_shop_cipher?: string;
  has_tiktok_token?: boolean;
  tiktok_access_token_masked?: string;
  tiktok_region?: string;
  tiktok_auto_publish?: boolean;
  tiktok_ready?: boolean;

  webhook_url: string;
  has_webhook_key: boolean;
  webhook_api_key_masked: string;
  webhook_platform_label: string;
  webhook_auto_publish: boolean;
  webhook_ready: boolean;
}

export interface PublishResult {
  platform: string;
  ok: boolean;
  published_count: number;
  failed_count: number;
  error?: string;
  errors?: string[];
}


export interface StoreProfile {
  user_id?: string;
  store_slug: string;
  store_name: string;
  tagline: string;
  whatsapp_number: string;
  line_id: string;
  promptpay_id: string;
  stripe_payment_link: string;
  currency: string;
  updated_at?: string;
}

export interface OrderItem {
  product_id: string;
  title: string;
  sku: string;
  quantity: number;
  unit_price: number;
  image_url: string;
}

export interface StoreOrder {
  id: string;
  seller_user_id: string;
  store_slug: string;
  buyer_name: string;
  buyer_contact: string;
  buyer_address: string;
  payment_method: string;
  items: OrderItem[];
  total_amount: number;
  currency: string;
  status: "new" | "paid" | "shipped" | "completed" | "cancelled";
  note: string;
  created_at: string;
}
