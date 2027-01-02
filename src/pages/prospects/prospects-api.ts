import { baseApi } from "@/store/baseApi";
import { Methods } from "@/utils/enums";
import type { BusinessType } from "./options";

export type ProspectStatus = "new" | "contacted" | "replied" | "demo_scheduled" | "signed_up" | "not_interested" | "already_user";

/** Where a lead came from — matches the backend's fixed list (prospects/rules.ts SOURCES). */
export const SOURCES = {
  instagram: "Instagram",
  explee: "Explee",
  agent_bounty: "Agent bounty",
  referral: "Referral",
  demo_request: "Demo request",
  gmaps: "Google Maps",
  manual: "Added by hand",
  other: "Other",
} as const;
export type ProspectSource = keyof typeof SOURCES;
/**
 * Sources a person may pick by hand (add, import, edit). Google Maps
 * prospects come only from Lead review approvals, so a hand-added one can't
 * claim it; the label still shows and the list filter still offers it.
 */
export const MANUAL_SOURCES = Object.fromEntries(Object.entries(SOURCES).filter(([k]) => k !== "gmaps")) as Partial<Record<ProspectSource, string>>;
export const sourceLabel = (s: string) => SOURCES[s as ProspectSource] ?? s;

export type Prospect = {
  id: string;
  businessName: string;
  instagram: string | null;
  phone: string | null;
  email: string | null;
  product: string | null;
  location: string | null;
  kind: "seller" | "buyer";
  source: string;
  notes: string | null;
  contactName: string | null;
  status: ProspectStatus;
  assignedTo: string | null;
  assigneeName: string | null;
  assigneeRole: string | null;
  assigneeReferralCode: string | null;
  contactedAt: string | null;
  contactedVia: string | null;
  signedUpAt: string | null;
  createdAt: string;
  /** Came in as an Explee hot lead (cold email); suppressedAt = Explee told to stop emailing them */
  explee: { hotAt: string | null; suppressedAt: string | null } | null;
  /** ISO code. This and the four below are missing from an older backend (no stats.features) */
  country?: string | null;
  /** "phone" = worked out from their number, not chosen by a person */
  countrySource?: "person" | "import" | "location" | "phone" | "search" | null;
  city?: string | null;
  businessType?: BusinessType | null;
  /** A genuine email reply nobody with edit access has opened yet */
  newReply?: boolean;
};

export type ReplyKind = "genuine" | "out_of_office" | "bounce";
export type SenderCheck = "pass" | "fail" | "unknown";
export type TextStatus = "ok" | "empty" | "unavailable";
/** Where the files are: we keep only their names */
export type AttachmentsAt = "support" | "mailbox" | "not_included" | null;

/** An email we received from them. Everything in it was written by a stranger: show as plain text only */
export type EmailReply = {
  id: string;
  from: string | null;
  subject: string | null;
  kind: ReplyKind;
  matchedBy: "private" | "address" | "staff" | null;
  senderCheck: SenderCheck;
  mayWantStop: boolean;
  textStatus: TextStatus;
  hasMore: boolean;
  attachments: string[];
  attachmentsAt: AttachmentsAt;
  attachedBy: string | null;
  /** Older than 24 months: only the date is kept */
  purged: boolean;
};

export type UnmatchedReason = "no_prospect" | "several_prospects" | "prospect_gone" | "unknown_address" | "sender_unreadable" | "sent_back";
export type UnmatchedReply = {
  id: string;
  from: string | null;
  subject: string | null;
  kind: ReplyKind;
  senderCheck: SenderCheck;
  mayWantStop: boolean;
  textStatus: TextStatus;
  hasMore: boolean;
  attachments: string[];
  attachmentsAt: AttachmentsAt;
  receivedAt: string;
  reason: UnmatchedReason | null;
  text: string | null;
  candidates: { id: string; businessName: string; assigneeName: string | null }[];
  handledBy: string | null;
  handledAt: string | null;
};

/** `reply` is null unless the event is a received email; missing from an older backend */
export type ProspectEvent = { id: string; kind: "sent" | "reply" | "note"; channel: string | null; body: string | null; at: string; author: string | null; reply?: EmailReply | null };
export type ProspectDetail = Prospect & { events: ProspectEvent[]; unseenReplyIds?: string[] };
export type Channel = "instagram" | "whatsapp" | "email";

export type ThreadMessage = { id: string | null; from: "us" | "them"; fromEmail: string | null; subject: string | null; body: string | null; at: string | null; attachments: string[] };
export type Thread = { canReply: boolean; blockedReason: string | null; messages: ThreadMessage[] };
/** What a send returns: whether Explee was told to stop, and a warning if that failed */
export type SendResult = { data: { suppressed: boolean; warning: string | null; prospect: ProspectDetail } };

export type Assignee = { id: string; name: string; role: string; referralCode: string | null };
export type ProspectStats = {
  byStatus: Partial<Record<ProspectStatus, number>>;
  byAssignee: { id: string | null; name: string; total: number; contacted: number; signed_up: number }[];
  /** Missing = an older backend: show and send nothing that is new */
  features?: { countryAndType: boolean; city: boolean; replies: boolean; repliesEnabled: boolean };
  /** Prospects with a new reply; an agent's own only */
  newReplies?: number;
  /** Staff only */
  unmatchedReplies?: number;
};
export type ProspectFilters = {
  page: number;
  limit: number;
  status?: string;
  source?: string;
  search?: string;
  assignee?: string;
  country?: string;
  city?: string;
  businessType?: string;
  newReplies?: true;
  sort?: string;
};
export type ImportRow = { businessName?: string; instagram?: string; phone?: string; email?: string; product?: string; location?: string; country?: string; city?: string; businessType?: string; kind?: string; source?: string };
export type ImportResult = { added: number; duplicates: number; alreadyUsers: number; skipped: { row: number; reason: string }[]; unrecognised?: { row: number; field: "country" | "businessType"; value: string }[] };

export const prospectsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getProspects: builder.query<{ data: Prospect[]; pagination: { total: number; currentPage: number; totalPages: number } }, ProspectFilters>({
      query: (params) => ({ url: "/prospects", params }),
      providesTags: ["PROSPECTS"],
    }),
    getProspectStats: builder.query<ProspectStats, void>({
      query: () => ({ url: "/prospects/stats" }),
      transformResponse: (r: { data: ProspectStats }) => r.data,
      providesTags: ["PROSPECTS"],
    }),
    getAssignees: builder.query<Assignee[], void>({
      query: () => ({ url: "/prospects/assignees" }),
      transformResponse: (r: { data: Assignee[] }) => r.data,
    }),
    importProspects: builder.mutation<{ data: ImportResult }, { rows: ImportRow[]; assignedTo?: string | null }>({
      query: (body) => ({ url: "/prospects/import", method: Methods.Post, body }),
      invalidatesTags: ["PROSPECTS", "ACTIVITY"],
    }),
    updateProspect: builder.mutation<{ data?: { suppressed: boolean; warning: string | null } }, { id: string; status?: string; notes?: string | null; assignedTo?: string | null }>({
      query: ({ id, ...body }) => ({ url: `/prospects/${id}`, method: "PATCH", body }),
      invalidatesTags: ["PROSPECTS"],
    }),
    markContacted: builder.mutation<unknown, { id: string; via: string; message?: string }>({
      query: ({ id, via, message }) => ({ url: `/prospects/${id}/contacted`, method: Methods.Post, body: { via, message } }),
      invalidatesTags: ["PROSPECTS"],
    }),
    getProspect: builder.query<ProspectDetail, string>({
      query: (id) => ({ url: `/prospects/${id}` }),
      transformResponse: (r: { data: ProspectDetail }) => r.data,
      providesTags: ["PROSPECTS"],
    }),
    editProspect: builder.mutation<{ data: ProspectDetail }, { id: string } & Partial<Record<"businessName" | "instagram" | "phone" | "email" | "product" | "location" | "contactName" | "kind" | "source" | "country" | "city" | "businessType", string | null>>>({
      query: ({ id, ...body }) => ({ url: `/prospects/${id}`, method: Methods.Put, body }),
      invalidatesTags: ["PROSPECTS"],
    }),
    addProspectEvent: builder.mutation<{ data: ProspectDetail }, { id: string; kind: "reply" | "note"; body: string; channel?: string | null; contactName?: string | null }>({
      query: ({ id, ...body }) => ({ url: `/prospects/${id}/events`, method: Methods.Post, body }),
      invalidatesTags: ["PROSPECTS"],
    }),
    getProspectThread: builder.query<Thread, string>({
      query: (id) => ({ url: `/prospects/${id}/thread` }),
      transformResponse: (r: { data: Thread }) => r.data,
      providesTags: ["PROSPECTS"],
    }),
    replyInExplee: builder.mutation<SendResult, { id: string; body: string; close?: boolean }>({
      query: ({ id, ...body }) => ({ url: `/prospects/${id}/reply`, method: Methods.Post, body }),
      invalidatesTags: ["PROSPECTS", "ACTIVITY"],
    }),
    emailProspect: builder.mutation<SendResult, { id: string; subject: string; body: string }>({
      query: ({ id, ...body }) => ({ url: `/prospects/${id}/email`, method: Methods.Post, body }),
      invalidatesTags: ["PROSPECTS", "ACTIVITY"],
    }),
    syncExplee: builder.mutation<{ data: { added: number; linked: number; known: number; skipped: number } }, void>({
      query: () => ({ url: "/prospects/explee/sync", method: Methods.Post }),
      invalidatesTags: ["PROSPECTS"],
    }),
    getProspectCities: builder.query<{ city: string; count: number }[], string | undefined>({
      query: (country) => ({ url: "/prospects/cities", params: { country } }),
      transformResponse: (r: { data: { city: string; count: number }[] }) => r.data,
      providesTags: ["PROSPECTS"],
    }),
    /** All of a reply's text. With a prospect: one in its history. Without: one in Unmatched replies (staff) */
    getReplyText: builder.query<{ fullText: string | null; truncated: boolean }, { replyId: string; prospectId?: string }>({
      query: ({ replyId, prospectId }) => ({ url: prospectId ? `/prospects/${prospectId}/replies/${replyId}` : `/prospects/replies/${replyId}` }),
      transformResponse: (r: { data: { fullText: string | null; truncated: boolean } }) => r.data,
    }),
    markRepliesSeen: builder.mutation<{ data: { cleared: number } }, { id: string; replyIds: string[] }>({
      query: ({ id, replyIds }) => ({ url: `/prospects/${id}/replies/seen`, method: Methods.Post, body: { replyIds } }),
      invalidatesTags: ["PROSPECTS"],
    }),
    getUnmatchedReplies: builder.query<{ data: UnmatchedReply[]; pagination: { total: number; currentPage: number; totalPages: number } }, { status: "unmatched" | "dismissed"; page: number; limit: number }>({
      query: (params) => ({ url: "/prospects/replies", params }),
      providesTags: ["PROSPECTS"],
    }),
    // These three refresh after a refusal too, so a reply someone else handled (409) leaves the screen
    attachReply: builder.mutation<{ data: { prospectId: string } }, { replyId: string; prospectId: string }>({
      query: ({ replyId, prospectId }) => ({ url: `/prospects/replies/${replyId}/attach`, method: Methods.Post, body: { prospectId } }),
      invalidatesTags: ["PROSPECTS", "ACTIVITY"],
    }),
    dismissReply: builder.mutation<unknown, string>({
      query: (replyId) => ({ url: `/prospects/replies/${replyId}/dismiss`, method: Methods.Post }),
      invalidatesTags: ["PROSPECTS", "ACTIVITY"],
    }),
    sendBackReply: builder.mutation<unknown, { replyId: string; prospectId: string }>({
      query: ({ replyId, prospectId }) => ({ url: `/prospects/replies/${replyId}/send-back`, method: Methods.Post, body: { prospectId } }),
      invalidatesTags: ["PROSPECTS", "ACTIVITY"],
    }),
    assignProspects: builder.mutation<unknown, { ids: string[]; assignedTo: string | null }>({
      query: (body) => ({ url: "/prospects/assign", method: Methods.Post, body }),
      invalidatesTags: ["PROSPECTS"],
    }),
  }),
});

export const {
  useGetProspectsQuery,
  useGetProspectStatsQuery,
  useGetAssigneesQuery,
  useImportProspectsMutation,
  useUpdateProspectMutation,
  useMarkContactedMutation,
  useAssignProspectsMutation,
  useGetProspectQuery,
  useEditProspectMutation,
  useAddProspectEventMutation,
  useGetProspectThreadQuery,
  useReplyInExpleeMutation,
  useEmailProspectMutation,
  useSyncExpleeMutation,
  useGetProspectCitiesQuery,
  useGetReplyTextQuery,
  useMarkRepliesSeenMutation,
  useGetUnmatchedRepliesQuery,
  useAttachReplyMutation,
  useDismissReplyMutation,
  useSendBackReplyMutation,
} = prospectsApi;
