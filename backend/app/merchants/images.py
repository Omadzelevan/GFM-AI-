"""Product imagery shared by the catalog, baskets and orders.

The demo catalog has no per-product photo assets, so each product renders with
a real photograph of its category. The mapping is deterministic and lives in
one place, so a future per-product `image_url` can replace it without touching
the payload builders.
"""
from __future__ import annotations

CATEGORY_IMAGES: dict[str, str] = {
    "dairy": "/products/dairy.jpg",
    "bakery": "/products/bakery.jpg",
    "eggs": "/products/eggs.jpg",
    "meat": "/products/meat.jpg",
    "seafood": "/products/seafood.jpg",
    "produce": "/products/produce.jpg",
    "pantry": "/products/pantry.jpg",
    "beverages": "/products/beverages.jpg",
    "household": "/products/household.jpg",
    "personal_care": "/products/household.jpg",
    "baby": "/products/baby.jpg",
    "pharmacy": "/products/pharmacy.jpg",
    "alcohol": "/products/alcohol.jpg",
}

DEFAULT_PRODUCT_IMAGE = "/products/pantry.jpg"


def product_image(category: str | None) -> str:
    return CATEGORY_IMAGES.get(category or "", DEFAULT_PRODUCT_IMAGE)
