import { useState } from "react";
import Pagination from "rc-pagination";
import { Receipt } from "lucide-react";

import { Btn, Card, EmptyState, PageHeader, Pill, Skeleton, Tone, formatDate } from "@/common/ui/kit";
import QuotesDrawer from "@/pages/requests/QuotesDrawer";
import { QuoteRow, QuoteState, useGetAllQuotesQuery } from "./attention-api";
import { money, PersonBlock } from "./parts";

/** Every quote sellers have sent, newest first, so nobody has to open each request to find them. */

const STATE: Record<QuoteState, { label: string; tone: Tone }> = {
  open: { label: "Waiting for the buyer", tone: "blue" },
  expiring: { label: "Expires soon", tone: "orange" },
  expired: { label: "Expired", tone: "red" },
  paid: { label: "Paid", tone: "green" },
  closed: { label: "Request closed", tone: "gray" },
};
const FILTERS: (QuoteState | "all")[] = ["all", "open", "expiring", "expired", "paid", "closed"];

export default function QuotesPage() {
  const [state, setState] = useState<QuoteState | "all">("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<QuoteRow | null>(null);
  const { data, isLoading, isFetching, isError, refetch } = useGetAllQuotesQuery({ state, page });

  return (
    <>
      <PageHeader title="Quotes" description="Every quote sellers have sent to buyers, with both sides' contact details. Open one to see its terms and earlier versions." />
      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Filter">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => { setState(f); setPage(1); }}
            aria-pressed={state === f}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${state === f ? "bg-brand-950 text-white" : "bg-white text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"}`}
          >
            {f === "all" ? "All" : STATE[f].label}
            {data && <span className={`tnum rounded-full px-1.5 text-[11px] ${state === f ? "bg-white/15" : "bg-paper-deep"}`}>{data.counts[f]}</span>}
          </button>
        ))}
      </div>
      <Card className={`overflow-hidden transition-opacity ${isFetching && !isLoading ? "opacity-60" : ""}`}>
        {isLoading ? (
          <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
        ) : isError ? (
          <EmptyState icon={<Receipt size={20} />} title="Couldn't load the quotes">
            <div className="mt-3"><Btn size="sm" variant="secondary" onClick={() => refetch()}>Try again</Btn></div>
          </EmptyState>
        ) : !data?.data.length ? (
          <EmptyState icon={<Receipt size={20} />} title="No quotes here" />
        ) : (
          <ul className="divide-y divide-rule">
            {data.data.map((q) => (
              <li key={q.replyId} className="px-5 py-5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 break-words font-semibold text-ink">{q.title || "Untitled request"}</p>
                  <Pill tone={STATE[q.state].tone} dot>{STATE[q.state].label}</Pill>
                </div>
                <p className="tnum mt-1 text-[13px] text-ink-soft">
                  <span className="font-semibold text-ink">{q.goodsPrice != null ? money(q.goodsPrice, q.currency) : "No usable price"}</span> for the goods · sent {formatDate(q.createdAt)}
                  {q.validUntil ? ` · ${q.state === "expired" ? "expired" : "valid until"} ${formatDate(q.validUntil)}` : ""}
                  {(q.version ?? 1) > 1 ? ` · version ${q.version}` : ""}
                </p>
                <div className="mt-4 grid gap-x-8 gap-y-4 md:grid-cols-2">
                  <PersonBlock label="Seller" person={q.seller} />
                  <PersonBlock label="Buyer" person={q.buyer} />
                </div>
                <div className="mt-4"><Btn size="sm" variant="secondary" icon={<Receipt size={14} />} onClick={() => setOpen(q)}>See the quote</Btn></div>
              </li>
            ))}
          </ul>
        )}
        {(data?.pagination.totalPages ?? 0) > 1 && (
          <div className="flex justify-end border-t border-rule px-5 py-3">
            <Pagination current={page} total={data!.pagination.total} pageSize={20} onChange={setPage} />
          </div>
        )}
      </Card>
      <QuotesDrawer request={open && { id: open.requestId, title: open.title, quantity: open.quantity, unit: open.unit, buyerName: open.buyer.company || open.buyer.name }} onClose={() => setOpen(null)} />
    </>
  );
}
