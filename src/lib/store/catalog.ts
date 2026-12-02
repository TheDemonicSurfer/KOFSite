// One personal-use, digital edition. The API reads the price from this catalog,
// never from a total, currency, or Stripe price ID submitted by the browser.
export const PRINT = {
  sku: "KOF-ER-001",
  name: "Eternal Rivals",
  type: "Digital art print",
  price: 800,
  currency: "usd",
  priceLabel: "$8.00",
  lookupKey: "kof_archive_eternal_rivals_usd_800_v1",
  description: "An original fan-art print of Kyo Kusanagi and Iori Yagami. A two-tone tribute to a rivalry that defined the arcade.",
  preview: "/images/store/eternal-rivals.webp",
  file: "eternal-rivals-300dpi.jpg",
  dimensions: "3000 × 4000 px",
} as const;

export type CheckoutMode = "stripe" | "demo" | "unavailable";
export const ORDER_ID = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
export const BAG_KEY = "kof-archive-bag-v1";
