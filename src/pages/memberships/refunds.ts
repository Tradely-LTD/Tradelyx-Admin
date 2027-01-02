import type { MembershipAccount, PaymentRow, SubscriptionRow } from "./memberships-api";

/**
 * Money rules the member pages show before staff confirm. They mirror the
 * backend (membership/pricing.ts) and are pure, so they can be checked on
 * their own; the server stays the authority.
 */

export const RECEIPT_NUMBER = /^TX[RC]-\d{4}-\d{6}$/;

/** Joining fee is due when never paid (or refunded) and not waived; mirrors the backend rule */
export const joiningFeeDue = (a: MembershipAccount | null) => !a || ((!a.joiningFeePaidAt || !!a.joiningFeeRefundedAt) && !a.joiningFeeWaivedAt);

/** What is left to refund on a payment, by component, after earlier refunds */
export const refundableOf = (payment: PaymentRow, all: PaymentRow[]) => {
  const refunds = all.filter((p) => p.kind === "refund" && p.refundOfPaymentId === payment.id);
  const sum = (k: "planAmount" | "joiningFeeAmount" | "vatAmount" | "total") => refunds.reduce((a, r) => a + Number(r[k]), 0);
  const planNet = Number(payment.planAmount) - Number(payment.creditAmount) - Number(payment.discountAmount);
  return {
    plan: Math.max(round2(planNet - sum("planAmount")), 0),
    joiningFee: Math.max(round2(Number(payment.joiningFeeAmount) - sum("joiningFeeAmount")), 0),
    vat: Math.max(round2(Number(payment.vatAmount) - sum("vatAmount")), 0),
    total: Math.max(round2(Number(payment.total) - sum("total")), 0),
    refunds,
  };
};

/**
 * The part of a plan payment for days not used yet: what staff would usually
 * give back in a partial refund. Uses the plan's own dates, so a 3-month plan
 * is shared over its 3 months and a yearly one over its year. Null when the
 * plan is over or nothing is left to refund.
 */
export const unusedOf = (payment: PaymentRow, all: PaymentRow[], sub: Pick<SubscriptionRow, "status" | "startsAt" | "endsAt"> | null | undefined, now = new Date()) => {
  if (!sub || sub.status === "ended") return null;
  const DAY = 86_400_000;
  const start = new Date(sub.startsAt).getTime();
  const end = new Date(sub.endsAt).getTime();
  const days = Math.round((end - start) / DAY);
  const daysLeft = Math.min(Math.max(Math.floor((end - now.getTime()) / DAY), 0), days);
  if (days <= 0 || daysLeft === 0) return null;
  const planNet = Number(payment.planAmount) - Number(payment.creditAmount) - Number(payment.discountAmount);
  const amount = Math.min(round2((planNet * daysLeft) / days), refundableOf(payment, all).plan);
  return amount > 0 ? { amount, daysLeft, days } : null;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Preview of the credit note the server will compute (membership/pricing.ts
 * refundAmounts): VAT reversed in proportion to the refunded net. The server
 * is the authority; this is what staff see before confirming.
 */
export const refundPreview = (payment: PaymentRow, all: PaymentRow[], input: { mode: "full" | "partial"; planAmount: number | null; includeJoiningFee: boolean }) => {
  const left = refundableOf(payment, all);
  const toMinor = (n: number) => Math.round(n * 100);
  const planNet = toMinor(Number(payment.planAmount) - Number(payment.creditAmount) - Number(payment.discountAmount));
  const joining = toMinor(Number(payment.joiningFeeAmount));
  const vat = toMinor(Number(payment.vatAmount));
  const originalNet = planNet + joining;
  const planMinor = input.mode === "full" ? toMinor(left.plan) : toMinor(input.planAmount ?? 0);
  if (planMinor > toMinor(left.plan)) return { ok: false as const, code: "REFUND_TOO_LARGE" as const };
  const joiningMinor = input.includeJoiningFee ? toMinor(left.joiningFee) : 0;
  const net = planMinor + joiningMinor;
  if (net <= 0) return { ok: false as const, code: "NOTHING_TO_REFUND" as const };
  const everything = input.mode === "full" && input.includeJoiningFee && planMinor === toMinor(left.plan) && (joiningMinor === toMinor(left.joiningFee) || left.joiningFee === 0);
  const vatLeft = toMinor(left.vat);
  const vatMinor = originalNet > 0 ? Math.min(everything ? vatLeft : Math.round((vat * net) / originalNet), vatLeft) : 0;
  return { ok: true as const, plan: planMinor / 100, joiningFee: joiningMinor / 100, vat: vatMinor / 100, total: (net + vatMinor) / 100 };
};
