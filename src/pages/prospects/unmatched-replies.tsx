import { useEffect, useState } from "react";
import { useDebounce } from "react-use";
import Pagination from "rc-pagination";
import { Inbox, Link2, Search } from "lucide-react";
import { toast } from "react-toastify";

import { Btn, Card, Confirm, EmptyState, Pill, Skeleton, formatDate } from "@/common/ui/kit";
import { REPLY_KIND, UNMATCHED_REASON, countryName, errorText } from "./options";
import { UnmatchedReply, useAttachReplyMutation, useDismissReplyMutation, useGetProspectsQuery, useGetUnmatchedRepliesQuery } from "./prospects-api";
import { ReplyAttachments, ReplyLabels, ReplyText } from "./reply-entry";

/**
 * Email replies that fit no prospect, or more than one. Staff attach each to
 * the right prospect or dismiss it. Agents never see this (the API refuses
 * them too); view-only staff can read it.
 */

const LIMIT = 25;
const where = { position: "top-right" } as const;

export default function UnmatchedReplies({ canEdit, onOpen }: { canEdit: boolean; onOpen: (prospectId: string) => void }) {
  const [status, setStatus] = useState<"unmatched" | "dismissed">("unmatched");
  const [page, setPage] = useState(1);
  // currentData: never show one list's replies under the other's heading
  const { currentData, isFetching, isError, error, refetch } = useGetUnmatchedRepliesQuery({ status, page, limit: LIMIT }, { pollingInterval: 120_000 });
  const pages = currentData?.pagination.totalPages;
  // Handling the last reply on the last page would leave an empty one
  useEffect(() => {
    if (pages !== undefined && page > Math.max(1, pages)) setPage(Math.max(1, pages));
  }, [pages, page]);

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Show">
        {([["unmatched", "Waiting"], ["dismissed", "Dismissed"]] as const).map(([value, label]) => (
          <button key={value} type="button" onClick={() => { setStatus(value); setPage(1); }} aria-pressed={status === value} className={`cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${status === value ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"}`}>
            {label}
          </button>
        ))}
      </div>

      {isError && !isFetching ? (
        <Card>
          <EmptyState icon={<Inbox size={20} />} title="Couldn't load these replies">
            <p className="mb-3">{errorText(error, "Check your connection and try again.")}</p>
            <Btn size="sm" variant="secondary" onClick={() => refetch()}>Try again</Btn>
          </EmptyState>
        </Card>
      ) : !currentData ? (
        <div className="space-y-3" aria-busy="true">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)}</div>
      ) : !currentData.data.length ? (
        <Card>
          <EmptyState icon={<Inbox size={20} />} title={status === "unmatched" ? "No replies waiting" : "Nothing dismissed"}>
            {status === "unmatched" ? "Email replies we can't place on one prospect wait here." : "Replies you dismiss can still be read here."}
          </EmptyState>
        </Card>
      ) : (
        <ul className="space-y-3">
          {currentData.data.map((r) => (
            <li key={r.id}><ReplyCard r={r} canAct={canEdit && status === "unmatched"} dismissed={status === "dismissed"} onOpen={onOpen} /></li>
          ))}
        </ul>
      )}
      {!!currentData && currentData.pagination.total > LIMIT && (
        <div className="mt-4 flex justify-end">
          <Pagination current={page} total={currentData.pagination.total} pageSize={LIMIT} onChange={setPage} showSizeChanger={false} />
        </div>
      )}
    </>
  );
}

function ReplyCard({ r, canAct, dismissed, onOpen }: { r: UnmatchedReply; canAct: boolean; dismissed: boolean; onOpen: (prospectId: string) => void }) {
  const [attach, { isLoading: attaching }] = useAttachReplyMutation();
  const [dismiss, { isLoading: dismissing }] = useDismissReplyMutation();
  const [finding, setFinding] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const busy = attaching || dismissing;

  // A refusal (409: someone else handled it) also refreshes the list, through the mutation's tags
  const attachTo = async (p: { id: string; businessName: string }) => {
    try {
      await attach({ replyId: r.id, prospectId: p.id }).unwrap();
      toast.success(`Attached to ${p.businessName}`, where);
    } catch (err) {
      toast.error(errorText(err, "The reply wasn't attached. Try again."), where);
    }
  };
  const dismissIt = async () => {
    try {
      await dismiss(r.id).unwrap();
      toast.success("Dismissed. It's still under Dismissed.", where);
    } catch (err) {
      toast.error(errorText(err, "The reply wasn't dismissed. Try again."), where);
    }
    setConfirming(false);
  };

  return (
    <Card className="px-4 py-4 sm:px-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold text-ink [overflow-wrap:anywhere]"><bdi>{r.from ?? "Unknown sender"}</bdi></p>
          <p dir="auto" className="text-[13px] text-ink-soft [overflow-wrap:anywhere]">{r.subject || "(no subject)"}</p>
          <p className="mt-0.5 text-[12px] text-ink-faint">{formatDate(r.receivedAt, true)}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {r.kind !== "genuine" && <Pill tone="gray">{REPLY_KIND[r.kind] ?? r.kind}</Pill>}
          {r.reason && <Pill tone="blue" className="whitespace-normal">{UNMATCHED_REASON[r.reason] ?? "Couldn't be placed"}</Pill>}
        </div>
      </div>
      <ReplyLabels reply={r} />
      <ReplyText replyId={r.id} text={r.text} status={r.textStatus} hasMore={r.hasMore} />
      <ReplyAttachments names={r.attachments} at={r.attachmentsAt} />
      {r.handledBy && (
        <p className="mt-2 text-[12.5px] text-ink-soft">{dismissed ? "Dismissed" : "Sent back"} by {r.handledBy}{r.handledAt ? `, ${formatDate(r.handledAt, true)}` : ""}</p>
      )}

      {!!r.candidates.length && (
        <div className="mt-3">
          <p className="mb-1.5 text-[12.5px] font-semibold text-ink">{canAct ? "Which one is it?" : "It could be"}</p>
          <ul className="space-y-1.5">
            {r.candidates.map((c) => (
              <ProspectChoice key={c.id} name={c.businessName} detail={c.assigneeName ? `with ${c.assigneeName}` : "Unassigned"} onOpen={() => onOpen(c.id)} onAttach={canAct ? () => attachTo(c) : undefined} disabled={busy} />
            ))}
          </ul>
        </div>
      )}

      {canAct && (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn size="sm" variant="secondary" icon={<Search size={13} />} aria-expanded={finding} onClick={() => setFinding((f) => !f)} disabled={busy}>
              {r.candidates.length ? "Find another prospect" : "Find the prospect"}
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => setConfirming(true)} disabled={busy}>Dismiss</Btn>
          </div>
          {finding && <FindProspect onOpen={onOpen} onAttach={attachTo} disabled={busy} />}
          <Confirm open={confirming} title="Dismiss this reply?" confirmLabel="Dismiss" onConfirm={dismissIt} onCancel={() => setConfirming(false)} loading={dismissing}>
            It leaves this list and can't be attached afterwards. You can still read it under Dismissed.
          </Confirm>
        </>
      )}
    </Card>
  );
}

function ProspectChoice({ name, detail, onOpen, onAttach, disabled }: { name: string; detail: string; onOpen: () => void; onAttach?: () => void; disabled?: boolean }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-3 py-2">
      <div className="min-w-0 flex-1 basis-40">
        <button type="button" onClick={onOpen} className="block max-w-full cursor-pointer truncate text-left text-[13px] font-semibold text-ink underline-offset-2 hover:underline">{name}</button>
        <p className="truncate text-[12px] text-ink-soft">{detail}</p>
      </div>
      {onAttach && <Btn size="sm" icon={<Link2 size={13} />} onClick={onAttach} disabled={disabled} aria-label={`Attach to ${name}`}>Attach</Btn>}
    </li>
  );
}

function FindProspect({ onOpen, onAttach, disabled }: { onOpen: (id: string) => void; onAttach: (p: { id: string; businessName: string }) => void; disabled: boolean }) {
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  useDebounce(() => setSearch(typed.trim()), 350, [typed]);
  const ready = search.length >= 2;
  const { currentData, isFetching, isError, error, refetch } = useGetProspectsQuery({ page: 1, limit: 8, search }, { skip: !ready });

  return (
    <div className="mt-2">
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
        <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Business, person or email" aria-label="Find a prospect to attach this reply to" className="h-10 w-full rounded-lg border-0 bg-white pl-9 pr-3 text-[13.5px] ring-1 ring-inset ring-rule placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-900" />
      </div>
      <div className="mt-2" aria-live="polite">
        {!ready ? null : isError && !isFetching ? (
          <p className="text-[13px] text-danger-deep">
            {errorText(error, "The search didn't work.")}{" "}
            <button type="button" onClick={() => refetch()} className="cursor-pointer font-semibold underline underline-offset-2">Try again</button>
          </p>
        ) : !currentData ? (
          <Skeleton className="h-12" />
        ) : !currentData.data.length ? (
          <p className="text-[13px] text-ink-faint">No prospect matches. Add the business under Prospects first, then attach the reply.</p>
        ) : (
          <>
            <ul className="space-y-1.5">
              {currentData.data.map((p) => (
                <ProspectChoice
                  key={p.id}
                  name={p.businessName}
                  detail={[p.country && countryName(p.country), p.city, p.email, p.assigneeName && `with ${p.assigneeName}`].filter(Boolean).join(" · ") || "No details"}
                  onOpen={() => onOpen(p.id)}
                  onAttach={() => onAttach(p)}
                  disabled={disabled}
                />
              ))}
            </ul>
            {currentData.pagination.total > currentData.data.length && <p className="mt-1.5 text-[12px] text-ink-faint">Showing the first {currentData.data.length} of {currentData.pagination.total}. Type more to narrow it down.</p>}
          </>
        )}
      </div>
    </div>
  );
}
