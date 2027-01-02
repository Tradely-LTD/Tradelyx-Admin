import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useDispatch } from "react-redux";
import { LogOut, Menu, X } from "lucide-react";

import { logout, useUserSlice } from "@/pages/auth/authSlice";
import { useGetKycSubmissionsQuery } from "@/pages/kyc/kyc-api";
import { useGetAgentsQuery } from "@/pages/agents/agents-api";
import { findHub, findMenuItem, getMenuGroups, isStaffRole } from "./menuItems";
import { useGetAttentionQuery } from "@/pages/attention/attention-api";
import { useGetProspectStatsQuery } from "@/pages/prospects/prospects-api";
import { can, canManageOutreach, canReviewConversations, canSee, useGetMyAccessQuery } from "@/pages/staff/staff-api";
import { conversationsApi, useGetConversationReviewSummaryQuery } from "@/pages/conversations/conversations-api";
import { useGetLeadReviewMeQuery } from "@/pages/lead-review/lead-review-api";
import { initials } from "./kit";

const roleLabel: Record<string, string> = { admin: "Administrator", country_admin: "Country admin", agent: "Agent" };

/** How many are waiting; nothing when none are */
const Count = ({ value }: { value: number }) =>
  value > 0 ? (
    <span className="tnum rounded-full bg-attention px-1.5 py-px text-[10.5px] font-bold text-white" aria-label={`${value} waiting`}>
      {value > 99 ? "99+" : value}
    </span>
  ) : null;

const Layout = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const { loginResponse } = useUserSlice();
  const user = loginResponse?.user;
  const role = user?.roles ?? null;
  // Which sections this staff member can use; the API enforces the same
  const { data: access } = useGetMyAccessQuery(undefined, { skip: role !== "admin" && role !== "country_admin" });
  const [mobileOpen, setMobileOpen] = useState(false);

  // Live counts for the badges; only admins can read the KYC queue
  const { data: kyc } = useGetKycSubmissionsQuery({ status: "pending", page: 1, limit: 1 }, { skip: role !== "admin" || !can(access, "people"), pollingInterval: 120_000 });
  const { data: applied } = useGetAgentsQuery("applied", { skip: role !== "admin" || !can(access, "growth"), pollingInterval: 300_000 });
  const { data: attention } = useGetAttentionQuery(undefined, { skip: role !== "admin" && role !== "country_admin", pollingInterval: 300_000 });
  const needsAttention = Object.values(attention?.data ?? {}).reduce((sum, list) => sum + (list?.total ?? 0), 0);
  // Prospects with a new email reply: an agent's own, or everyone's for staff who can open Growth
  const seesProspects = role === "agent" || ((role === "admin" || role === "country_admin") && access !== undefined && canSee(access, "growth"));
  const { data: prospectStats } = useGetProspectStatsQuery(undefined, { skip: !seesProspects, pollingInterval: 120_000 });
  // Conversation review: only for admins holding it by name. The menu item
  // appears only once the summary loads, so with the feature switched off
  // (404) or the permission refused (403) there is no trace of it; polling
  // stops on an error.
  const reviewer = canReviewConversations(role, access);
  const lastSummary = conversationsApi.endpoints.getConversationReviewSummary.useQueryState(undefined, { skip: !reviewer });
  const refused = [403, 404].includes((lastSummary.error as { status?: number } | undefined)?.status ?? 0);
  const { data: reviewSummary, isSuccess: reviewOn } = useGetConversationReviewSummaryQuery(undefined, {
    skip: !reviewer,
    pollingInterval: refused ? 0 : 120_000,
  });
  // Lead review is granted by name, to staff and agents alike, so ask for
  // every admin-panel role (B3). Asked again when the window gets focus, so a
  // grant or removal shows without signing out (A8).
  const { data: leadReview, refetch: refetchLeadReview } = useGetLeadReviewMeQuery(undefined, { skip: !isStaffRole(role) });
  useEffect(() => {
    if (!isStaffRole(role)) return;
    const onFocus = () => refetchLeadReview();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [role, refetchLeadReview]);
  // Automated contact: admins holding "outreach" by name. The page itself
  // checks again and treats any 403 as no access.
  const groups = getMenuGroups(role, access, reviewer && reviewOn, leadReview?.access === true, canManageOutreach(role, access));
  const badges = { kycPending: kyc?.pagination?.total ?? 0, agentsApplied: applied?.data.length ?? 0, conversationsNew: reviewSummary?.newCount ?? 0, attention: needsAttention, prospectReplies: prospectStats?.newReplies ?? 0 };

  useEffect(() => setMobileOpen(false), [location.pathname]);

  const hub = findHub(groups, location.pathname);
  const current = findMenuItem(location.pathname);
  useEffect(() => {
    document.title = current ? `${current.label} · TradelyX Admin` : "TradelyX Admin";
  }, [current]);

  const sidebar = (
    <div className="hatch flex h-full flex-col bg-brand-950 text-white/80">
      <div className="flex h-16 shrink-0 items-center gap-2.5 px-5">
        <span className="text-[19px] font-extrabold tracking-[-0.03em] text-white">Tradely<span className="text-brand-300">X</span></span>
        <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-200">Admin</span>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-6 pt-2" aria-label="Main">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/35">{group.label}</p>
            <ul className="space-y-0.5">
              {group.hubs.map((entry) => {
                const count = entry.items.reduce((sum, i) => sum + (i.badge ? badges[i.badge] : 0), 0);
                const isActive = entry === hub;
                return (
                  <li key={entry.label}>
                    <Link
                      to={entry.items[0].path}
                      aria-current={isActive ? "page" : undefined}
                      className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors duration-150 ${
                        isActive ? "bg-white/[0.09] text-white" : "hover:bg-white/[0.05] hover:text-white"
                      }`}
                    >
                      {isActive && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r bg-brand-500" aria-hidden />}
                      <entry.icon size={17} strokeWidth={isActive ? 2.2 : 1.8} className={isActive ? "text-brand-300" : "text-white/50 group-hover:text-white/80"} />
                      <span className="flex-1">{entry.label}</span>
                      <Count value={count} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-900 text-[13px] font-bold text-white ring-2 ring-white/10">
            {initials(user?.firstName, user?.lastName)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-white">
              {user?.firstName} {user?.lastName}
            </p>
            <p className="truncate text-[11.5px] text-white/45">{roleLabel[role ?? ""] ?? role}</p>
          </div>
          <button
            onClick={() => dispatch(logout())}
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-paper">
      <aside className="hidden w-[248px] shrink-0 lg:block">{sidebar}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 animate-fade bg-ink/50" onClick={() => setMobileOpen(false)} />
          <div className="relative h-full w-[264px] animate-rise">{sidebar}</div>
          <button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="absolute left-[276px] top-4 grid h-10 w-10 place-items-center rounded-full bg-white text-ink">
            <X size={18} />
          </button>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-rule bg-white px-4 lg:hidden">
          <button onClick={() => setMobileOpen(true)} aria-label="Open menu" className="grid h-10 w-10 place-items-center rounded-lg text-ink hover:bg-paper-deep">
            <Menu size={20} />
          </button>
          <span className="font-semibold text-ink">{current?.label ?? "TradelyX Admin"}</span>
        </header>
        <main className="flex-1 overflow-y-auto" id="main">
          {hub && hub.items.length > 1 && (
            <nav aria-label={hub.label} className="mx-auto w-full max-w-[1320px] px-4 pt-5 sm:px-6 lg:px-10 lg:pt-7">
              <ul className="flex flex-wrap gap-1.5">
                {hub.items.map((item) => (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      title={item.description}
                      className={({ isActive }) =>
                        `inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-900 ${
                          isActive ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"
                        }`
                      }
                    >
                      {item.label}
                      <Count value={item.badge ? badges[item.badge] : 0} />
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <div key={location.pathname} className="mx-auto w-full max-w-[1320px] animate-rise px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
