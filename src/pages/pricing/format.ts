/**
 * Shared helpers for the membership admin pages (Pricing, Memberships,
 * Membership payments). Shapes and codes follow
 * docs/stories/pricing-engine-api-contract.md exactly.
 */

export type Currency = "NGN" | "USD";

/** Whole units with 2 decimals, as the API sends them (numbers, or decimal strings on raw rows). */
export const toAmount = (v: number | string | null | undefined): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/**
 * ₦60,000 / ₦12,345.67 / US$50.00. NGN drops ".00" for whole naira, as
 * prices are written everywhere else in TradelyX; USD always shows cents.
 * A negative amount (a credit) shows as "−₦12,345.67".
 */
export const money = (amount: number | string | null | undefined, currency: string | null | undefined): string => {
  const n = toAmount(amount);
  const abs = Math.abs(n);
  const whole = Math.round(abs * 100) % 100 === 0;
  const sign = n < 0 ? "−" : "";
  if (currency === "NGN") {
    return `${sign}₦${abs.toLocaleString("en-NG", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
  }
  if (currency === "USD") {
    return `${sign}US$${abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${sign}${currency ?? ""} ${abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim();
};

/** "0.0750" → "7.5%" */
export const percent = (rate: number | string | null | undefined) => `${Math.round(toAmount(rate) * 10000) / 100}%`;

/** A typed amount: digits, an optional decimal point and up to 2 decimals. Commas are ignored. */
export const parseAmount = (raw: string): number | null => {
  const s = raw.replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Number(s);
};

export const REASON_MAX = 500;
/** Every staff write needs a reason, 1–500 characters after trimming (REASON_REQUIRED). */
export const reasonOk = (reason: string) => {
  const t = reason.trim();
  return t.length >= 1 && t.length <= REASON_MAX;
};

// ---------------------------------------------------------------- refusals

/** The backend's error body: { success:false, code, message, error, data? } */
export type MembershipFailure = {
  status?: number | string;
  data?: {
    code?: string;
    message?: string;
    error?: string;
    data?: Record<string, unknown> & {
      affected?: number;
      expected?: number;
      currency?: string;
      subscriptions?: number;
      checkouts?: number;
      issues?: { path: string; message: string }[];
    };
  };
};

/** The failure, from an unwrap() rejection or a query's `error` */
export const failureOf = (err: unknown): MembershipFailure | undefined => {
  const nested = (err as { error?: MembershipFailure } | undefined)?.error;
  return nested && typeof nested === "object" && "status" in nested ? nested : (err as MembershipFailure | undefined);
};

export const codeOf = (err: unknown) => failureOf(err)?.data?.code;
export const statusOf = (err: unknown) => failureOf(err)?.status;

/**
 * What to tell staff. The server's English is written to be read on its own,
 * so it is used as is; a validation failure adds the first field it names.
 */
export const messageOf = (err: unknown, fallback = "That didn't work. Try again."): string => {
  const f = failureOf(err);
  if (f?.status === "FETCH_ERROR") return "Can't reach the server. Check your connection and try again.";
  const issue = f?.data?.data?.issues?.[0];
  const base = f?.data?.message || f?.data?.error || fallback;
  return f?.data?.code === "VALIDATION" && issue ? `${base} (${issue.path || "body"}: ${issue.message})` : base;
};

/** A 403 from a route guard (no code) or PERMISSION_DENIED: this staff account lacks the section */
export const isNoAccess = (err: unknown) => statusOf(err) === 403;

// ---------------------------------------------------------------- dates

/** An ISO date as the value of an <input type="date"> (local calendar day) */
export const toDateInput = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/**
 * A picked day as the end of that day in West Africa Time (23:59:59 WAT =
 * 22:59:59Z), so "grace ends 31 Mar" keeps the whole of 31 March.
 */
export const endOfDayWAT = (day: string): string | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(`${day}T22:59:59.000Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export const daysBetween = (fromIso: string, toIso: string) => Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 86_400_000);
