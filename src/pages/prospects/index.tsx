import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useDebounce } from "react-use";
import Pagination from "rc-pagination";
import { Check, Flame, Instagram, Mail, MessageCircle, Plus, Search, Target, UserCheck } from "lucide-react";
import { toast } from "react-toastify";

import { Btn, Card, EmptyState, PageHeader, Pill, Skeleton, Tabs, formatDate, formatNumber } from "@/common/ui/kit";
import TableDropdown from "@/common/dropdown";
import AddProspects from "./add-prospects";
import { BUSINESS_TYPES, COUNTRIES, NOT_SET, countryName, errorText } from "./options";
import ProspectDrawer from "./prospect-drawer";
import {
  Channel,
  Prospect,
  ProspectStatus,
  SOURCES,
  sourceLabel,
  useAssignProspectsMutation,
  useGetAssigneesQuery,
  useGetProspectStatsQuery,
  useGetProspectsQuery,
  useGetProspectCitiesQuery,
  useSyncExpleeMutation,
  useUpdateProspectMutation,
} from "./prospects-api";
import UnmatchedReplies from "./unmatched-replies";
import { useProspectAccess } from "./use-prospect-access";

/**
 * Prospects: businesses to bring onto TradelyX, worked one at a time.
 *
 * Bulk or automated DMs break Instagram's and WhatsApp's rules and get
 * accounts blocked, so each contact is a person sending one prepared
 * message: Instagram copies it and opens their DM; WhatsApp opens the chat
 * with it filled in. Opening either marks the prospect contacted. A
 * prospect turns "Signed up" by itself when their phone or email registers.
 *
 * Country comes first, then city: staff work one market at a time. Email
 * replies mark a prospect "New reply"; those that fit no prospect wait under
 * Unmatched replies (staff only, ?view=unmatched).
 */

const STATUS: Record<ProspectStatus, { label: string; tone: "gray" | "blue" | "orange" | "green" | "red" }> = {
  new: { label: "New", tone: "gray" },
  contacted: { label: "Contacted", tone: "blue" },
  replied: { label: "Replied", tone: "orange" },
  demo_scheduled: { label: "Demo scheduled", tone: "blue" },
  signed_up: { label: "Signed up", tone: "green" },
  not_interested: { label: "Not interested", tone: "red" },
  already_user: { label: "Already on TradelyX", tone: "gray" },
};

const FILTERS: [ProspectStatus | "", string][] = [
  ["", "All"],
  ["new", "New"],
  ["contacted", "Contacted"],
  ["replied", "Replied"],
  ["demo_scheduled", "Demo scheduled"],
  ["signed_up", "Signed up"],
  ["not_interested", "Not interested"],
];

const SELECT = "h-10 cursor-pointer rounded-lg border-0 bg-white pl-3 pr-8 text-[13px] ring-1 ring-inset ring-rule disabled:cursor-not-allowed disabled:text-ink-faint";

export default function ProspectsPage() {
  const { isStaff, canEdit, features, loading: accessLoading } = useProspectAccess();
  const [params, setParams] = useSearchParams();
  const wantsUnmatched = isStaff && params.get("view") === "unmatched";
  // An older backend has no Unmatched replies: the address falls back to the list
  const view = !wantsUnmatched ? "list" : features?.replies ? "unmatched" : accessLoading ? "loading" : "list";

  const [status, setStatus] = useState<ProspectStatus | "">("");
  const [assignee, setAssignee] = useState("");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [newReplies, setNewReplies] = useState(false);
  const [sort, setSort] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<{ id: string; channel?: Channel } | null>(null);
  useDebounce(() => { setDebounced(search.trim()); setPage(1); }, 350, [search]);

  const { data, isLoading, isFetching, isError, error, refetch } = useGetProspectsQuery(
    {
      page,
      limit: 25,
      status: status || undefined,
      source: source || undefined,
      search: debounced || undefined,
      assignee: assignee || undefined,
      ...(features && {
        country: country || undefined,
        city: city || undefined,
        businessType: businessType || undefined,
        newReplies: newReplies || undefined,
        sort: sort || undefined,
      }),
    },
    { skip: view !== "list" }
  );
  const cities = useGetProspectCitiesQuery(country || undefined, { skip: !features?.city || view !== "list" });
  const { data: stats } = useGetProspectStatsQuery();
  const { data: assignees } = useGetAssigneesQuery(undefined, { skip: !isStaff });
  const [update] = useUpdateProspectMutation();
  const [assign, { isLoading: assigning }] = useAssignProspectsMutation();

  const rows = useMemo(() => data?.data ?? [], [data]);
  const total = data?.pagination.total ?? 0;
  const count = (s: ProspectStatus) => stats?.byStatus[s] ?? 0;
  const allTotal = Object.values(stats?.byStatus ?? {}).reduce((a, b) => a + (b ?? 0), 0);

  // A filter change starts again from page 1, and drops ticks on rows that may no longer show
  const filter = (set: () => void) => {
    set();
    setPage(1);
    setSelected(new Set());
  };
  const cityNames = cities.currentData?.map((c) => c.city) ?? [];

  const assignSelected = async (to: string) => {
    await assign({ ids: [...selected], assignedTo: to || null }).unwrap().catch(() => toast.error("Could not assign", { position: "top-right" }));
    setSelected(new Set());
  };

  // Says so when it didn't save: the row would otherwise just keep its old status
  const changeStatus = async (id: string, next: ProspectStatus) => {
    try {
      const result = await update({ id, status: next }).unwrap();
      toast.success(`Marked as ${STATUS[next].label.toLowerCase()}`, { position: "top-right" });
      // Saved here, but Explee may still be emailing them: stays up until staff close it
      if (result?.data?.warning) toast.warn(result.data.warning, { position: "top-right", autoClose: false });
    } catch (err) {
      toast.error(errorText(err, "The status wasn't saved. Try again."), { position: "top-right" });
    }
  };

  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const list = () => (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "To contact", value: count("new"), icon: Target, attention: true },
          { label: "Contacted", value: count("contacted"), icon: MessageCircle },
          { label: "Replied", value: count("replied"), icon: Check },
          { label: "Signed up", value: count("signed_up"), icon: UserCheck, sub: allTotal ? `${Math.round((count("signed_up") / Math.max(1, allTotal - count("already_user"))) * 100)}% of prospects` : undefined },
        ].map((t) => (
          <Card key={t.label} className="flex items-center gap-3 px-4 py-3.5">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${t.attention && t.value ? "bg-attention-soft text-attention-deep" : "bg-brand-50 text-brand-900"}`}>
              <t.icon size={17} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12px] text-ink-soft">{t.label}</p>
              <p className="tnum text-lg font-bold leading-tight text-ink">{formatNumber(t.value)}</p>
              {t.sub && <p className="text-[11.5px] text-ink-faint">{t.sub}</p>}
            </div>
          </Card>
        ))}
      </div>

      {isStaff && !!stats?.byAssignee.length && (
        <Card className="mb-6 px-5 py-4">
          <p className="mb-2 text-[13px] font-bold text-ink">Who's working them</p>
          <div className="flex flex-wrap gap-2">
            {stats.byAssignee.map((a) => (
              <span key={a.id ?? "none"} className="rounded-lg bg-paper px-3 py-1.5 text-[12.5px] text-ink-soft">
                <strong className="text-ink">{a.name || "Unassigned"}</strong> · {a.total} total · {a.contacted} contacted · <span className="font-semibold text-brand-900">{a.signed_up} signed up</span>
              </span>
            ))}
          </div>
        </Card>
      )}

      {features?.countryAndType && (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center" role="group" aria-label="Filter by market">
          <select value={country} onChange={(e) => filter(() => { setCountry(e.target.value); setCity(""); })} aria-label="Country" className={`${SELECT} min-w-0 sm:max-w-[220px]`}>
            <option value="">All countries</option>
            <option value={NOT_SET}>Country not set</option>
            {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
          {features.city && (
            <select value={city} onChange={(e) => filter(() => setCity(e.target.value))} disabled={!cities.currentData} aria-label="City" className={`${SELECT} min-w-0 sm:max-w-[200px]`}>
              <option value="">{cities.currentData ? "All cities" : cities.isError && !cities.isFetching ? "Cities didn't load" : "Loading cities…"}</option>
              <option value={NOT_SET}>City not set</option>
              {/* Keeps showing the chosen city if its last prospect has just been changed */}
              {city && city !== NOT_SET && !cityNames.includes(city) && <option value={city}>{city}</option>}
              {cities.currentData?.map((c) => <option key={c.city} value={c.city}>{c.city} ({c.count})</option>)}
            </select>
          )}
          {cities.isError && !cities.isFetching && (
            <button type="button" onClick={() => cities.refetch()} className="cursor-pointer text-left text-[12.5px] font-semibold text-danger-deep underline underline-offset-2">Load cities again</button>
          )}
          <select value={businessType} onChange={(e) => filter(() => setBusinessType(e.target.value))} aria-label="Business type" className={`${SELECT} min-w-0`}>
            <option value="">All business types</option>
            <option value={NOT_SET}>Type not set</option>
            {Object.entries(BUSINESS_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select value={sort} onChange={(e) => filter(() => setSort(e.target.value))} aria-label="Sort by" className={`${SELECT} min-w-0`}>
            <option value="">By status, then newest</option>
            <option value="country">Sort by country, then city</option>
            <option value="business_type">Sort by business type</option>
          </select>
          {features.replies && (
            <button
              type="button"
              onClick={() => filter(() => setNewReplies((v) => !v))}
              aria-pressed={newReplies}
              className={`inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-[13px] font-semibold transition-colors ${newReplies ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"}`}
            >
              New replies
              {!!stats?.newReplies && <span className="tnum rounded-full bg-attention px-1.5 text-[11px] font-bold text-white">{stats.newReplies}</span>}
            </button>
          )}
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter">
          {FILTERS.map(([value, label]) => (
            <button
              key={label}
              onClick={() => { setStatus(value); setPage(1); setSelected(new Set()); }}
              aria-pressed={status === value}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${status === value ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-1 flex-wrap gap-2 lg:justify-end">
          <select value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }} aria-label="Source" className="h-10 cursor-pointer rounded-lg border-0 bg-white pl-3 pr-8 text-[13px] ring-1 ring-inset ring-rule">
            <option value="">All sources</option>
            {Object.entries(SOURCES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {isStaff && (
            <select value={assignee} onChange={(e) => { setAssignee(e.target.value); setPage(1); }} aria-label="Assigned to" className="h-10 cursor-pointer rounded-lg border-0 bg-white pl-3 pr-8 text-[13px] ring-1 ring-inset ring-rule">
              <option value="">Everyone's</option>
              <option value="none">Unassigned</option>
              {assignees?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          )}
          <div className="relative lg:w-72">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={features ? "Search name, email, product" : "Search name, handle, product"} aria-label="Search prospects" className="h-10 w-full rounded-lg border-0 bg-white pl-9 pr-3 text-[13.5px] ring-1 ring-inset ring-rule placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-900" />
          </div>
        </div>
      </div>

      {isStaff && selected.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-950 px-4 py-2.5 text-white">
          <span className="text-[13.5px] font-semibold">{selected.size} selected</span>
          <div className="flex items-center gap-2">
            <select defaultValue="" disabled={assigning} onChange={(e) => e.target.value !== "" && assignSelected(e.target.value === "none" ? "" : e.target.value)} aria-label="Assign selected to" className="h-8 cursor-pointer rounded-lg border-0 bg-white pl-2 pr-7 text-[12.5px] text-ink">
              <option value="" disabled>Assign to…</option>
              <option value="none">Nobody</option>
              {assignees?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <Btn size="sm" variant="ghost" className="text-white/80 hover:bg-white/10 hover:text-white" onClick={() => setSelected(new Set())}>Clear</Btn>
          </div>
        </div>
      )}

      <Card className="overflow-hidden">
        {/* relative: keeps the hidden "More" heading inside, or the whole page scrolls sideways on a phone */}
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-rule bg-paper text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                {isStaff && (
                  <th className="w-10 py-3 pl-5">
                    <input type="checkbox" aria-label="Select all on this page" checked={rows.length > 0 && rows.every((r) => selected.has(r.id))} onChange={() => setSelected(rows.every((r) => selected.has(r.id)) ? new Set() : new Set(rows.map((r) => r.id)))} className="h-4 w-4 cursor-pointer accent-brand-900" />
                  </th>
                )}
                <th className="px-4 py-3">Business</th>
                <th className="px-3 py-3">Assigned to</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Reach them</th>
                <th className="w-12 px-3 py-3"><span className="sr-only">More</span></th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-rule ${isFetching && !isLoading ? "opacity-60" : ""}`}>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={6} className="px-5 py-3"><Skeleton className="h-10" /></td></tr>)
              ) : isError && !isFetching ? (
                <tr><td colSpan={6}>
                  <EmptyState icon={<Target size={20} />} title="Couldn't load prospects">
                    <p className="mb-3">{errorText(error, "Check your connection and try again.")}</p>
                    <Btn size="sm" variant="secondary" onClick={() => refetch()}>Try again</Btn>
                  </EmptyState>
                </td></tr>
              ) : !rows.length ? (
                <tr><td colSpan={6}>
                  <EmptyState icon={<Target size={20} />} title={allTotal ? "None match" : "No prospects yet"}>
                    {allTotal ? "Try another filter." : isStaff ? "Add businesses you've found on Instagram, in directories or at events." : "Staff will assign businesses to you here."}
                  </EmptyState>
                </td></tr>
              ) : (
                rows.map((p) => (
                  <tr key={p.id} className={`cursor-pointer hover:bg-brand-50/40 ${selected.has(p.id) ? "bg-brand-50/60" : ""}`} onClick={() => setOpen({ id: p.id })}>
                    {isStaff && (
                      <td className="py-3 pl-5" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${p.businessName}`} checked={selected.has(p.id)} onChange={() => toggle(p.id)} className="h-4 w-4 cursor-pointer accent-brand-900" /></td>
                    )}
                    <td className="px-4 py-3">
                      <div className="flex max-w-[260px] items-center gap-2">
                        {/* A real button, so the panel opens from the keyboard too */}
                        <button type="button" onClick={(e) => { e.stopPropagation(); setOpen({ id: p.id }); }} className="min-w-0 cursor-pointer truncate rounded text-left font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-900">{p.businessName}</button>
                        {p.newReply && <Pill tone="orange" dot>New reply</Pill>}
                      </div>
                      {features?.countryAndType && <Market p={p} />}
                      <p className="max-w-[260px] truncate text-[12.5px] text-ink-soft">
                        {[p.contactName, p.instagram && p.businessName !== `@${p.instagram}` && `@${p.instagram}`, p.product, !repeatsMarket(p) && p.location].filter(Boolean).join(" · ")}
                      </p>
                      <p className="text-[11.5px] text-ink-faint">{p.explee && <span className="mr-1 inline-flex items-center gap-0.5 font-semibold text-attention-deep"><Flame size={11} />Explee hot lead ·</span>}{p.kind === "buyer" ? "Buyer" : "Seller"} · {sourceLabel(p.source)}{p.contactedAt ? ` · contacted ${formatDate(p.contactedAt)}${p.contactedVia ? ` on ${p.contactedVia}` : ""}` : ""}</p>
                    </td>
                    <td className="px-3 py-3 text-ink-soft">{p.assigneeName || <span className="text-ink-faint">—</span>}</td>
                    <td className="px-3 py-3"><Pill tone={STATUS[p.status].tone} dot>{STATUS[p.status].label}</Pill></td>
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      {p.status === "signed_up" || p.status === "already_user" ? (
                        <span className="text-[12.5px] text-ink-faint">{p.signedUpAt ? `Joined ${formatDate(p.signedUpAt)}` : "Has an account"}</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {p.instagram && <Btn size="sm" variant="secondary" icon={<Instagram size={14} />} onClick={() => setOpen({ id: p.id, channel: "instagram" })}>Instagram</Btn>}
                          {p.phone && <Btn size="sm" variant="secondary" icon={<MessageCircle size={14} />} onClick={() => setOpen({ id: p.id, channel: "whatsapp" })}>WhatsApp</Btn>}
                          {p.email && <Btn size="sm" variant="secondary" icon={<Mail size={14} />} onClick={() => setOpen({ id: p.id, channel: "email" })}>Email</Btn>}
                          {!p.instagram && !p.phone && !p.email && <span className="text-[12.5px] text-ink-faint">Add contact details</span>}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      {p.status !== "signed_up" && p.status !== "already_user" && (
                        <TableDropdown
                          items={[
                            { label: "They replied", icon: <Check size={16} />, action: () => changeStatus(p.id, "replied") },
                            { label: "Demo scheduled", icon: <Check size={16} />, action: () => changeStatus(p.id, "demo_scheduled") },
                            { label: "Not interested", icon: <Target size={16} />, action: () => changeStatus(p.id, "not_interested") },
                            { label: "Back to new", icon: <Target size={16} />, action: () => changeStatus(p.id, "new") },
                          ]}
                        />
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {total > 25 && (
          <div className="flex justify-end border-t border-rule px-5 py-3">
            <Pagination current={page} total={total} pageSize={25} onChange={setPage} showSizeChanger={false} />
          </div>
        )}
      </Card>
    </>
  );

  return (
    <>
      <PageHeader
        title="Prospects"
        description="Businesses to bring onto TradelyX. Each is contacted one at a time with a prepared message, never in bulk: mass messages get Instagram and WhatsApp accounts blocked."
        actions={
          isStaff && view === "list" && (
            <div className="flex flex-wrap gap-2">
              <CheckExplee />
              <Btn icon={<Plus size={16} />} onClick={() => setAdding(true)}>Add prospects</Btn>
            </div>
          )
        }
      />

      {isStaff && features?.replies && (
        <div className="mb-5 overflow-x-auto">
          <Tabs
            value={view}
            onChange={(v) => setParams(v === "unmatched" ? { view: v } : {})}
            items={[
              { value: "list", label: "Prospects" },
              { value: "unmatched", label: "Unmatched replies", count: stats?.unmatchedReplies },
            ]}
          />
        </div>
      )}

      {view === "loading" ? <Skeleton className="h-40 rounded-xl" /> : view === "unmatched" ? <UnmatchedReplies canEdit={canEdit} onOpen={(id) => setOpen({ id })} /> : list()}

      {adding && <AddProspects onClose={() => setAdding(false)} />}
      {open && <ProspectDrawer key={open.id} id={open.id} initialChannel={open.channel} onClose={() => setOpen(null)} />}
    </>
  );
}

/** "United Kingdom · Leeds · Importer": which market, before anything else about them */
function Market({ p }: { p: Prospect }) {
  return (
    <p className="max-w-[260px] text-[12.5px] text-ink">
      {p.country ? <span className="font-semibold">{countryName(p.country)}</span> : <span className="text-ink-faint">Country not set</span>}
      {p.country && p.countrySource === "phone" && <span className="text-[11.5px] text-ink-soft"> (from phone number)</span>}
      {p.city && ` · ${p.city}`}
      {p.businessType && ` · ${BUSINESS_TYPES[p.businessType] ?? p.businessType}`}
    </p>
  );
}

/** Their location says only what the country or city already does */
const repeatsMarket = (p: Prospect) => {
  const place = p.location?.trim().toLowerCase();
  return !!place && (place === p.city?.toLowerCase() || (!!p.country && place === countryName(p.country).toLowerCase()));
};

/** Hot leads arrive from Explee every 10 minutes on their own; this fetches them now. */
function CheckExplee() {
  const [sync, { isLoading }] = useSyncExpleeMutation();
  const run = async () => {
    try {
      const { data } = await sync().unwrap();
      const fresh = data.added + data.linked;
      toast.success(fresh ? `${fresh} new hot lead${fresh === 1 ? "" : "s"} from Explee.` : "No new hot leads from Explee.", { position: "top-right" });
    } catch (err) {
      toast.error(errorText(err, "Couldn't reach Explee"), { position: "top-right" });
    }
  };
  return (
    <Btn variant="secondary" icon={<Flame size={16} />} onClick={run} loading={isLoading}>
      Check Explee now
    </Btn>
  );
}
