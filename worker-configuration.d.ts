interface Env {
  DB: D1Database
  KV: KVNamespace
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  BROWSER?: any // opaque Cloudflare Browser Rendering binding
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ASSETS?: any  // CF Workers Assets binding — serves static files from public/
  GATEWAY_TOKEN?: string
  WRITE_TOKEN?: string
  CHAT_ENABLED?: string
  MONTHLY_SPEND_CAP_USD?: string
  TURNSTILE_SECRET_KEY?: string
  GOOGLE_MAPS_KEY?: string
}
