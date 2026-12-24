import { useEffect, useMemo, useState } from "react";
import { useDebounce } from "react-use";
import { ChevronDown, ChevronRight, ScrollText, X } from "lucide-react";
import Pagination from "rc-pagination";

import { Card, EmptyState, Pill, formatDate } from "@/common/ui/kit";
import { useSearchMembersQuery } from "@/pages/memberships/memberships-api";
import { auditActionLabel } from "./labels";
import { type AuditRow, type PlanRow, useGetMembershipAuditQuery } from "./pricing-api";
import { LoadError, LoadingCard, inputCls } from "./ui";

/**
 * The membership audit log (criterion 12): every staff change with who,
 * when, why, before and after. Filtered by plan, member and staff member.
 * Read-only: admin_actions has no edit or delete route.
 */

const PAGE_SIZE = 25;

export default function AuditLog({ plans, memberId: fixedMember, compact }: { plans: PlanRow[]; memberId?: string; compact?: boolean }) {
  const [planId, setPlanId] = useState("");
  const [member, setMember] = useState<{ id: string; name: string } | null>(null);
  const [actorId, setActorId] = useState("");
  const [page, setPage] = useState(1);
  // Staff seen in the log so far, so the staff filter keeps its options when narrowed
  const [actors, setActors] = useState<Record<string, string>>({});
  const memberId = fixedMember ?? member?.id;

  useEffect(() => setPage(1), [planId, memberId, actorId]);
  const { data, isLoading, isFetching, error, refetch } = useGetMembershipAuditQuery({ planId: planId || undefined, memberId, actorId: actorId || undefined, page, limit: compact ? 10 : PAGE_SIZE });

  useEffect(() => {
    if (!data?.data.length) return;
    setActors((prev) => {
      const next = { ...prev };
      for (const r of data.data) if (r.actorId && !next[r.actorId]) next[r.actorId] = r.actorName?.trim() || "Staff member";
      return next;
    });
  }, [data]);

  const planName = useMemo(() => Object.fromEntries(plans.map((p) => [p.id, p.name])), [plans]);

  return (
    <div className="space-y-3">
      {!compact && (
        <Card className="grid gap-3 p-4 sm:grid-cols-3">
          <label className="block text-[12.5px] font-semibold text-ink">
            Plan
            <select className={`${inputCls} mt-1`} value={planId} onChange={(e) => setPlanId(e.target.value)}>
              <option value="">All plans</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {!fixedMember && <MemberFilter value={member} onChange={setMember} />}
          <label className="block text-[12.5px] font-semibold text-ink">
            Staff
            <select className={`${inputCls} mt-1`} value={actorId} onChange={(e) => setActorId(e.target.value)}>
              <option value="">Everyone</option>
              {Object.entries(actors)
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
            </select>
          </label>
        </Card>
      )}

      {isLoading ? (
        <LoadingCard rows={4} />
      ) : error ? (
        <LoadError error={error} onRetry={refetch} what="The audit log" />
      ) : !data?.data.length ? (
        <Card>
          <EmptyState icon={<ScrollText size={20} />} title="No changes recorded">
            {planId || memberId || actorId ? "Nothing matches these filters." : "Staff changes to plans, prices, limits and members' plans appear here."}
          </EmptyState>
        </Card>
      ) : (
        <Card className={`overflow-hidden ${isFetching ? "opacity-70" : ""}`}>
          <ul className="divide-y divide-rule">
            {data.data.map((r) => (
              <AuditItem key={r.id} row={r} planName={planName} />
            ))}
          </ul>
          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-rule px-5 py-3 text-[12.5px] text-ink-soft">
              <span className="tnum">{data.pagination.total} changes</span>
              <Pagination current={page} total={data.pagination.total} pageSize={compact ? 10 : PAGE_SIZE} onChange={setPage} showLessItems />
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function AuditItem({ row, planName }: { row: AuditRow; planName: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  const d = row.details ?? {};
  const plan = d.planId ? planName[d.planId] : row.targetType === "membership_plan" && row.targetId ? planName[row.targetId] : undefined;
  const hasDiff = d.before !== undefined || d.after !== undefined;
  return (
    <li className="px-5 py-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold text-ink">
            {auditActionLabel(row.action)}
            {plan && <Pill tone="gray">{plan}</Pill>}
          </p>
          <p className="mt-0.5 text-[13px] text-ink-soft">{row.summary}</p>
          {d.reason && (
            <p className="mt-1 text-[13px] text-ink">
              <span className="text-ink-faint">Reason: </span>
              <span className="whitespace-pre-line">{String(d.reason)}</span>
            </p>
          )}
        </div>
        <div className="shrink-0 text-[12.5px] text-ink-soft sm:text-right">
          <p className="font-semibold text-ink">{row.actorName?.trim() || "Staff member"}</p>
          <p className="tnum">{formatDate(row.createdAt, true)}</p>
        </div>
      </div>
      {hasDiff && (
        <>
          <button type="button" onClick={() => setOpen(!open)} className="mt-1.5 inline-flex cursor-pointer items-center gap-1 text-[12.5px] font-semibold text-brand-900 hover:underline" aria-expanded={open}>
            {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />} Before and after
          </button>
          {open && (
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              <Snapshot title="Before" value={d.before} />
              <Snapshot title="After" value={d.after} />
            </div>
          )}
        </>
      )}
    </li>
  );
}

/** A stored value, shown as text (never as HTML) */
function Snapshot({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="min-w-0 rounded-lg bg-paper p-3">
      <p className="eyebrow mb-1">{title}</p>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-[11.5px] leading-relaxed text-ink">{value === null || value === undefined ? "—" : JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}

function MemberFilter({ value, onChange }: { value: { id: string; name: string } | null; onChange: (v: { id: string; name: string } | null) => void }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useDebounce(() => setDebounced(q.trim()), 350, [q]);
  const { data, isFetching } = useSearchMembersQuery(debounced, { skip: debounced.length < 2 || !!value });
  if (value)
    return (
      <div className="block text-[12.5px] font-semibold text-ink">
        Member
        <div className="mt-1 flex h-10 items-center justify-between rounded-lg bg-brand-50 px-3 text-sm text-brand-950 ring-1 ring-inset ring-brand-200">
          <span className="truncate">{value.name}</span>
          <button type="button" onClick={() => onChange(null)} aria-label="Clear member" className="grid h-6 w-6 cursor-pointer place-items-center rounded-full hover:bg-white/70">
            <X size={13} />
          </button>
        </div>
      </div>
    );
  return (
    <div className="relative block text-[12.5px] font-semibold text-ink">
      <label htmlFor="audit-member">Member</label>
      <input id="audit-member" className={`${inputCls} mt-1`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or company" autoComplete="off" />
      {debounced.length >= 2 && (
        <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-auto rounded-lg bg-white py-1 font-normal shadow-lift ring-1 ring-rule">
          {isFetching && <li className="px-3 py-2 text-[12.5px] text-ink-faint">Searching…</li>}
          {!isFetching && !data?.length && <li className="px-3 py-2 text-[12.5px] text-ink-faint">Nobody found</li>}
          {data?.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className="block w-full cursor-pointer px-3 py-2 text-left hover:bg-paper"
                onClick={() => {
                  onChange({ id: m.id, name: m.name || m.email || "Member" });
                  setQ("");
                }}
              >
                <span className="block text-[13px] font-semibold text-ink">{m.name || m.email}</span>
                <span className="block text-[12px] text-ink-soft">{[m.company, m.email].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
