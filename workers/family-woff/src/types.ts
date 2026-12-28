// Minimal structural interfaces for Cloudflare Workers + D1. No Worker globals enter the PWA build.
export type Slot = 'ao' | 'riku';
export interface Result<T> {
  success: boolean;
  results: T[];
  meta: {changes: number};
}
export interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<Result<T>>;
  run<T = Record<string, unknown>>(): Promise<Result<T>>;
}
export interface DB {
  prepare(sql: string): Statement;
  batch<T = Record<string, unknown>>(statements: Statement[]): Promise<Result<T>[]>;
}
export interface Env {
  DB: DB;
  PWA_ORIGIN: string;
  KAKE_PWA_ORIGIN?: string; // Additive opt-in; enable only after migration 0002.
  IO_PWA_ORIGIN?: string; // Additive opt-in; enable only after migration 0003.
  CLOUD_SAVE_ENABLED?: string; // 'false' turns the v2 cloud-save routes off (404).
  COG_PROFILE_ENABLED?: string; // 'false' hides the compass and stops its monthly writes.
  DIGEST_DETAIL?: string; // 'full' (default) or 'neutral' (legacy text-only Flex).
  WOFF_ID: string;
  WOFF_SECRET: string;
  WOFF_TENANT_ID: string;
  WOFF_CLIENT_ID: string;
  ALLOWED_PARENT_USER_IDS: string;
  ALLOWED_CHANNEL_ID: string;
  ALLOWED_DOMAIN_ID: string;
  BOT_ID: string;
  BOT_CLIENT_ID: string;
  BOT_CLIENT_SECRET: string;
  BOT_SERVICE_ACCOUNT: string;
  BOT_PRIVATE_KEY: string;
  DIGEST_ENABLED: string;
}
