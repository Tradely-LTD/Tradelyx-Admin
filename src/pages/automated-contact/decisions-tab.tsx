import { useState } from "react";
import Pagination from "rc-pagination";
import { CheckCircle2, Filter, ScrollText, X, XCircle } from "lucide-react";

import { Btn, Card, EmptyState, Pill, Skeleton } from "@/common/ui/kit";
import { messageOf, useGetDecisionsQuery, type Campaign, type ChannelKey, type Decision, type DecisionFilters, type PersonMatch } from "./compliance-api";
import { CHANNELS, REASON_OPTIONS, WAT, channelLabel, detailLabel, formatWat, reasonLabel, watToday } from "./labels";
import PersonPicker from "./person-picker";
import { useWatchRefusal } from "./refusal";

/**
 * The decision log (AC39, AC41, AC43): every answer the gate gave the
 * automation, newest first. Read-only: there is no edit, delete or export,
 * and the database refuses changes anyway. Times are Nigerian time and
 * reasons are in words; numbers show only their last four digits.
 */
const PAGE_SIZE = 25;

/** Filter by one person: an account or an unfinished signup, picked or taken from a row */
type Subject = { kind: "user" | "pending"; id: string; label: string };

const select =
  "h-8 cursor-pointer rounded-full border-0 bg-white px-3 text-[12.5px] font-semibold text-ink-soft ring-1 ring-inset ring-rule focus:outline-none focus:ring-2 focus:ring-brand-900";

export default function DecisionsTab({ campaigns }: { campaigns: Campaign[] }) {
  const [subject, setSubject] = useState<Subject | null>(null);
  const [picking, setPicking] = useState(false);
  const [campaign, setCampaign] = useState("");
  const [channel, setChannel] = useState<ChannelKey | "">("");
  const [allowed, setAllowed] = useState<"" | "true" | "false">("");
  const [reason, setReason] = useState("");
  const [kind, setKind] = useState<NonNullable<DecisionFilters["kind"]>>("check");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const today = watToday();

  const filters: DecisionFilters = {
    ...(subject?.kind === "user" ? { userId: subject.id } : subject?.kind === "pending" ? { pendingRegistrationId: subject.id } : {}),
    campaign: campaign || undefined,
    channel: channel || undefined,
    allowed: allowed || undefined,
    reason: reason || undefined,
    kind,
    from: from || undefined,
    to: to || undefined,
    page,
    limit: PAGE_SIZE,
  };
  const { data, isLoading, isFetching, isError, error, refetch } = useGetDecisionsQuery(filters);
  useWatchRefusal(error);

  /** Any filter change goes back to the first page */
  const set =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      fn(v);
      setPage(1);
    };
  const filtered = !!(subject || campaign || channel || allowed || reason || from || to || kind !== "check");
  const clearAll = () => {
    setSubject(null);
    setCampaign("");
    setChannel("");
    setAllowed("");
    setReason("");
    setKind("check");
    setFrom("");
    setTo("");
    setPage(1);
  };
  const campaignName = (key: string | null) => (key ? campaigns.find((c) => c.key === key)?.name ?? key : "—");

  return (
    <Card className={`overflow-hidden transition-opacity ${isFetching && !isLoading ? "opacity-60" : ""}`}>
      <div className="space-y-3 border-b border-rule px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <Filter size={15} className="text-ink-faint" aria-hidden />
          {subject ? (
            <span className="inline-flex h-8 items-center gap-1 rounded-full bg-brand-950 pl-3 pr-1 text-[12.5px] font-semibold text-white">
              {subject.label}
              <button type="button" aria-label="Show everyone" onClick={() => set(setSubject)(null)} className="grid h-6 w-6 cursor-pointer place-items-center rounded-full hover:bg-white/15">
                <X size={13} />
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setPicking((p) => !p)} aria-expanded={picking} className={`${select} px-3`}>
              Any person
            </button>
          )}
          <select aria-label="Campaign" value={campaign} onChange={(e) => set(setCampaign)(e.target.value)} className={select}>
            <option value="">Any campaign</option>
            {campaigns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
          <select aria-label="Channel" value={channel} onChange={(e) => set(setChannel)(e.target.value as ChannelKey | "")} className={select}>
            <option value="">Any channel</option>
            {CHANNELS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          <select aria-label="Answer" value={allowed} onChange={(e) => set(setAllowed)(e.target.value as "" | "true" | "false")} className={select}>
            <option value="">Allowed or denied</option>
            <option value="true">Allowed</option>
            <option value="false">Denied</option>
          </select>
          <select aria-label="Reason" value={reason} onChange={(e) => set(setReason)(e.target.value)} className={`${select} max-w-[260px]`}>
            <option value="">Any reason</option>
            {REASON_OPTIONS.map((r) => <option key={r} value={r}>{reasonLabel(r)}</option>)}
          </select>
          <select aria-label="Step" value={kind} onChange={(e) => set(setKind)(e.target.value as NonNullable<DecisionFilters["kind"]>)} className={select}>
            <option value="check">Asking permission</option>
            <option value="redeem">Just before contacting</option>
            <option value="all">Both steps</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-soft">
          <label htmlFor="oc-log-from">From</label>
          <input id="oc-log-from" type="date" value={from} max={to || today} onChange={(e) => set(setFrom)(e.target.value)} className={`${select} font-medium`} />
          <label htmlFor="oc-log-to">to</label>
          <input id="oc-log-to" type="date" value={to} min={from || undefined} max={today} onChange={(e) => set(setTo)(e.target.value)} className={`${select} font-medium`} />
          <span className="text-ink-faint">{WAT} days, both included</span>
          {filtered && (
            <Btn size="sm" variant="ghost" onClick={clearAll}>
              Clear filters
            </Btn>
          )}
        </div>
        {picking && !subject && (
          <div className="max-w-md">
            <PersonPicker
              id="oc-log-person"
              value={null}
              onChange={(p: PersonMatch | null) => {
                if (!p) return;
                const pending = p.type === "pending_registration";
                set(setSubject)({
                  kind: pending ? "pending" : "user",
                  id: p.id,
                  label: `${p.name || p.email || (pending ? "This signup" : "This account")}${pending ? " (unfinished signup)" : ""}`,
                });
                setPicking(false);
              }}
            />
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2 p-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : isError ? (
        <EmptyState icon={<ScrollText size={20} />} title="Couldn't load the log">
          {messageOf(error, "Something went wrong.")}
          <button onClick={() => refetch()} className="mt-2 block w-full cursor-pointer font-semibold text-brand-900 hover:underline">Try again</button>
        </EmptyState>
      ) : !data?.data.length ? (
        <EmptyState icon={<ScrollText size={20} />} title={filtered ? "Nothing matches" : "No decisions yet"}>
          {filtered ? "Try other filters." : "Every time an agent asks whether it may contact someone, the answer appears here."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-rule bg-paper text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                <th className="px-5 py-3">When ({WAT})</th>
                <th className="px-3 py-3">Person</th>
                <th className="px-3 py-3">Campaign</th>
                <th className="px-3 py-3">Channel</th>
                <th className="px-3 py-3">Answer</th>
                <th className="px-3 py-3">Why</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {data.data.map((d) => (
                <Row key={d.id} d={d} campaignName={campaignName} onPerson={(s) => set(setSubject)(s)} filteringPerson={!!subject} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule px-5 py-3 text-[12px] text-ink-faint">
        <span>Read-only. Entries can't be edited or deleted.</span>
        {(data?.pagination.totalPages ?? 0) > 1 && <Pagination current={page} total={data!.pagination.total} pageSize={PAGE_SIZE} onChange={setPage} />}
      </div>
    </Card>
  );
}

const subjectLabel = (d: Decision) =>
  d.subject.type === "user"
    ? d.subject.name || "TradelyX account"
    : d.subject.type === "pending_registration"
      ? "Unfinished signup"
      : d.subject.type === "phone"
        ? "Number only"
        : "Not identified";

function Row({ d, campaignName, onPerson, filteringPerson }: { d: Decision; campaignName: (k: string | null) => string; onPerson: (s: Subject) => void; filteringPerson: boolean }) {
  const label = subjectLabel(d);
  const target: Subject | null = d.subject.userId
    ? { kind: "user", id: d.subject.userId, label }
    : d.subject.pendingRegistrationId
      ? { kind: "pending", id: d.subject.pendingRegistrationId, label: `${label}${d.subject.phoneMasked ? ` ${d.subject.phoneMasked}` : ""}` }
      : null;
  const others = d.reasons.filter((r) => r !== d.reason);
  const detail = detailLabel(d.detail);

  return (
    <tr className="align-top">
      <td className="whitespace-nowrap px-5 py-3 text-ink-soft">
        <span className="tnum">{formatWat(d.at)}</span>
        <span className="mt-0.5 flex flex-wrap gap-1">
          <Pill tone="gray">{d.kind === "redeem" ? "Just before contacting" : "Asking permission"}</Pill>
          {d.environment === "test" && <Pill tone="orange">Test</Pill>}
        </span>
      </td>
      <td className="px-3 py-3">
        {target && !filteringPerson ? (
          <button type="button" onClick={() => onPerson(target)} className="cursor-pointer text-left font-semibold text-ink hover:text-brand-900 hover:underline" title="Show only this person">
            {label}
          </button>
        ) : (
          <span className="font-semibold text-ink">{label}</span>
        )}
        <span className="tnum block text-[12.5px] text-ink-soft">{d.subject.phoneMasked ?? ""}</span>
      </td>
      <td className="px-3 py-3 text-ink-soft">
        {campaignName(d.campaign)}
        {d.contextRef && <span className="block max-w-[200px] truncate font-mono text-[11.5px] text-ink-faint" title={d.contextRef}>{d.contextRef}</span>}
      </td>
      <td className="px-3 py-3 text-ink-soft">{channelLabel(d.channel)}</td>
      <td className="px-3 py-3">
        {d.allowed ? (
          <Pill tone="green"><CheckCircle2 size={12} /> {d.kind === "redeem" ? "Went ahead" : "Allowed"}</Pill>
        ) : (
          <Pill tone="red"><XCircle size={12} /> {d.kind === "redeem" ? "Stopped" : "Denied"}</Pill>
        )}
      </td>
      <td className="max-w-[340px] px-3 py-3 text-ink-soft">
        {d.allowed ? (
          <span className="text-ink-faint">—</span>
        ) : (
          <>
            <span className="font-medium text-ink">{reasonLabel(d.reason)}</span>
            {detail && <span className="block text-[12.5px]">{detail}</span>}
            {others.length > 0 && <span className="block text-[12px] text-ink-faint">Also: {others.map(reasonLabel).join("; ")}</span>}
            {d.nextAllowedAt && <span className="block text-[12px] text-ink-faint">Allowed again from {formatWat(d.nextAllowedAt)}</span>}
          </>
        )}
        {d.requestId && <span className="block max-w-[260px] truncate font-mono text-[11px] text-ink-faint" title={`Automation run ${d.requestId}`}>Run {d.requestId}</span>}
      </td>
    </tr>
  );
}
