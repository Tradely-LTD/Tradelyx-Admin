import type { Currency } from "./format";
import type { LimitKey } from "./labels";
import type { Audience, Catalog, FeatureRow, Holders, PlanRow, PricePeriod } from "./pricing-api";

/**
 * Views derived from the raw catalogue rows. Pure functions (no store), so
 * they can be checked on their own.
 */

/** Price of a plan for a length in a currency, or null when none is set */
export const priceOf = (c: Catalog, planId: string, currency: Currency, period: PricePeriod = "year") => {
  const row = c.prices.find((p) => p.planId === planId && p.currency === currency && p.period === period);
  return row ? Number(row.amount) : null;
};

/** True when four 3-month plans cost no more than a year, so nobody has a reason to pay yearly */
export const yearNotCheaper = (year: number | null, quarter: number | null) => year !== null && quarter !== null && Math.round(quarter * 400) <= Math.round(year * 100);

/** undefined = no row for this plan (treated as not set) */
export const limitOf = (c: Catalog, planId: string | undefined, key: LimitKey): number | null | undefined => {
  if (!planId) return undefined;
  const row = c.planLimits.find((l) => l.planId === planId && l.limitKey === key);
  return row ? row.value : undefined;
};

export const freePlanOf = (c: Catalog, audience: Audience) => c.plans.find((p) => p.audience === audience && p.isFree);

/**
 * Mirrors the backend rule (membership/rules.ts includesLimitFeature): a
 * limit-linked feature is included when the plan beats its audience's free
 * plan on that limit. Shown read-only.
 */
export const includesLimitFeature = (c: Catalog, feature: FeatureRow, plan: PlanRow) => {
  if (!feature.limitKey || plan.isFree) return false;
  const mine = limitOf(c, plan.id, feature.limitKey);
  if (mine === undefined) return false;
  const free = limitOf(c, freePlanOf(c, plan.audience)?.id, feature.limitKey);
  if (mine === null) return free !== null;
  return free !== null && free !== undefined && mine > free;
};

export const planIncludes = (c: Catalog, feature: FeatureRow, plan: PlanRow) =>
  feature.limitKey ? includesLimitFeature(c, feature, plan) : c.planFeatures.some((pf) => pf.planId === plan.id && pf.featureId === feature.id);

export const holdersOf = (c: Catalog, planId: string) => c.holders[planId] ?? { active: 0, scheduled: 0 };
export const holderCount = (h: Holders) => h.active + h.scheduled;

export const sortPlans = (plans: PlanRow[]) => [...plans].sort((a, b) => a.audience.localeCompare(b.audience) * -1 || a.sortOrder - b.sortOrder || a.rank - b.rank);
