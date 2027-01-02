import { ReactNode, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, BellRing, CheckCircle2, PhoneCall } from "lucide-react";

import { Btn, Card, EmptyState, PageHeader, Pill, Skeleton, Tabs, formatDate } from "@/common/ui/kit";
import { useUserSlice } from "@/pages/auth/authSlice";
import { useAddBuyerCallMutation } from "@/pages/insights/insights-api";
import QuotesDrawer from "@/pages/requests/QuotesDrawer";
import { can, useGetMyAccessQuery } from "@/pages/staff/staff-api";
import {
  PaymentProblem,
  QuoteRow,
  SellerWithoutBank,
  useGetAttentionQuery,
  useRemindBankMutation,
  useRemindChatMutation,
  WaitingChat,
} from "./attention-api";
import { ATTENTION_TABS, TabKey } from "./tabs";
import { isStaff, money, PersonBlock, remindedText, remindedWithin, waited } from "./parts";

/**
 * Things going wrong that nobody else is told about, with the phone number
 * and the reminder button next to each. Messages show who is waiting for
 * whom, about what and for how long; never the text, which staff may read
 * only for a dispute, a report or a flag (Privacy Notice 6.3).
 */

export default function AttentionPage() {
  const [params, setParams] = useSearchParams();
  const { data, isLoading, isError, isFetching, refetch } = useGetAttentionQuery();
  const [quotesFor, setQuotesFor] = useState<QuoteRow | null>(null);
  const lists = data?.data;
  const tabs = ATTENTION_TABS.filter((t) => lists?.[t.key]);
  const tab = tabs.find((t) => t.key === params.get("tab")) ?? tabs[0];
  const list = tab && lists?.[tab.key];
  // On a phone the tabs scroll sideways: a link to a later one must show it
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"], [aria-current], [aria-pressed="true"]');
    if (el && on) el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - 12;
  }, [tab?.key]);

  return (
    <>
      <PageHeader title="Needs attention" description="Customers waiting, payments that didn't go through, and sellers we can't pay. Work from the top." />
      {isLoading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : isError || !lists ? (
        <Card>
          <EmptyState icon={<AlertCircle size={20} />} title="Couldn't load this page">
            <div className="mt-3"><Btn size="sm" variant="secondary" loading={isFetching} onClick={() => refetch()}>Try again</Btn></div>
          </EmptyState>
        </Card>
      ) : !tab || !list ? (
        <Card><EmptyState icon={<AlertCircle size={20} />} title="Nothing here for your account">Ask an admin who manages staff if you need access.</EmptyState></Card>
      ) : (
        <>
          <div ref={strip} className="-mx-1 overflow-x-auto px-1">
            <div className="min-w-max">
              <Tabs<TabKey> value={tab.key} onChange={(key) => setParams({ tab: key }, { replace: true })} items={tabs.map((t) => ({ value: t.key, label: t.label, count: lists[t.key]?.total }))} />
            </div>
          </div>
          <p className="mb-4 mt-3 max-w-3xl text-[13px] leading-relaxed text-ink-soft">{tab.hint}</p>
          {!list.items.length ? (
            <Card><EmptyState icon={<CheckCircle2 size={20} />} title={tab.clear} /></Card>
          ) : (
            <ul className="space-y-3">
              {tab.key === "chats" && lists.chats?.items.map((c) => <ChatRow key={`${c.from.id}:${c.to.id}`} chat={c} />)}
              {tab.key === "payments" && lists.payments?.items.map((p) => <PaymentRow key={`${p.kind}:${p.id}`} payment={p} />)}
              {tab.key === "banks" && lists.banks?.items.map((b) => <BankRow key={b.person.id} seller={b} />)}
              {tab.key === "quotes" && lists.quotes?.items.map((q) => <ExpiringRow key={q.replyId} quote={q} onOpen={() => setQuotesFor(q)} />)}
            </ul>
          )}
          {list.total > list.items.length && <p className="mt-4 text-[12.5px] text-ink-faint">Showing the first {list.items.length} of {list.total}. The rest appear as these are dealt with.</p>}
        </>
      )}
      <QuotesDrawer request={quotesFor && { id: quotesFor.requestId, title: quotesFor.title, quantity: quotesFor.quantity, unit: quotesFor.unit, buyerName: quotesFor.buyer.company || quotesFor.buyer.name }} onClose={() => setQuotesFor(null)} />
    </>
  );
}

/** Heading, badges, a line of detail, the people, then what to do about it. */
function Row({ title, pills, detail, people, actions, note }: { title: ReactNode; pills?: ReactNode; detail: ReactNode; people: ReactNode; actions?: ReactNode; note?: string | null }) {
  return (
    <li>
      <Card className="px-5 py-5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 break-words text-[15px] font-semibold text-ink">{title}</p>
          {pills}
        </div>
        <p className="mt-1 break-words text-[13px] leading-relaxed text-ink-soft">{detail}</p>
        <div className="mt-4 grid gap-x-8 gap-y-4 md:grid-cols-2">{people}</div>
        {(actions || note) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-rule pt-4">
            {actions}
            {note && <span className="text-[12.5px] text-ink-soft">{note}</span>}
          </div>
        )}
      </Card>
    </li>
  );
}

const ABOUT = { product: "product", request: "request", offer: "sell offer", freight: "freight request" } as const;

function ChatRow({ chat: c }: { chat: WaitingChat }) {
  const [remind, { isLoading }] = useRemindChatMutation();
  const forStaff = isStaff(c.to);
  const about = c.about?.title ? `the ${ABOUT[c.about.kind]} "${c.about.title}"` : null;
  const topic = about ? ` about ${about}` : "";
  return (
    <Row
      title={`${c.from.name} is waiting for ${c.to.name}`}
      pills={
        <>
          <Pill tone={c.neverAnswered ? "red" : "orange"} dot>{c.neverAnswered ? "Never answered" : "Waiting for a reply"}</Pill>
          {forStaff && <Pill tone="blue">Written to our team</Pill>}
        </>
      }
      detail={[about ? `About ${about}` : null, `${c.messages} ${c.messages === 1 ? "message" : "messages"}`, `last on ${formatDate(c.lastAt)} (${waited(c.lastAt)})`].filter(Boolean).join(" · ")}
      people={
        <>
          <PersonBlock label="Should reply" person={c.to} whatsapp={`Hello ${c.to.name}, this is the TradelyX team. ${c.from.name} messaged you${topic} on TradelyX and is waiting for your reply: https://web.tradelyx.com/messages/${c.from.id}`} />
          <PersonBlock label="Waiting" person={c.from} whatsapp={`Hello ${c.from.name}, this is the TradelyX team about your message${topic}. Are you still interested? We can help connect you.`} />
        </>
      }
      actions={
        !forStaff && (
          <>
            <Btn size="sm" icon={<BellRing size={14} />} loading={isLoading} disabled={remindedWithin(c.remindedAt, 1)} onClick={() => remind({ fromId: c.from.id, toId: c.to.id })}>
              Remind {c.to.role === "seller" ? "seller" : c.to.role === "buyer" ? "buyer" : "them"}
            </Btn>
            <AddCall userId={c.to.id} title={`Unanswered message from ${c.from.name}`.slice(0, 200)} context={`They messaged${topic} on ${formatDate(c.lastAt)} and haven't had a reply.`} />
          </>
        )
      }
      note={forStaff ? `Only ${c.to.name} can answer this in the app. Anyone can call or email ${c.from.name}.` : remindedText(c.remindedAt)}
    />
  );
}

const STATE = {
  failed: { label: "Failed", tone: "red" },
  unfinished: { label: "Not finished", tone: "orange" },
  payout_stuck: { label: "Payout stuck", tone: "red" },
} as const;
const KIND = { order: "Order payment", payout: "Payout to seller", plan: "Membership plan" } as const;

function PaymentRow({ payment: p }: { payment: PaymentProblem }) {
  return (
    <Row
      title={`${money(p.amount, p.currency)} · ${p.title}`}
      pills={<Pill tone={STATE[p.state].tone} dot>{STATE[p.state].label}</Pill>}
      detail={[KIND[p.kind], p.provider ? `through ${p.provider}` : null, formatDate(p.at, true)].filter(Boolean).join(" · ")}
      people={<PersonBlock label={p.kind === "payout" ? "Waiting to be paid" : "Trying to pay"} person={p.person} whatsapp={p.kind === "payout" ? undefined : `Hello ${p.person.name}, this is the TradelyX team. Your payment for "${p.title}" didn't go through. Can we help you finish it?`} />}
      actions={
        p.kind === "payout" ? (
          <Link to={`/orders/${p.id}`} className="inline-flex h-8 items-center rounded-lg bg-white px-3 text-[13px] font-semibold text-ink ring-1 ring-inset ring-rule hover:bg-paper">Open order</Link>
        ) : (
          <AddCall userId={p.person.id} title={`Payment not finished: ${p.title}`.slice(0, 200)} context={`${KIND[p.kind]} of ${money(p.amount, p.currency)}: ${STATE[p.state].label.toLowerCase()} on ${formatDate(p.at)}.`} />
        )
      }
    />
  );
}

function BankRow({ seller: s }: { seller: SellerWithoutBank }) {
  const [remind, { isLoading }] = useRemindBankMutation();
  const n = (count: number, one: string, many: string) => (count ? `${count} ${count === 1 ? one : many}` : null);
  return (
    <Row
      title={s.person.company || s.person.name}
      pills={
        <>
          {s.paidOrders > 0 && <Pill tone="red" dot>Money waiting</Pill>}
          {s.liveQuotes > 0 && <Pill tone="orange" dot>Live quote</Pill>}
        </>
      }
      detail={[n(s.paidOrders, "paid order", "paid orders"), n(s.liveQuotes, "live quote", "live quotes"), n(s.listings, "product listed", "products listed")].filter(Boolean).join(" · ")}
      people={<PersonBlock label="Seller" person={s.person} whatsapp={`Hello ${s.person.name}, this is the TradelyX team. Please add your bank account so we can pay you when an order completes: https://web.tradelyx.com/seller/payouts`} />}
      actions={
        <Btn size="sm" icon={<BellRing size={14} />} loading={isLoading} disabled={remindedWithin(s.remindedAt, 7)} onClick={() => remind(s.person.id)}>
          Ask for bank details
        </Btn>
      }
      note={remindedText(s.remindedAt)}
    />
  );
}

function ExpiringRow({ quote: q, onOpen }: { quote: QuoteRow; onOpen: () => void }) {
  const title = q.title || "Untitled request";
  return (
    <Row
      title={title}
      pills={<Pill tone="orange" dot>Expires {formatDate(q.validUntil)}</Pill>}
      detail={`Goods ${q.goodsPrice != null ? money(q.goodsPrice, q.currency) : "with no usable price"} · quoted ${formatDate(q.createdAt)}`}
      people={
        <>
          <PersonBlock label="Buyer to decide" person={q.buyer} whatsapp={`Hello ${q.buyer.name}, this is the TradelyX team. Your quote for "${title}" expires on ${formatDate(q.validUntil)}. Do you have any questions before you pay?`} />
          <PersonBlock label="Seller who quoted" person={q.seller} />
        </>
      }
      actions={<Btn size="sm" variant="secondary" onClick={onOpen}>See the quote</Btn>}
    />
  );
}

/** Puts the person on the shared call list (Calls page), for staff who use it. */
function AddCall({ userId, title, context }: { userId: string; title: string; context: string }) {
  const { loginResponse } = useUserSlice();
  const { data: access } = useGetMyAccessQuery(undefined, { skip: !loginResponse });
  const [add, { isLoading, isSuccess }] = useAddBuyerCallMutation();
  if (!can(access, "growth")) return null;
  return (
    <Btn size="sm" variant="secondary" icon={<PhoneCall size={14} />} loading={isLoading} disabled={isSuccess} onClick={() => add({ subjectUserId: userId, title, context })}>
      {isSuccess ? "On the call list" : "Add to calls"}
    </Btn>
  );
}
