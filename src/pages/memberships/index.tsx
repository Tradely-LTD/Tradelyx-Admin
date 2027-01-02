import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "react-use";
import { BadgeCheck, Search, Users } from "lucide-react";

import { Card, EmptyState, PageHeader, Pill, formatDate } from "@/common/ui/kit";
import { useMembershipAccess } from "@/pages/pricing/access";
import { AUDIENCE_LABEL, countryName, periodLabel } from "@/pages/pricing/labels";
import { LoadError, LoadingCard, NoAccess, inputCls } from "@/pages/pricing/ui";
import { useSearchMembersQuery } from "./memberships-api";
import { ReceiptLookup } from "./receipt-view";

/**
 * Admin → Memberships: find a member by name, email or company and open
 * their plans. Also opens any receipt or credit note by its number.
 */
export default function MembershipsPage() {
  const access = useMembershipAccess();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useDebounce(() => setDebounced(q.trim()), 350, [q]);
  const { data, isLoading, isFetching, error, refetch } = useSearchMembersQuery(debounced, { skip: !access.seeMoney });

  if (access.loading) return <LoadingCard />;
  if (!access.seeMoney) return <NoAccess what="Memberships" need="Finance" />;

  return (
    <>
      <PageHeader
        title="Memberships"
        description="Members' plans, payments and receipts. Grant a plan after a bank transfer, extend or cancel one, waive the joining fee, record a refund."
        actions={<ReceiptLookup />}
      />
      <div className="relative mb-4 max-w-xl">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
        <input className={`${inputCls} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, email or company" aria-label="Search members" autoFocus />
      </div>
      {isLoading ? (
        <LoadingCard rows={5} />
      ) : error ? (
        <LoadError error={error} onRetry={refetch} what="Members" />
      ) : !data?.length ? (
        <Card>
          <EmptyState icon={<Users size={20} />} title={debounced ? "Nobody found" : "No members yet"}>
            {debounced ? "Try part of their email or company name." : undefined}
          </EmptyState>
        </Card>
      ) : (
        <Card className={`overflow-hidden ${isFetching ? "opacity-70" : ""}`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-rule bg-paper text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                  <th className="px-5 py-3">Member</th>
                  <th className="px-3 py-3">Country</th>
                  <th className="px-3 py-3">Plans</th>
                  <th className="px-3 py-3">Badges</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {data.map((m) => (
                  <tr key={m.id} onClick={() => navigate(`/memberships/${m.id}`)} className="cursor-pointer align-top transition-colors hover:bg-brand-50/40">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-ink">{m.name || m.email || "Member"}</p>
                      <p className="text-[12.5px] text-ink-soft">{[m.company, m.email].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className="px-3 py-3 text-ink-soft">{countryName(m.country)}</td>
                    <td className="px-3 py-3">
                      {!m.plans.length ? (
                        <span className="text-ink-faint">Free</span>
                      ) : (
                        <div className="space-y-1">
                          {m.plans.map((p) => (
                            <div key={`${p.audience}-${p.status}`} className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
                              <Pill tone={p.status === "active" ? "green" : "blue"} dot>
                                {p.planName}
                              </Pill>
                              <span className="text-ink-faint">
                                {AUDIENCE_LABEL[p.audience]} · {periodLabel(p.period)} · {p.status === "active" ? "until" : "ends"} {formatDate(p.endsAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {m.planBadges.map((b) => (
                          <Pill key={b} tone="blue">
                            <BadgeCheck size={12} /> {b === "verified_seller" ? "Seller" : b === "verified_buyer" ? "Buyer" : b}
                          </Pill>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.length >= 25 && <p className="border-t border-rule px-5 py-2.5 text-[12.5px] text-ink-faint">Showing the first 25. Narrow the search to find someone else.</p>}
        </Card>
      )}
    </>
  );
}
