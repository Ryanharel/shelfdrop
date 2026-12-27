from __future__ import annotations

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class BoundingBox(BaseModel):
    x1: int
    y1: int
    x2: int
    y2: int
    nx1: float
    ny1: float
    nx2: float
    ny2: float
    confidence: float = 0.0
    label: str = "product"


class WebMatch(BaseModel):
    title: str
    url: str
    snippet: str = ""
    image_url: Optional[str] = None
    source: str = "web"


class UnidentifiedBox(BaseModel):
    id: str
    bbox: BoundingBox
    shelf_row: int = 1
    reason: str = "unrecognized"
    confidence: float = 0.0


class PublishedPlatformRef(BaseModel):
    platform: str
    external_id: str = ""
    external_url: str = ""
    status: str = "published"
    published_at: str = ""
    error: str = ""


class ProductItem(BaseModel):
    id: str
    scan_id: str
    sku: str
    title: str
    brand: str = ""
    variant: str = ""
    category: str = "General Merchandise"
    short_summary: str = ""
    description: str = ""
    highlights: List[str] = Field(default_factory=list)
    how_to_use: str = ""
    specs: str = ""
    sizes: List[str] = Field(default_factory=list)
    colors: List[str] = Field(default_factory=list)
    cost_price: Optional[float] = None
    source_store: str = ""
    bin_location: str = ""
    acquired_date: str = ""
    condition: str = "New"
    shipping_profile: str = ""
    sku_locked: bool = False
    shelf_price: Optional[float] = None
    shelf_currency: str = "THB"
    sell_price: float = 0.0
    sell_currency: str = "USD"
    market_price: Optional[float] = None
    market_price_low: Optional[float] = None
    market_price_high: Optional[float] = None
    market_currency: str = "USD"
    market_source: str = ""
    web_match_score: float = 0.0
    facing_count: int = 1
    shelf_row: int = 1
    bbox: BoundingBox
    all_bboxes: List[BoundingBox] = Field(default_factory=list)
    crop_url: str
    studio_crop_url: str
    selected_image_mode: Literal["crop", "studio", "web"] = "studio"
    web_image_url: Optional[str] = None
    web_image_candidates: List[str] = Field(default_factory=list)
    extra_photo_urls: List[str] = Field(default_factory=list)
    web_matches: List[WebMatch] = Field(default_factory=list)
    barcode: Optional[str] = None
    ocr_raw_text: str = ""
    price_tag_text: str = ""
    tags: List[str] = Field(default_factory=list)
    social_caption: str = ""
    enriched: bool = False
    enrichment_source: str = ""
    confidence: float = 0.5
    published: bool = True
    published_platforms: Dict[str, PublishedPlatformRef] = Field(default_factory=dict)


class ScanRecord(BaseModel):
    id: str
    user_id: str = ""
    filename: str
    image_url: str
    annotated_url: str
    width: int
    height: int
    created_at: str
    detection_engine: str
    raw_detection_count: int
    product_count: int
    shelf_currency: str = "THB"
    sell_currency: str = "USD"
    exchange_rate: float = 0.03
    # Signed bulk percentage adjustment relative to shelf image price (-90% cheaper .. +300% more expensive)
    markup_percent: float = 25.0
    rounding_mode: Literal["whole", "dot90", "exact"] = "whole"
    store_name: str = "My Store"
    export_unlocked: bool = False
    auto_publish_summary: List[dict] = Field(default_factory=list)
    unidentified_boxes: List[UnidentifiedBox] = Field(default_factory=list)
    products: List[ProductItem] = Field(default_factory=list)


class ListingPreset(BaseModel):
    id: str
    name: str
    category: str = ""
    condition: str = "New"
    shipping_profile: str = ""
    markup_percent: float = 25.0
    source_store: str = ""
    custom_description_footer: str = ""


class SavedDescriptionTemplate(BaseModel):
    id: str
    name: str
    body: str


class HandoffState(BaseModel):
    scan_id: str = ""
    filename: str = ""
    product_count: int = 0
    device_label: str = "Mobile"
    saved_at: str = ""


class AppSettings(BaseModel):
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.1-flash-lite"
    default_shelf_currency: str = "THB"
    default_sell_currency: str = "USD"
    default_exchange_rate: float = 0.03
    default_markup_percent: float = 25.0
    default_rounding_mode: Literal["whole", "dot90", "exact"] = "dot90"
    detection_confidence: float = 0.10
    deduplicate_facings: bool = True
    auto_enrich_limit: int = 35
    auto_select_web_image: bool = True
    auto_delete_source_photo: bool = False
    store_name: str = "ShelfDrop Store"
    sku_format: str = "{source}-{cost}-{date}-{bin}-{number}"
    sku_counter: int = 1
    saved_sources: List[str] = Field(default_factory=list)
    listing_presets: List[ListingPreset] = Field(default_factory=list)
    saved_descriptions: List[SavedDescriptionTemplate] = Field(default_factory=list)
    handoff_state: Optional[HandoffState] = None


class UserIntegrations(BaseModel):
    # 1. Vision AI APIs
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.1-flash-lite"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    # 2. Web Catalog & Visual Search APIs
    serpapi_api_key: str = ""
    google_cse_api_key: str = ""
    google_cse_cx: str = ""
    auto_select_web_image: bool = True

    # 3. Shopify Admin API
    shopify_shop_domain: str = ""
    shopify_access_token: str = ""
    shopify_api_version: str = "2025-01"
    shopify_auto_publish: bool = False

    # 4. WooCommerce REST API
    woo_store_url: str = ""
    woo_consumer_key: str = ""
    woo_consumer_secret: str = ""
    woo_auto_publish: bool = False

    # 5. Shopee Open Platform Partner API (Thailand & SEA)
    shopee_partner_id: str = ""
    shopee_partner_key: str = ""
    shopee_shop_id: str = ""
    shopee_access_token: str = ""
    shopee_region: str = "TH"
    shopee_auto_publish: bool = False

    # 6. TikTok Shop Partner API (US & Thailand)
    tiktok_app_key: str = ""
    tiktok_app_secret: str = ""
    tiktok_shop_cipher: str = ""
    tiktok_access_token: str = ""
    tiktok_region: str = "US"
    tiktok_auto_publish: bool = False

    # 7. Custom Store Webhook / Make.com / Zapier API
    webhook_url: str = ""
    webhook_api_key: str = ""
    webhook_platform_label: str = "TikTok Shop / Webhook"
    webhook_auto_publish: bool = False


class ProductUpdateRequest(BaseModel):
    sku: Optional[str] = None
    sku_locked: Optional[bool] = None
    title: Optional[str] = None
    brand: Optional[str] = None
    variant: Optional[str] = None
    category: Optional[str] = None
    short_summary: Optional[str] = None
    description: Optional[str] = None
    highlights: Optional[List[str]] = None
    how_to_use: Optional[str] = None
    specs: Optional[str] = None
    sizes: Optional[List[str]] = None
    colors: Optional[List[str]] = None
    cost_price: Optional[float] = None
    source_store: Optional[str] = None
    bin_location: Optional[str] = None
    acquired_date: Optional[str] = None
    condition: Optional[str] = None
    shipping_profile: Optional[str] = None
    extra_photo_urls: Optional[List[str]] = None
    shelf_price: Optional[float] = None
    sell_price: Optional[float] = None
    facing_count: Optional[int] = None
    selected_image_mode: Optional[Literal["crop", "studio", "web"]] = None
    web_image_url: Optional[str] = None
    tags: Optional[List[str]] = None
    social_caption: Optional[str] = None
    published: Optional[bool] = None


class ScanPricingUpdateRequest(BaseModel):
    shelf_currency: Optional[str] = None
    sell_currency: Optional[str] = None
    exchange_rate: Optional[float] = None
    markup_percent: Optional[float] = None
    rounding_mode: Optional[Literal["whole", "dot90", "exact"]] = None
    store_name: Optional[str] = None
