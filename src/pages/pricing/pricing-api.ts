import { baseApi } from "@/store/baseApi";
import { Methods } from "@/utils/enums";
import type { Currency } from "./format";
import type { LimitKey } from "./labels";

/**
 * Pricing catalogue for staff (TradelyBackend modules/membership, mounted at
 * /membership/admin). Shapes follow docs/stories/pricing-engine-api-contract.md:
 * the catalogue is raw rows, so decimals arrive as strings ("60000.00").
 *
 * Guards: finance for plans, prices, features and money settings; finance or
 * growth for the catalogue read, limits, plan limit numbers and grace.
 * Every write carries `reason` (1–500 characters) and is audited.
 */

export type Audience = "seller" | "buyer";

export type PlanRow = {
  id: string;
  key: string;
  audience: Audience;
  name: string;
  description: string | null;
  isFree: boolean;
  rank: number;
  pricePrefix: string | null;
  visible: boolean;
  /** The 3-month price is not shown or sold online; staff can still grant that length */
  quarterOnRequest: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
};

/** Plan lengths on sale. `quarter` is always written "3 months" */
export type BillingPeriod = "year" | "quarter";
/** Monthly prices are stored but not sold until auto-renew (Phase 3) */
export type PricePeriod = BillingPeriod | "month";

export type PriceRow = { id: string; planId: string; currency: Currency; period: PricePeriod; amount: string; updatedAt: string; updatedBy: string | null };

export type FeatureRow = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  status: "live" | "coming_soon";
  /** Set: included because the plan's limit beats the free plan's. Never ticked by hand. */
  limitKey: LimitKey | null;
  sortOrder: number;
  updatedAt: string;
  updatedBy: string | null;
};

export type PlanFeatureRow = { planId: string; featureId: string };

export type LimitRow = {
  key: LimitKey;
  audience: "seller" | "buyer" | "any";
  period: "month" | "day" | "active";
  enabled: boolean;
  allCategories: boolean;
  allCountries: boolean;
  firstEnabledAt: string | null;
  updatedAt: string;
  updatedBy: string | null;
};

export type PlanLimitRow = { planId: string; limitKey: LimitKey; value: number | null };

export type ScopeRow = { id?: string; limitKey: LimitKey; scope: "category" | "country"; value: string; label: string | null; createdBy?: string | null; createdAt?: string };

export type MembershipSettings = {
  checkoutEnabled: boolean;
  vatEnabled: boolean;
  vatRate: string;
  joiningFeeNgn: string;
  joiningFeeUsd: string;
  graceEndsAt: string | null;
  postExpiryGraceDays: number;
  checkoutValidHours: number;
  legalName: string | null;
  legalAddress: string | null;
  tin: string | null;
  updatedAt: string;
  updatedBy: string | null;
};

export type Holders = { active: number; scheduled: number };

export type Catalog = {
  plans: PlanRow[];
  prices: PriceRow[];
  features: FeatureRow[];
  planFeatures: PlanFeatureRow[];
  limits: LimitRow[];
  planLimits: PlanLimitRow[];
  scopes: ScopeRow[];
  settings: MembershipSettings;
  holders: Record<string, Holders>;
};

export type CategoryOption = { value: string; label: string; count: number };

export type AuditRow = {
  id: string;
  actorId: string;
  actorRole: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  summary: string;
  details: ({ reason?: string; before?: unknown; after?: unknown; planId?: string; memberId?: string } & Record<string, unknown>) | null;
  createdAt: string;
  actorName: string | null;
};

export type AuditPage = { data: AuditRow[]; pagination: { total: number; currentPage: number; totalPages: number } };

export type PlanInput = {
  key: string;
  audience: Audience;
  name: string;
  description?: string | null;
  isFree?: boolean;
  rank: number;
  pricePrefix?: string | null;
  visible?: boolean;
  sortOrder?: number;
};

export type PlanPatch = Partial<Pick<PlanRow, "name" | "description" | "rank" | "pricePrefix" | "visible" | "quarterOnRequest" | "sortOrder">>;

export type FeatureInput = { key: string; name: string; description?: string | null; status: "live" | "coming_soon"; sortOrder?: number };
export type FeaturePatch = Partial<Pick<FeatureRow, "name" | "description" | "status" | "sortOrder">>;

export type LimitSwitchInput = {
  enabled: boolean;
  allCategories: boolean;
  allCountries: boolean;
  categories: { value: string; label?: string }[];
  countries: string[];
};

export type SettingsPatch = Partial<{
  checkoutEnabled: boolean;
  vatEnabled: boolean;
  vatRate: number;
  joiningFeeNgn: number;
  joiningFeeUsd: number;
  tin: string | null;
  legalName: string | null;
  legalAddress: string | null;
  checkoutValidHours: number;
  graceEndsAt: string | null;
  postExpiryGraceDays: number;
}>;

type WithReason<T> = T & { reason: string };

const BASE = "/membership/admin";
const T = "MEMBERSHIP" as const;
const CATALOG = { type: T, id: "CATALOG" } as const;
const AUDIT = { type: T, id: "AUDIT" } as const;
/** A catalogue change: the catalogue and the audit log are both stale */
const afterCatalogWrite = (_r: unknown, e: unknown) => (e ? [] : [CATALOG, AUDIT, "ACTIVITY" as const]);

export const pricingApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getMembershipCatalog: builder.query<Catalog, void>({
      query: () => ({ url: `${BASE}/catalog` }),
      transformResponse: (r: { data: Catalog }) => r.data,
      providesTags: [CATALOG],
    }),
    getMembershipCategories: builder.query<CategoryOption[], void>({
      query: () => ({ url: `${BASE}/categories` }),
      transformResponse: (r: { data: CategoryOption[] }) => r.data,
    }),
    /** Asked fresh before a feature save: the number goes back as expectAffected (CONFIRM_AFFECTED) */
    getPlanHolders: builder.query<Holders, string>({
      query: (id) => ({ url: `${BASE}/plans/${encodeURIComponent(id)}/holders` }),
      transformResponse: (r: { data: Holders }) => r.data,
      keepUnusedDataFor: 0,
    }),

    createPlan: builder.mutation<PlanRow, WithReason<PlanInput>>({
      query: (body) => ({ url: `${BASE}/plans`, method: Methods.Post, body }),
      transformResponse: (r: { data: PlanRow }) => r.data,
      invalidatesTags: afterCatalogWrite,
    }),
    updatePlan: builder.mutation<PlanRow, { id: string; patch: PlanPatch; reason: string }>({
      query: ({ id, patch, reason }) => ({ url: `${BASE}/plans/${encodeURIComponent(id)}`, method: Methods.Put, body: { ...patch, reason } }),
      transformResponse: (r: { data: PlanRow }) => r.data,
      invalidatesTags: afterCatalogWrite,
    }),
    deletePlan: builder.mutation<{ deleted: true }, { id: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `${BASE}/plans/${encodeURIComponent(id)}`, method: Methods.Delete, body: { reason } }),
      transformResponse: (r: { data: { deleted: true } }) => r.data,
      invalidatesTags: afterCatalogWrite,
    }),
    /** A null amount takes a 3-month price off sale; the other lengths always need a number */
    setPlanPrices: builder.mutation<{ currency: Currency; period: PricePeriod; amount: number | null }[], { id: string; prices: { currency: Currency; period: PricePeriod; amount: number | null }[]; reason: string }>({
      query: ({ id, prices, reason }) => ({ url: `${BASE}/plans/${encodeURIComponent(id)}/prices`, method: Methods.Put, body: { prices, reason } }),
      transformResponse: (r: { data: { currency: Currency; period: PricePeriod; amount: number | null }[] }) => r.data,
      invalidatesTags: afterCatalogWrite,
    }),
    setPlanFeatures: builder.mutation<{ affected: number; features: string[] }, { id: string; featureIds: string[]; expectAffected: number; reason: string }>({
      query: ({ id, ...body }) => ({ url: `${BASE}/plans/${encodeURIComponent(id)}/features`, method: Methods.Put, body }),
      transformResponse: (r: { data: { affected: number; features: string[] } }) => r.data,
      invalidatesTags: afterCatalogWrite,
    }),
    setPlanLimits: builder.mutation<Record<string, number | null>, { id: string; limits: Partial<Record<LimitKey, number | null>>; reason: string }>({
      query: ({ id, limits, reason }) => ({ url: `${BASE}/plans/${encodeURIComponent(id)}/limits`, method: Methods.Put, body: { limits, reason } }),
      transformResponse: (r: { data: Record<string, number | null> }) => r.data,
      invalidatesTags: afterCatalogWrite,
    }),

    createFeature: builder.mutation<FeatureRow, WithReason<FeatureInput>>({
      query: (body) => ({ url: `${BASE}/features`, method: Methods.Post, body }),
      transformResponse: (r: { data: FeatureRow }) => r.data,
      invalidatesTags: afterCatalogWrite,
    }),
    updateFeature: builder.mutation<FeatureRow, { id: string; patch: FeaturePatch; reason: string }>({
      query: ({ id, patch, reason }) => ({ url: `${BASE}/features/${encodeURIComponent(id)}`, method: Methods.Put, body: { ...patch, reason } }),
      transformResponse: (r: { data: FeatureRow }) => r.data,
      invalidatesTags: afterCatalogWrite,
    }),

    updateLimitSwitch: builder.mutation<LimitRow & { scopes: ScopeRow[] }, { key: LimitKey } & WithReason<LimitSwitchInput>>({
      query: ({ key, ...body }) => ({ url: `${BASE}/limits/${encodeURIComponent(key)}`, method: Methods.Put, body }),
      transformResponse: (r: { data: LimitRow & { scopes: ScopeRow[] } }) => r.data,
      invalidatesTags: afterCatalogWrite,
    }),

    updateMembershipSettings: builder.mutation<MembershipSettings, WithReason<SettingsPatch>>({
      query: (body) => ({ url: `${BASE}/settings`, method: Methods.Put, body }),
      transformResponse: (r: { data: MembershipSettings }) => r.data,
      invalidatesTags: afterCatalogWrite,
    }),

    getMembershipAudit: builder.query<AuditPage, { planId?: string; memberId?: string; actorId?: string; page: number; limit: number }>({
      query: (params) => ({ url: `${BASE}/audit`, params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")) }),
      transformResponse: (r: AuditPage) => ({ data: r.data, pagination: r.pagination }),
      providesTags: [AUDIT],
    }),
  }),
});

export const {
  useGetMembershipCatalogQuery,
  useGetMembershipCategoriesQuery,
  useLazyGetPlanHoldersQuery,
  useCreatePlanMutation,
  useUpdatePlanMutation,
  useDeletePlanMutation,
  useSetPlanPricesMutation,
  useSetPlanFeaturesMutation,
  useSetPlanLimitsMutation,
  useCreateFeatureMutation,
  useUpdateFeatureMutation,
  useUpdateLimitSwitchMutation,
  useUpdateMembershipSettingsMutation,
  useGetMembershipAuditQuery,
} = pricingApi;

export const MEMBERSHIP_TAG = T;
export const MEMBERSHIP_AUDIT_TAG = AUDIT;
