import { baseApi } from "@/store/baseApi";
import { Methods } from "@/utils/enums";
import type { Currency } from "@/pages/pricing/format";
import type { GrantReason } from "@/pages/pricing/labels";
import { type BillingPeriod, MEMBERSHIP_AUDIT_TAG, MEMBERSHIP_TAG } from "@/pages/pricing/pricing-api";

/**
 * Members' plans for finance staff (/membership/admin, all routes `fin`).
 * Shapes follow docs/stories/pricing-engine-api-contract.md. Member detail
 * returns raw rows, so money columns arrive as decimal strings.
 */

export type MemberPlanSummary = { audience: "seller" | "buyer"; status: "active" | "scheduled"; planKey: string; planName: string; period: BillingPeriod; endsAt: string };

export type MemberSearchRow = {
  id: string;
  name: string;
  email: string | null;
  company: string | null;
  country: string | null;
  planBadges: string[];
  plans: MemberPlanSummary[];
};

export type MembershipAccount = {
  userId: string;
  joiningFeePaidAt: string | null;
  joiningFeePaymentId: string | null;
  joiningFeeRefundedAt: string | null;
  joiningFeeWaivedAt: string | null;
  joiningFeeWaivedBy: string | null;
  joiningFeeWaiveReason: string | null;
  createdAt: string;
};

export type SubscriptionRow = {
  id: string;
  userId: string;
  planId: string;
  audience: "seller" | "buyer";
  status: "scheduled" | "active" | "ended";
  source: "paystack" | "yellowcard" | "manual";
  grantReason: GrantReason | null;
  billingPeriod: BillingPeriod;
  startsAt: string;
  endsAt: string;
  endedAt: string | null;
  endReason: "expired" | "refunded" | "cancelled" | "upgraded" | null;
  checkoutId: string | null;
  paymentId: string | null;
  planAmountPaid: string;
  currency: Currency | null;
  termNumber: number;
  replacesSubscriptionId: string | null;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  planKey: string;
  planName: string;
};

export type PaymentRow = {
  id: string;
  userId: string;
  kind: "payment" | "refund";
  provider: "paystack" | "yellowcard" | "manual";
  providerReference: string | null;
  checkoutId: string | null;
  subscriptionId: string | null;
  refundOfPaymentId: string | null;
  /** Length of the plan it paid for; null when it bought no plan. Only on member detail */
  billingPeriod?: BillingPeriod | null;
  currency: Currency;
  planAmount: string;
  creditAmount: string;
  discountAmount: string;
  joiningFeeAmount: string;
  vatAmount: string;
  total: string;
  statusNote: string | null;
  flagResolvedAt: string | null;
  recordedBy: string | null;
  createdAt: string;
};

export type ReceiptSummary = { number: string; type: "receipt" | "credit_note"; issuedAt: string; total: string; currency: Currency; paymentId: string };

export type CheckoutRow = {
  id: string;
  reference: string;
  userId: string;
  planId: string;
  audience: "seller" | "buyer";
  kind: "new" | "renewal" | "upgrade";
  billingPeriod: BillingPeriod;
  countryCode: string;
  currency: Currency;
  planAmount: string;
  creditAmount: string;
  discountAmount: string;
  joiningFeeAmount: string;
  vatRate: string;
  vatAmount: string;
  total: string;
  provider: "paystack" | "yellowcard";
  payCurrency: string;
  payAmount: string;
  status: string;
  providerAmount: string | null;
  providerCurrency: string | null;
  statusNote: string | null;
  expiresAt: string;
  confirmedAt: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  createdAt: string;
};

export type MemberDetail = {
  member: { id: string; name: string; email: string | null; company: string | null; country: string | null; kycApproved: boolean; planBadges: string[] };
  account: MembershipAccount | null;
  subscriptions: SubscriptionRow[];
  payments: PaymentRow[];
  receipts: ReceiptSummary[];
  usageThisMonth: Record<string, { counted: number; exempt: number }>;
  checkouts: CheckoutRow[];
};

export type Line = { code: string; label: string; amount: number };
export type Vat = { rate: number; percent: number; amount: number } | null;

export type GrantQuote = { planId: string; planKey: string; planName: string; period: BillingPeriod; currency: Currency; lines: Line[]; vat: Vat; total: number };

export type GrantInput = {
  planId: string;
  period: BillingPeriod;
  grantReason: GrantReason;
  reference?: string;
  amountReceived?: number;
  currency?: Currency;
  note?: string;
  reason: string;
};

export type RefundInput = {
  mode: "full" | "partial";
  planAmount?: number;
  includeJoiningFee: boolean;
  endPlan: boolean;
  providerReference: string;
  reason: string;
};

export type RefundResult = { refundId: string; creditNoteNumber: string; endedSubscriptionId: string | null; total: number; currency: Currency };

export type ReceiptView = {
  number: string;
  type: "receipt" | "credit_note";
  issuedAt: string;
  currency: Currency;
  lines: Line[];
  subtotal: number;
  vat: Vat;
  total: number;
  billTo: { name: string; company: string | null; country: string | null; email: string | null };
  issuer: { legalName: string; address: string | null; tin: string | null };
  method: string | null;
  providerReference: string | null;
  reason: string | null;
  planName: string | null;
  originalReceiptNumber: string | null;
  emailedAt: string | null;
};

const BASE = "/membership/admin";
const memberTag = (id: string) => ({ type: MEMBERSHIP_TAG, id: `member-${id}` });
const MEMBERS = { type: MEMBERSHIP_TAG, id: "MEMBERS" } as const;
const CATALOG = { type: MEMBERSHIP_TAG, id: "CATALOG" } as const;
/** A write to a member: their detail, the search list, holder counts and the audit log are stale */
const afterMemberWrite = (userId: string) => [memberTag(userId), MEMBERS, CATALOG, MEMBERSHIP_AUDIT_TAG, "ACTIVITY" as const];

export const membershipsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    searchMembers: builder.query<MemberSearchRow[], string>({
      query: (q) => ({ url: `${BASE}/members`, params: q ? { q } : undefined }),
      transformResponse: (r: { data: MemberSearchRow[] }) => r.data,
      providesTags: [MEMBERS],
    }),
    getMemberDetail: builder.query<MemberDetail, string>({
      query: (userId) => ({ url: `${BASE}/members/${encodeURIComponent(userId)}` }),
      transformResponse: (r: { data: MemberDetail }) => r.data,
      providesTags: (_r, _e, id) => [memberTag(id)],
    }),
    getGrantQuote: builder.query<GrantQuote, { userId: string; planId: string; period: BillingPeriod; currency?: Currency }>({
      query: ({ userId, planId, period, currency }) => ({ url: `${BASE}/members/${encodeURIComponent(userId)}/quote`, params: { planId, period, ...(currency ? { currency } : {}) } }),
      transformResponse: (r: { data: GrantQuote }) => r.data,
      keepUnusedDataFor: 0,
    }),
    grantPlan: builder.mutation<{ subscription: SubscriptionRow; receiptNumber: string | null }, { userId: string } & GrantInput>({
      query: ({ userId, ...body }) => ({ url: `${BASE}/members/${encodeURIComponent(userId)}/grant`, method: Methods.Post, body }),
      transformResponse: (r: { data: { subscription: SubscriptionRow; receiptNumber: string | null } }) => r.data,
      invalidatesTags: (_r, e, { userId }) => (e ? [] : afterMemberWrite(userId)),
    }),
    waiveJoiningFee: builder.mutation<MembershipAccount, { userId: string; reason: string }>({
      query: ({ userId, reason }) => ({ url: `${BASE}/members/${encodeURIComponent(userId)}/waive-joining-fee`, method: Methods.Post, body: { reason } }),
      transformResponse: (r: { data: MembershipAccount }) => r.data,
      invalidatesTags: (_r, e, { userId }) => (e ? [] : afterMemberWrite(userId)),
    }),
    extendSubscription: builder.mutation<SubscriptionRow, { id: string; userId: string; days?: number; endsAt?: string; reason: string }>({
      query: ({ id, days, endsAt, reason }) => ({ url: `${BASE}/subscriptions/${encodeURIComponent(id)}/extend`, method: Methods.Post, body: { ...(days ? { days } : { endsAt }), reason } }),
      transformResponse: (r: { data: SubscriptionRow }) => r.data,
      invalidatesTags: (_r, e, { userId }) => (e ? [] : afterMemberWrite(userId)),
    }),
    cancelSubscription: builder.mutation<SubscriptionRow, { id: string; userId: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `${BASE}/subscriptions/${encodeURIComponent(id)}/cancel`, method: Methods.Post, body: { reason } }),
      transformResponse: (r: { data: SubscriptionRow }) => r.data,
      invalidatesTags: (_r, e, { userId }) => (e ? [] : afterMemberWrite(userId)),
    }),
    recordRefund: builder.mutation<RefundResult, { paymentId: string; userId: string } & RefundInput>({
      query: (a) => ({
        url: `${BASE}/payments/${encodeURIComponent(a.paymentId)}/refund`,
        method: Methods.Post,
        body: { mode: a.mode, ...(a.mode === "partial" ? { planAmount: a.planAmount ?? 0 } : {}), includeJoiningFee: a.includeJoiningFee, endPlan: a.endPlan, providerReference: a.providerReference, reason: a.reason },
      }),
      transformResponse: (r: { data: RefundResult }) => r.data,
      invalidatesTags: (_r, e, { userId }) => (e ? [] : afterMemberWrite(userId)),
    }),
    getAdminReceipt: builder.query<ReceiptView, string>({
      query: (number) => ({ url: `${BASE}/receipts/${encodeURIComponent(number)}` }),
      transformResponse: (r: { data: ReceiptView }) => r.data,
    }),
  }),
});

export const {
  useSearchMembersQuery,
  useGetMemberDetailQuery,
  useGetGrantQuoteQuery,
  useGrantPlanMutation,
  useWaiveJoiningFeeMutation,
  useExtendSubscriptionMutation,
  useCancelSubscriptionMutation,
  useRecordRefundMutation,
  useGetAdminReceiptQuery,
} = membershipsApi;
