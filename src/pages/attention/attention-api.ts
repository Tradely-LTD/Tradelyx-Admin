import { toast } from "react-toastify";

import { baseApi } from "@/store/baseApi";
import { Methods } from "@/utils/enums";

/**
 * What is going wrong that nobody is told about (TradelyBackend
 * modules/attention), every quote, and what people look at. Messages come as
 * who, about what and since when; the API never sends their text.
 */
export type Person = { id: string; name: string; company: string | null; role: string | null; phone: string | null; email: string | null; contactHidden?: boolean };

export interface WaitingChat {
  from: Person;
  to: Person;
  messages: number;
  firstAt: string;
  lastAt: string;
  neverAnswered: boolean;
  about: { kind: "product" | "request" | "offer" | "freight"; id: string; title: string | null } | null;
  remindedAt: string | null;
}

export interface PaymentProblem {
  kind: "order" | "payout" | "plan";
  id: string;
  title: string;
  amount: number | null;
  currency: string | null;
  provider: string | null;
  state: "failed" | "unfinished" | "payout_stuck";
  at: string;
  person: Person;
}

export interface SellerWithoutBank {
  person: Person;
  listings: number;
  liveQuotes: number;
  paidOrders: number;
  remindedAt: string | null;
}

export type QuoteState = "open" | "expiring" | "expired" | "paid" | "closed";

export interface QuoteRow {
  replyId: string;
  requestId: string;
  title: string | null;
  quantity: string | null;
  unit: string | null;
  currency: string | null;
  goodsPrice: number | null;
  buyerPays: number | null;
  state: QuoteState;
  version: number | null;
  validUntil: string | null;
  createdAt: string;
  seller: Person;
  buyer: Person;
}

type List<T> = { total: number; items: T[] };

/** null = this staff account has no access to that part */
export interface Attention {
  chats: List<WaitingChat> | null;
  payments: List<PaymentProblem> | null;
  banks: List<SellerWithoutBank> | null;
  quotes: List<QuoteRow> | null;
}

export interface Interest {
  stores: { seller: Person; views: number; visitors: number; signedIn: number; messages: number }[];
  products: { id: string; title: string; verified: boolean; views: number; visitors: number; asked: number; seller: Person }[];
}

export interface StoreVisitors {
  seller: Person;
  people: { person: Person; views: number; lastAt: string; products: string[]; messaged: boolean; marketingOptOut: boolean }[];
  anonymous: number;
  sources: { source: string; visitors: number }[];
}

type ApiFailure = { error?: { data?: { message?: string; error?: string } } };
const reminded = async (queryFulfilled: Promise<unknown>) => {
  try {
    await queryFulfilled;
    toast.success("Reminder sent", { position: "top-right" });
  } catch (err) {
    const body = (err as ApiFailure)?.error?.data;
    toast.error(body?.message || body?.error || "Could not send the reminder", { position: "top-right" });
  }
};

export const attentionApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAttention: builder.query<{ data: Attention }, void>({
      query: () => ({ url: "/attention" }),
      providesTags: ["ATTENTION"],
    }),
    // Refreshed after a refusal too: it usually means the list was out of date
    remindChat: builder.mutation<unknown, { fromId: string; toId: string }>({
      query: (body) => ({ url: "/attention/chats/remind", method: Methods.Post, body }),
      invalidatesTags: ["ATTENTION", "ACTIVITY"],
      onQueryStarted: (_, { queryFulfilled }) => reminded(queryFulfilled),
    }),
    remindBank: builder.mutation<unknown, string>({
      query: (userId) => ({ url: `/attention/banks/${userId}/remind`, method: Methods.Post }),
      invalidatesTags: ["ATTENTION", "ACTIVITY"],
      onQueryStarted: (_, { queryFulfilled }) => reminded(queryFulfilled),
    }),
    getAllQuotes: builder.query<
      { data: QuoteRow[]; counts: Record<QuoteState | "all", number>; pagination: { total: number; totalPages: number } },
      { state: QuoteState | "all"; page: number }
    >({
      query: (params) => ({ url: "/attention/quotes", params }),
      providesTags: ["ATTENTION"],
    }),
    getInterest: builder.query<{ data: Interest; days: number }, number>({
      query: (days) => ({ url: "/attention/interest", params: { days } }),
    }),
    /** Needs Contact details access: who visited a store while signed in */
    getStoreVisitors: builder.query<{ data: StoreVisitors }, { sellerId: string; days: number }>({
      query: ({ sellerId, days }) => ({ url: `/attention/interest/${sellerId}/visitors`, params: { days } }),
    }),
  }),
});

export const { useGetAttentionQuery, useRemindChatMutation, useRemindBankMutation, useGetAllQuotesQuery, useGetInterestQuery, useGetStoreVisitorsQuery } = attentionApi;
