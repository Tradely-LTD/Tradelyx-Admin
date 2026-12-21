import { useUserSlice } from "@/pages/auth/authSlice";
import { can, useGetMyAccessQuery } from "@/pages/staff/staff-api";

/**
 * What the signed-in staff member may do in the membership pages. Mirrors
 * the route guards (brief §7): finance for money, finance or growth for
 * limits, switches and grace, "view" staff read everything and change
 * nothing. Admin role only. The API enforces the same; this only hides
 * controls that would be refused.
 */
export function useMembershipAccess() {
  const { loginResponse } = useUserSlice();
  const role = loginResponse?.user?.roles ?? null;
  const isAdmin = role === "admin";
  const { data: access, isLoading } = useGetMyAccessQuery(undefined, { skip: !isAdmin });
  const finance = isAdmin && can(access, "finance");
  const growth = isAdmin && can(access, "growth");
  const viewOnly = isAdmin && Array.isArray(access) && access.includes("view");
  return {
    loading: isAdmin && isLoading,
    isAdmin,
    /** Plans, prices, features, VAT, joining fee, checkout switch, grants, refunds, queues, audit */
    finance,
    /** Limits, switches, plan limit numbers, grace dates */
    limits: finance || growth,
    /** May open the catalogue at all */
    seeCatalog: finance || growth || viewOnly,
    /** May open money pages (members, queues, audit) */
    seeMoney: finance || viewOnly,
  };
}

export type MembershipAccess = ReturnType<typeof useMembershipAccess>;
