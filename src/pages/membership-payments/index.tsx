import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Inbox, MailQuestion, Phone } from "lucide-react";
import { toast } from "react-toastify";

import { Btn, Card, EmptyState, PageHeader, Pill, Tabs, formatDate } from "@/common/ui/kit";
import { useMembershipAccess } from "@/pages/pricing/access";
import { codeOf, messageOf, money } from "@/pages/pricing/format";
import { CHECKOUT_STATUS_LABEL, SOURCE_LABEL, countryName, periodLabel } from "@/pages/pricing/labels";
import { LoadError, LoadingCard, NoAccess, Notice, ReasonDialog } from "@/pages/pricing/ui";
import { ReceiptLookup } from "@/pages/memberships/receipt-view";
import {
  type PaymentQueue,
  type PaymentRequestRow,
  type QueueCheckout,
  type QueueDuplicateFee,
  useClosePaymentRequestMutation,
  useGetPaymentQueueQuery,
  useGetPaymentRequestsQuery,
  useResolveQueueItemMutation,
} from "./membership-payments-api";

/**
 * Admin → Membership payments (criteria 40, 35–36): payments the system did
 * not activate on its own, joining fees paid twice, and "contact us to pay"
 * requests. Each decision needs a reason and is audited. Receipts open by
 * number from the header.
 */

type Tab = "queue" | "requests";
const nameOf = (m: { name: string | null; email: string | null }) => m.name?.trim() || m.email || "Member";

export default function MembershipPaymentsPage() {
  const access = useMembershipAccess();
  const [tab, setTab] = useState<Tab>("queue");
  const queue = useGetPaymentQueueQuery(undefined, { skip: !access.seeMoney, pollingInterval: 120_000 });
  const open = useGetPaymentRequestsQuery("open", { skip: !access.seeMoney });

  if (access.loading) return <LoadingCard />;
  if (!access.seeMoney) return <NoAccess what="Membership payments" need="Finance" />;
  const queueCount = queue.data ? queue.data.checkouts.length + queue.data.duplicateJoiningFees.length : undefined;

  return (
    <>
      <PageHeader
        title="Membership payments"
        description="Payments the system wouldn't activate on its own, and members asking to pay by transfer. Activate, dismiss or close each with a reason."
        actions={<ReceiptLookup />}
      />
      <div className="mb-6">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "queue" as Tab, label: "Needs attention", count: queueCount },
            { value: "requests" as Tab, label: "Contact to pay", count: open.data?.length },
          ]}
        />
      </div>
      {tab === "queue" ? <QueueTab canEdit={access.finance} q={queue} /> : <RequestsTab canEdit={access.finance} />}
    </>
  );
}

// ---------------------------------------------------------------- queue

type Pending = { kind: "checkout"; row: QueueCheckout; action: "activate" | "dismiss" } | { kind: "duplicate_fee"; row: QueueDuplicateFee; action: "dismiss" };

function QueueTab({ canEdit, q }: { canEdit: boolean; q: { data?: PaymentQueue; isLoading: boolean; error?: unknown; refetch: () => void } }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resolve, { isLoading }] = useResolveQueueItemMutation();

  if (q.isLoading) return <LoadingCard rows={3} />;
  if (q.error || !q.data) return <LoadError error={q.error} onRetry={q.refetch} what="The payment queue" />;
  const { checkouts, duplicateJoiningFees } = q.data;
  if (!checkouts.length && !duplicateJoiningFees.length)
    return (
      <Card>
        <EmptyState icon={<CheckCircle2 size={20} />} title="Nothing needs attention">
          Mismatched or blocked payments, and joining fees paid twice, appear here. Staff are emailed when one arrives.
        </EmptyState>
      </Card>
    );

  const open = (p: Pending) => {
    setError(null);
    setPending(p);
  };

  return (
    <div className="space-y-6">
      {checkouts.length > 0 && (
        <section>
          <h2 className="eyebrow mb-2">Payments not activated</h2>
          <div className="space-y-3">
            {checkouts.map((c) => {
              const got = c.providerAmount !== null ? money(c.providerAmount, c.providerCurrency ?? c.payCurrency) : "nothing confirmed";
              const expected = money(c.payAmount, c.payCurrency);
              return (
                <Card key={c.id} className="p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <Link to={`/memberships/${c.userId}`} className="text-[15px] font-bold text-ink hover:underline">
                          {nameOf(c.member)}
                        </Link>
                        <Pill tone="red" dot>{CHECKOUT_STATUS_LABEL[c.status] ?? c.status}</Pill>
                        <span className="text-[12.5px] text-ink-faint">{formatDate(c.createdAt, true)}</span>
                      </p>
                      <p className="mt-0.5 text-[13px] text-ink-soft">
                        {c.planName}, {periodLabel(c.billingPeriod)} ({c.kind}) · {SOURCE_LABEL[c.provider] ?? c.provider} · <span className="font-mono">{c.reference}</span>
                      </p>
                      <dl className="tnum mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-[13px] sm:grid-cols-3">
                        <div>
                          <dt className="text-ink-faint">Checkout total</dt>
                          <dd className="font-semibold text-ink">{money(c.total, c.currency)}</dd>
                        </div>
                        <div>
                          <dt className="text-ink-faint">Should have paid</dt>
                          <dd className="font-semibold text-ink">{expected}</dd>
                        </div>
                        <div>
                          <dt className="text-ink-faint">Provider confirmed</dt>
                          <dd className={`font-semibold ${c.status === "mismatch" ? "text-danger-deep" : "text-ink"}`}>{got}</dd>
                        </div>
                      </dl>
                      {c.statusNote && <p className="mt-2 rounded-lg bg-paper px-3 py-2 text-[12.5px] text-ink-soft">{c.statusNote}</p>}
                    </div>
                    {canEdit && (
                      <div className="flex shrink-0 gap-2">
                        <Btn size="sm" variant="secondary" onClick={() => open({ kind: "checkout", row: c, action: "dismiss" })}>
                          Dismiss
                        </Btn>
                        <Btn size="sm" onClick={() => open({ kind: "checkout", row: c, action: "activate" })}>
                          Activate plan
                        </Btn>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {duplicateJoiningFees.length > 0 && (
        <section>
          <h2 className="eyebrow mb-2">Joining fee paid twice</h2>
          <div className="space-y-3">
            {duplicateJoiningFees.map((p) => (
              <Card key={p.id} className="flex flex-col gap-3 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <Link to={`/memberships/${p.userId}`} className="text-[15px] font-bold text-ink hover:underline">
                      {nameOf(p.member)}
                    </Link>
                    <span className="text-[12.5px] text-ink-faint">{formatDate(p.createdAt, true)}</span>
                  </p>
                  <p className="tnum mt-0.5 text-[13px] text-ink-soft">
                    Joining fee {money(p.joiningFeeAmount, p.currency)} charged again in a {money(p.total, p.currency)} payment via {SOURCE_LABEL[p.provider] ?? p.provider}. Refund it from the member's payments, then mark it dealt with.
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Link to={`/memberships/${p.userId}`} className="inline-flex h-8 items-center rounded-lg px-3 text-[13px] font-semibold text-brand-900 ring-1 ring-inset ring-rule hover:bg-paper">
                    Open member
                  </Link>
                  {canEdit && (
                    <Btn size="sm" onClick={() => open({ kind: "duplicate_fee", row: p, action: "dismiss" })}>
                      Mark dealt with
                    </Btn>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      <ReasonDialog
        open={!!pending}
        title={
          !pending ? "" : pending.kind === "duplicate_fee" ? "Mark the duplicate joining fee as dealt with?" : pending.action === "activate" ? `Activate ${pending.row.planName} (${periodLabel(pending.row.billingPeriod)}) for ${nameOf(pending.row.member)}?` : "Dismiss this payment?"
        }
        confirmLabel={pending?.action === "activate" ? "Activate plan" : pending?.kind === "duplicate_fee" ? "Mark dealt with" : "Dismiss"}
        danger={pending?.action === "activate"}
        loading={isLoading}
        error={error}
        onCancel={() => setPending(null)}
        onConfirm={async (reason) => {
          if (!pending) return;
          try {
            const r = await resolve({ id: pending.row.id, userId: pending.row.userId, action: pending.action, item: pending.kind, reason }).unwrap();
            if (pending.action === "activate") toast.success(r.receiptNumber ? `Plan activated. Receipt ${r.receiptNumber} issued.` : `Payment resolved (${r.status ?? "done"})`);
            else toast.success("Dealt with");
            setPending(null);
          } catch (err) {
            if (codeOf(err) === "ALREADY_RESOLVED") {
              toast.info("Someone has already dealt with this one");
              setPending(null);
            } else setError(messageOf(err));
          }
        }}
      >
        {pending?.kind === "checkout" && pending.action === "activate" ? (
          <Notice>
            The plan starts now (or after their current one) and a receipt is issued for {money(pending.row.total, pending.row.currency)}. Only do this once you've checked the money actually arrived.
          </Notice>
        ) : pending?.kind === "checkout" ? (
          <p>Nothing is activated. If they paid, refund them at the provider. The member can start a new checkout.</p>
        ) : (
          <p>Removes it from this queue. Make sure the extra joining fee has been refunded first.</p>
        )}
      </ReasonDialog>
    </div>
  );
}

// ---------------------------------------------------------------- requests

function RequestsTab({ canEdit }: { canEdit: boolean }) {
  const [status, setStatus] = useState<"open" | "done" | "all">("open");
  const { data, isLoading, error, refetch, isFetching } = useGetPaymentRequestsQuery(status);
  const [closing, setClosing] = useState<PaymentRequestRow | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [close, { isLoading: saving }] = useClosePaymentRequestMutation();

  return (
    <div className="space-y-3">
      <Notice tone="info">
        Members with no online payment in their country (Ghana and most others, or Yellow Card countries outside the sandbox) ask to pay here. Agree the transfer with them, then grant the plan as a bank transfer from
        their member page and close the request.
      </Notice>
      <div className="flex gap-1.5" role="group" aria-label="Filter requests">
        {(["open", "done", "all"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            aria-pressed={status === s}
            className={`cursor-pointer rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1 ring-inset ${status === s ? "bg-brand-900 text-white ring-brand-900" : "bg-white text-ink-soft ring-rule hover:text-ink"}`}
          >
            {s === "open" ? "Open" : s === "done" ? "Closed" : "All"}
          </button>
        ))}
      </div>
      {isLoading ? (
        <LoadingCard rows={3} />
      ) : error ? (
        <LoadError error={error} onRetry={refetch} what="Contact-to-pay requests" />
      ) : !data?.length ? (
        <Card>
          <EmptyState icon={status === "open" ? <Inbox size={20} /> : <MailQuestion size={20} />} title={status === "open" ? "No open requests" : "No requests"} />
        </Card>
      ) : (
        <div className={`space-y-3 ${isFetching ? "opacity-70" : ""}`}>
          {data.map((r) => (
            <Card key={r.id} className="flex flex-col gap-3 p-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <Link to={`/memberships/${r.userId}`} className="text-[15px] font-bold text-ink hover:underline">
                    {nameOf(r.member)}
                  </Link>
                  {r.status === "open" ? <Pill tone="orange" dot>Open</Pill> : <Pill tone="gray" dot>Closed {formatDate(r.handledAt)}</Pill>}
                  <span className="text-[12.5px] text-ink-faint">{formatDate(r.createdAt, true)}</span>
                </p>
                <p className="mt-0.5 text-[13px] text-ink-soft">
                  Wants {r.planName} for {periodLabel(r.billingPeriod)} · {countryName(r.countryCode)}
                  {r.currency ? ` · pays in ${r.currency}` : ""}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-3 text-[13px] text-ink-soft">
                  {r.member.email && (
                    <a href={`mailto:${encodeURIComponent(r.member.email)}`} className="text-brand-900 hover:underline">
                      {r.member.email}
                    </a>
                  )}
                  {r.member.phone && (
                    <a href={`tel:${r.member.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 text-brand-900 hover:underline">
                      <Phone size={12} /> {r.member.phone}
                    </a>
                  )}
                </p>
                {r.message && <p className="mt-2 max-w-3xl whitespace-pre-line rounded-lg bg-paper px-3.5 py-2.5 text-[13.5px] text-ink">{r.message}</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                <Link to={`/memberships/${r.userId}`} className="inline-flex h-8 items-center rounded-lg px-3 text-[13px] font-semibold text-brand-900 ring-1 ring-inset ring-rule hover:bg-paper">
                  Grant plan
                </Link>
                {canEdit && r.status === "open" && (
                  <Btn size="sm" variant="secondary" onClick={() => { setProblem(null); setClosing(r); }}>
                    Close
                  </Btn>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      <ReasonDialog
        open={!!closing}
        title="Close this request?"
        confirmLabel="Close request"
        loading={saving}
        error={problem}
        placeholder="e.g. Paid by transfer and plan granted, or they changed their mind"
        onCancel={() => setClosing(null)}
        onConfirm={async (reason) => {
          if (!closing) return;
          try {
            await close({ id: closing.id, reason }).unwrap();
            toast.success("Request closed");
            setClosing(null);
          } catch (err) {
            if (codeOf(err) === "ALREADY_RESOLVED") {
              toast.info("It was already closed");
              setClosing(null);
            } else setProblem(messageOf(err));
          }
        }}
      >
        Closing doesn't grant anything. Grant the plan from their member page first if they've paid.
      </ReasonDialog>
    </div>
  );
}
