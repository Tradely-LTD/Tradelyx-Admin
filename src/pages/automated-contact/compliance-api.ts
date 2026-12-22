import { baseApi } from "@/store/baseApi";
import { Methods } from "@/utils/enums";

/**
 * Automated contact: the outreach compliance gate's staff endpoints
 * (TradelyBackend modules/outreach-compliance, mounted at /compliance/admin).
 * Shapes follow docs/stories/outreach-compliance-api-contract.md §6 exactly.
 *
 * Every endpoint is refused with 403 OUTREACH_NOT_PERMITTED unless the
 * signed-in admin holds "outreach" by name; the page treats any 403 as the
 * no-access state (gate.tsx). No response carries a full phone number: the
 * most any shows is "•••• 4567".
 */

export type PersonRef = { id: string; name: string } | null;
export type Pagination = { total: number; currentPage: number; totalPages: number };

export type ChannelKey = "call" | "whatsapp" | "sms";
export type DncKind = "opt_out" | "block";
export type DncSource = "call" | "sms" | "whatsapp" | "staff";

export type Settings = { maxAttempts: number; cooldownHours: number; updatedAt: string | null; updatedBy: PersonRef };

export type ChannelConfig = {
  channel: ChannelKey;
  /** true = the channel is OFF (nothing goes out) */
  killSwitchOn: boolean;
  /** ISO weekdays, 1 = Monday … 7 = Sunday */
  days: number[];
  /** WAT "HH:MM"; end may be "24:00" (midnight) */
  start: string;
  end: string;
  updatedAt: string | null;
  updatedBy: PersonRef;
};

export type Campaign = {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  /** null = the global value */
  maxAttempts: number | null;
  effectiveMaxAttempts: number;
  updatedAt: string | null;
  updatedBy: PersonRef;
};

export type ComplianceConfig = {
  settings: Settings;
  channels: ChannelConfig[];
  campaigns: Campaign[];
  environment: "live" | "test";
  allowlistSize: number;
  tokenTtlSeconds: number;
  machineKeyConfigured: boolean;
  tokenSecretConfigured: boolean;
};

export type DncPerson = {
  type: "user" | "pending_registration" | "number";
  userId?: string;
  pendingRegistrationId?: string;
  name?: string | null;
};

export type DncEntry = {
  id: string;
  kind: DncKind;
  source: DncSource;
  person: DncPerson;
  phoneMasked: string | null;
  campaign: string | null;
  reason: string | null;
  /** WAT, +01:00 */
  createdAt: string;
  /** null = the automation */
  createdBy: PersonRef;
  removedAt: string | null;
  removedBy: PersonRef;
  removedNote: string | null;
};

export type DncFilters = { kind?: DncKind; source?: DncSource; active?: "true" | "false" | "all"; page: number; limit: number };

export type DncSearchResult = { blocked: boolean; phoneMasked: string | null; entries: { id: string; kind: DncKind; source: DncSource; createdAt: string }[] };

export type Decision = {
  id: string;
  at: string;
  kind: "check" | "redeem";
  environment: "live" | "test";
  subject: {
    type: "user" | "pending_registration" | "phone" | null;
    userId: string | null;
    pendingRegistrationId: string | null;
    name: string | null;
    phoneMasked: string | null;
  };
  campaign: string | null;
  contextRef: string | null;
  channel: string | null;
  allowed: boolean;
  reason: string | null;
  reasons: string[];
  detail: string | null;
  nextAllowedAt: string | null;
  requestId: string | null;
};

export type DecisionFilters = {
  userId?: string;
  pendingRegistrationId?: string;
  campaign?: string;
  channel?: ChannelKey;
  allowed?: "true" | "false";
  reason?: string;
  kind?: "check" | "redeem" | "all";
  /** YYYY-MM-DD, WAT days, inclusive */
  from?: string;
  to?: string;
  page: number;
  limit: number;
};

/**
 * A match from GET /compliance/admin/people: an account or an unfinished
 * signup (pending registration). `id` is the user id or the pending
 * registration id, depending on `type`. Accounts come first.
 */
export type PersonMatch = {
  type: "user" | "pending_registration";
  id: string;
  name: string | null;
  email: string | null;
  phoneMasked: string | null;
};

export type AddDncBody = ({ userId: string } | { phone: string }) & { kind: DncKind; reason: string; campaign?: string };

// ---------------------------------------------------------------- refusals

type Failure = { status?: number | string; data?: { code?: string; message?: string; error?: string } };

const failureOf = (err: unknown): Failure | undefined => {
  const nested = (err as { error?: Failure } | undefined)?.error;
  return nested && typeof nested === "object" && "status" in nested ? nested : (err as Failure | undefined);
};
export const codeOf = (err: unknown) => failureOf(err)?.data?.code;
export const statusOf = (err: unknown) => failureOf(err)?.status;
export const messageOf = (err: unknown, fallback: string) => {
  const f = failureOf(err);
  if (f?.status === "FETCH_ERROR") return "Can't reach the server. Check your connection and try again.";
  return f?.data?.message || f?.data?.error || fallback;
};
/** OUTREACH_NOT_PERMITTED, or requireRole's own 403 for a non-admin: either way, no access */
export const isRefusal = (err: unknown) => statusOf(err) === 403;

/** Drops undefined and empty filters, so they are left out of the URL */
const clean = <T extends Record<string, unknown>>(params: T) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")) as Partial<T>;

const TAG = "OUTREACH_COMPLIANCE" as const;
const CHANGED = [TAG, "ACTIVITY"] as const;

export const complianceApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getComplianceConfig: builder.query<ComplianceConfig, void>({
      query: () => ({ url: "/compliance/admin/config" }),
      transformResponse: (r: { data: ComplianceConfig }) => r.data,
      providesTags: [TAG],
    }),
    getDnc: builder.query<{ data: DncEntry[]; pagination: Pagination }, DncFilters>({
      query: (params) => ({ url: "/compliance/admin/dnc", params: clean(params) }),
      providesTags: [TAG],
    }),
    getDecisions: builder.query<{ data: Decision[]; pagination: Pagination }, DecisionFilters>({
      query: (params) => ({ url: "/compliance/admin/decisions", params: clean(params) }),
      providesTags: [TAG],
    }),
    /** Name or email, 2+ characters (never phone); up to 10 matches */
    searchCompliancePeople: builder.query<PersonMatch[], string>({
      query: (q) => ({ url: "/compliance/admin/people", params: { q } }),
      transformResponse: (r: { data: PersonMatch[] }) => r.data,
    }),

    updateComplianceSettings: builder.mutation<Settings, { maxAttempts: number; cooldownHours: number }>({
      query: (body) => ({ url: "/compliance/admin/settings", method: Methods.Put, body }),
      transformResponse: (r: { data: Settings }) => r.data,
      invalidatesTags: [...CHANGED],
    }),
    updateChannel: builder.mutation<ChannelConfig, { channel: ChannelKey; killSwitchOn?: boolean; days?: number[]; start?: string; end?: string }>({
      query: ({ channel, ...body }) => ({ url: `/compliance/admin/channels/${channel}`, method: Methods.Put, body }),
      transformResponse: (r: { data: ChannelConfig }) => r.data,
      invalidatesTags: [...CHANGED],
    }),
    updateCampaign: builder.mutation<Campaign, { key: string; enabled?: boolean; maxAttempts?: number | null }>({
      query: ({ key, ...body }) => ({ url: `/compliance/admin/campaigns/${encodeURIComponent(key)}`, method: Methods.Put, body }),
      transformResponse: (r: { data: Campaign }) => r.data,
      invalidatesTags: [...CHANGED],
    }),
    addDnc: builder.mutation<DncEntry & { changed: boolean }, AddDncBody>({
      query: (body) => ({ url: "/compliance/admin/dnc", method: Methods.Post, body }),
      transformResponse: (r: { data: DncEntry & { changed: boolean } }) => r.data,
      invalidatesTags: [...CHANGED],
    }),
    /**
     * A POST so the number never sits in a URL or an access log. A read: it
     * changes nothing, so it invalidates nothing. The caller copies the
     * result out and resets the mutation, so the typed number doesn't stay
     * in the store either.
     */
    searchDnc: builder.mutation<DncSearchResult, { phone: string }>({
      query: (body) => ({ url: "/compliance/admin/dnc/search", method: Methods.Post, body }),
      transformResponse: (r: { data: DncSearchResult }) => r.data,
    }),
    removeDnc: builder.mutation<DncEntry, { id: string; note: string; confirmPersonAsked: boolean }>({
      query: ({ id, ...body }) => ({ url: `/compliance/admin/dnc/${encodeURIComponent(id)}/remove`, method: Methods.Post, body }),
      transformResponse: (r: { data: DncEntry }) => r.data,
      invalidatesTags: [...CHANGED],
    }),
  }),
});

export const {
  useGetComplianceConfigQuery,
  useGetDncQuery,
  useGetDecisionsQuery,
  useSearchCompliancePeopleQuery,
  useUpdateComplianceSettingsMutation,
  useUpdateChannelMutation,
  useUpdateCampaignMutation,
  useAddDncMutation,
  useSearchDncMutation,
  useRemoveDncMutation,
} = complianceApi;
