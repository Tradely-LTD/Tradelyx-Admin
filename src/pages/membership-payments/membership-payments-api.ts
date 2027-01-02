import { baseApi } from "@/store/baseApi";
import { Methods } from "@/utils/enums";
import { type BillingPeriod, MEMBERSHIP_AUDIT_TAG, MEMBERSHIP_TAG } from "@/pages/pricing/pricing-api";
import type { CheckoutRow, PaymentRow } from "@/pages/memberships/memberships-api";

/**
 * Membership payments that need a person (/membership/admin, `fin`):
 * checkouts the system would not activate (amount or currency mismatch,
 * blocked, raced another plan), joining fees paid twice, and "contact us to
 * pay" requests from members with no online rail.
 */

export type QueueMember = { name: string | null; email: string | null };
export type QueueCheckout = CheckoutRow & { planKey: string; planName: string; member: QueueMember };
export type QueueDuplicateFee = PaymentRow & { member: QueueMember };
export type PaymentQueue = { checkouts: QueueCheckout[]; duplicateJoiningFees: QueueDuplicateFee[] };

export type PaymentRequestRow = {
  id: string;
  userId: string;
  planId: string;
  countryCode: string | null;
  currency: string | null;
  billingPeriod: BillingPeriod;
  message: string | null;
  status: "open" | "done";
  handledBy: string | null;
  handledAt: string | null;
  createdAt: string;
  planKey: string;
  planName: string;
  member: QueueMember & { phone: string | null };
};

/** The activate result is the same as POST /membership/confirm */
export type ResolveResult = { status?: string; reference?: string; planKey?: string; startsAt?: string; endsAt?: string; receiptNumber?: string | null; resolved?: true };

const BASE = "/membership/admin";
const QUEUE = { type: MEMBERSHIP_TAG, id: "QUEUE" } as const;
const REQUESTS = { type: MEMBERSHIP_TAG, id: "REQUESTS" } as const;
const MEMBERS = { type: MEMBERSHIP_TAG, id: "MEMBERS" } as const;
const CATALOG = { type: MEMBERSHIP_TAG, id: "CATALOG" } as const;

export const membershipPaymentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPaymentQueue: builder.query<PaymentQueue, void>({
      query: () => ({ url: `${BASE}/payments/queue` }),
      transformResponse: (r: { data: PaymentQueue }) => r.data,
      providesTags: [QUEUE],
    }),
    resolveQueueItem: builder.mutation<ResolveResult, { id: string; userId: string; action: "activate" | "dismiss"; item: "checkout" | "duplicate_fee"; reason: string }>({
      query: ({ id, action, item, reason }) => ({ url: `${BASE}/checkouts/${encodeURIComponent(id)}/resolve`, method: Methods.Post, body: { action, item, reason } }),
      transformResponse: (r: { data: ResolveResult }) => r.data,
      // ALREADY_RESOLVED means someone else got there first: refresh the queue either way
      invalidatesTags: (_r, e, { userId }) => [QUEUE, ...(e ? [] : [{ type: MEMBERSHIP_TAG, id: `member-${userId}` }, MEMBERS, CATALOG, MEMBERSHIP_AUDIT_TAG, "ACTIVITY" as const])],
    }),
    getPaymentRequests: builder.query<PaymentRequestRow[], "open" | "done" | "all">({
      query: (status) => ({ url: `${BASE}/payment-requests`, params: { status } }),
      transformResponse: (r: { data: PaymentRequestRow[] }) => r.data,
      providesTags: [REQUESTS],
    }),
    closePaymentRequest: builder.mutation<{ closed: true }, { id: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `${BASE}/payment-requests/${encodeURIComponent(id)}/close`, method: Methods.Post, body: { reason } }),
      transformResponse: (r: { data: { closed: true } }) => r.data,
      invalidatesTags: (_r, e) => [REQUESTS, ...(e ? [] : [MEMBERSHIP_AUDIT_TAG, "ACTIVITY" as const])],
    }),
  }),
});

export const { useGetPaymentQueueQuery, useResolveQueueItemMutation, useGetPaymentRequestsQuery, useClosePaymentRequestMutation } = membershipPaymentsApi;
