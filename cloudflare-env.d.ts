declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    MERCADO_PAGO_ACCESS_TOKEN?: string;
    MERCADO_PAGO_PUBLIC_KEY?: string;
    ONLINE_PAYMENTS_ENABLED?: string;
    STORE_ADMIN_KEY?: string;
  }
}
