import { useUserSlice } from "@/pages/auth/authSlice";
import { useGetMyAccessQuery, can } from "@/pages/staff/staff-api";
import { useGetProspectStatsQuery } from "./prospects-api";

/**
 * Who is looking at Prospects, and what this backend can do.
 *
 * `canEdit`: an agent (the API only lets them reach their own prospects) or
 * staff holding Growth. False for view-only staff and until their access has
 * loaded, so opening a prospect never clears its "New reply" marker by mistake.
 *
 * `features` is undefined on a backend from before replies and filters:
 * nothing new is shown or sent then.
 */
export function useProspectAccess() {
  const role = useUserSlice().loginResponse?.user.roles;
  const isStaff = role === "admin" || role === "country_admin";
  // The layout already keeps both fresh; reuse them rather than ask again for every panel
  const { data: access } = useGetMyAccessQuery(undefined, { skip: !isStaff, refetchOnMountOrArgChange: false });
  const { data: stats, isLoading } = useGetProspectStatsQuery(undefined, { refetchOnMountOrArgChange: false });
  return {
    isStaff,
    canEdit: role === "agent" || (isStaff && access !== undefined && can(access, "growth")),
    features: stats?.features,
    loading: isLoading,
  };
}
