/** Names staff read for the membership keys the API uses. */

export const LIMIT_KEYS = ["rfq_per_month", "quotes_per_month", "active_products", "active_sell_offers", "ai_readings_per_day"] as const;
export type LimitKey = (typeof LIMIT_KEYS)[number];

/** The AI reading limit is always on (Gate 2 decision 1): numbers only, no switch, no scopes */
export const ALWAYS_ON_LIMIT: LimitKey = "ai_readings_per_day";

export const LIMIT_LABELS: Record<LimitKey, { name: string; unit: string; side: string; counts: string }> = {
  rfq_per_month: { name: "Buyer requests (RFQs/LPOs)", unit: "a month", side: "Buyers", counts: "Each open request a buyer posts themselves, in a switched-on category. Order now, product \"Request a quote\" and staff-posted requests never count." },
  quotes_per_month: { name: "Seller quotes", unit: "a month", side: "Sellers", counts: "Each new quote on a request in a switched-on category. Revisions and direct-order confirmations never count." },
  active_products: { name: "Active product listings", unit: "live at once", side: "Sellers", counts: "Products live now in a switched-on category. Deleting or deactivating one frees a slot." },
  active_sell_offers: { name: "Active sell offers", unit: "live at once", side: "Sellers", counts: "Sell offers live now (active and still valid) in a switched-on category." },
  ai_readings_per_day: { name: "AI document readings", unit: "a day", side: "Everyone", counts: "Always on, everywhere. Only the numbers per plan can change." },
};

export const limitName = (key: string) => LIMIT_LABELS[key as LimitKey]?.name ?? key;

/** Plan lengths as members read them; a missing length is a plan from before 3-month plans */
export const periodLabel = (p: string | null | undefined) => (p === "quarter" ? "3 months" : p === "month" ? "1 month" : "1 year");

export const AUDIENCE_LABEL: Record<string, string> = { seller: "Seller", buyer: "Buyer" };

export const GRANT_REASONS = [
  { value: "bank_transfer", label: "Bank transfer", detail: "They paid us offline. Records the payment and issues a receipt." },
  { value: "complimentary", label: "Complimentary", detail: "Free of charge. No payment and no receipt." },
  { value: "correction", label: "Correction", detail: "Putting right a mistake. No payment and no receipt." },
  { value: "other", label: "Other", detail: "Explain in the reason. No payment and no receipt." },
] as const;
export type GrantReason = (typeof GRANT_REASONS)[number]["value"];

export const SUB_STATUS_TONE: Record<string, "green" | "blue" | "gray"> = { active: "green", scheduled: "blue", ended: "gray" };

export const END_REASON_LABEL: Record<string, string> = { expired: "Expired", refunded: "Refunded", cancelled: "Cancelled", upgraded: "Upgraded" };

export const SOURCE_LABEL: Record<string, string> = { paystack: "Paystack", yellowcard: "Yellow Card", manual: "Staff (manual)" };

export const CHECKOUT_STATUS_LABEL: Record<string, string> = {
  mismatch: "Amount or currency didn't match",
  blocked: "Blocked",
  review: "Needs review",
  pending: "Pending",
  superseded: "Superseded",
  expired: "Expired",
  paid: "Paid",
  failed: "Failed",
};

/**
 * Countries offered as quick picks for limit switches: the pilot markets
 * first. Staff can add any other ISO-2 code by hand.
 */
export const QUICK_COUNTRIES = ["NG", "GH", "CI", "SN", "TG", "BJ", "EG", "KE", "CM", "ML", "BF", "NE", "GM", "SL", "LR", "GN", "GW", "CV"] as const;

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
})();

export const countryName = (code: string | null | undefined) => {
  if (!code) return "—";
  try {
    return regionNames?.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
};

/** Audit action keys (membership.*) as sentences */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  "membership.plan_created": "Plan created",
  "membership.plan_changed": "Plan changed",
  "membership.plan_deleted": "Plan deleted",
  "membership.price_changed": "Prices changed",
  "membership.plan_features_changed": "Plan features changed",
  "membership.limit_changed": "Plan limits changed",
  "membership.feature_changed": "Feature changed",
  "membership.switch_changed": "Limit switch changed",
  "membership.settings_changed": "Settings changed",
  "membership.granted": "Plan granted",
  "membership.extended": "Plan extended",
  "membership.cancelled": "Plan cancelled",
  "membership.refunded": "Refund recorded",
  "membership.joining_fee_waived": "Joining fee waived",
  "membership.checkout_resolved": "Payment queue item resolved",
  "membership.payment_request_closed": "Contact-to-pay request closed",
};

export const auditActionLabel = (action: string) =>
  AUDIT_ACTION_LABEL[action] ?? action.replace(/^membership\./, "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
