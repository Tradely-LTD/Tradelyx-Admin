import { Mail, MessageCircle, Phone, Receipt } from "lucide-react";

import { Btn, Card, Drawer, EmptyState, Pill, Skeleton, Tone, formatDate, formatNumber } from "@/common/ui/kit";
import { money } from "@/pages/orders/labels";
import { whatsappNumber } from "@/pages/products/components/whatsapp-nudge";
import { QuoteStatus, StaffQuote, StaffQuoteVersion, StaffRequest, useGetRequestQuotesQuery } from "./requests-api";

/**
 * Every quote on a buyer's request, for staff: the same figures and status
 * the buyer sees, anything that stops the buyer paying, and the seller's
 * phone and email to sort it out. Read-only.
 */

const STATUS: Record<QuoteStatus, { label: string; tone: Tone }> = {
  payable: { label: "Waiting for the buyer", tone: "blue" },
  locked: { label: "Payment started", tone: "blue" },
  awarded: { label: "Paid", tone: "green" },
  expired: { label: "Expired", tone: "orange" },
  needs_revision: { label: "Needs revision", tone: "orange" },
  unpriced: { label: "No usable price", tone: "red" },
  closed: { label: "Request closed", tone: "gray" },
};

/** What is wrong with a quote, in words staff can repeat to the seller. */
function problemsWith(q: StaffQuote): string[] {
  // Paid, being paid or closed: nothing left for the seller to fix
  if (["awarded", "locked", "closed"].includes(q.status)) return [];
  const out: string[] = [];
  if (q.status === "unpriced") out.push("The price can't be read as an amount, so the buyer can't pay it.");
  if (q.status === "needs_revision") out.push("The quantity or unit doesn't match the request. The seller needs to revise the quote.");
  if (q.status === "expired") out.push(`The quote expired on ${formatDate(q.current.validUntil)}. The seller needs to send a new version.`);
  if (q.status === "payable" && !q.fitsRemaining) out.push("The quantity is more than what is left on the request.");
  if (!q.paymentAvailable) out.push(q.paymentUnavailableMessage || "The buyer has no way to pay this quote.");
  if (q.current.differsFromRequest) out.push("The Incoterm is not the one the buyer asked for.");
  if (q.deliveryUnspecified) out.push("The quote doesn't say who pays for delivery.");
  return out;
}

/** Payment terms are saved as codes; "72" means full payment, not 72 days (same table as tradely-web lib/status.ts). */
const PAYMENT_TERMS: Record<string, string> = {
  "72": "Full payment, escrow protected",
  full_payment: "Full payment, escrow protected",
  "Full Payment": "Full payment, escrow protected",
  quote_only: "Quote only",
  partial_payment: "Partial payment",
  installment: "Installment",
};
const paymentTermsOf = (terms: string | null) => (terms ? PAYMENT_TERMS[terms] ?? terms : "Not given");

const quantityOf = (v: StaffQuoteVersion) =>
  v.quantity != null ? `${formatNumber(v.quantity)} ${v.unit ?? ""}`.trim() : [v.legacyQuantity, v.unit].filter(Boolean).join(" ") || "Not given";

const deliveryOf = (v: StaffQuoteVersion) =>
  v.incoterm ??
  (v.deliveryTerm === "included"
    ? "Included in the price"
    : v.deliveryTerm === "excluded"
      ? "Not included"
      : v.deliveryTerm === "separate_fee"
        ? `${money(v.deliveryFee, v.currency)} extra`
        : "Not given");

function QuoteCard({ quote: q, request }: { quote: StaffQuote; request: StaffRequest }) {
  const v = q.current;
  const problems = problemsWith(q);
  const status = STATUS[q.status] ?? { label: q.status, tone: "gray" as Tone };
  const product = request.title || request.productName || "a buyer's request";
  const greeting = `Hello ${q.seller.name}, this is the TradelyX team about your quote on "${product}".`;
  const facts: [string, string][] = [
    ["Quantity", quantityOf(v)],
    ["Price of the goods", v.goodsPrice != null ? money(v.goodsPrice, v.currency) : "Not readable"],
    ["Delivery", deliveryOf(v)],
    ["Buyer pays", v.money ? money(v.money.amountCharged, v.currency) : "—"],
    ["Seller receives", v.money ? money(v.money.sellerReceives, v.currency) : "—"],
    ["Valid until", v.validUntil ? formatDate(v.validUntil) : "No end date"],
    ["Inspection", v.inspectionWindowDays != null ? `${v.inspectionWindowDays} ${v.inspectionWindowDays === 1 ? "day" : "days"}` : v.legacyInspectionPeriod || "Not given"],
    ["Payment terms", paymentTermsOf(v.paymentTerms)],
  ];

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-ink">{q.seller.companyName || q.seller.name}</p>
          <p className="text-[12.5px] text-ink-soft">
            {[
              q.seller.companyName ? q.seller.name : null,
              q.seller.location,
              q.seller.rating.average != null ? `Rated ${q.seller.rating.average} (${q.seller.rating.count})` : null,
            ].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Pill tone={q.seller.verified ? "green" : "orange"}>{q.seller.verified ? "Verified seller" : "Seller not verified"}</Pill>
          {q.lowestInCurrency && <Pill tone="green">Lowest price</Pill>}
          <Pill tone={status.tone}>{status.label}</Pill>
        </div>
      </div>

      {problems.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 rounded-lg bg-attention-soft py-2.5 pl-7 pr-3 text-[12.5px] text-attention-deep">
          {problems.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[11.5px] text-ink-faint">{label}</dt>
            <dd className="tnum break-words text-[13px] font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {v.note && <p className="mt-3 whitespace-pre-line break-words text-[13px] text-ink-soft"><span className="font-semibold text-ink">Note:</span> {v.note}</p>}
      {v.paymentNotes && <p className="mt-1.5 whitespace-pre-line break-words text-[13px] text-ink-soft"><span className="font-semibold text-ink">Payment notes:</span> {v.paymentNotes}</p>}

      <p className="mt-3 text-[12px] text-ink-faint">{q.revised ? `Version ${v.versionNumber}, sent` : "Sent"} {formatDate(v.createdAt, true)}</p>
      {q.versions.length > 1 && (
        <details className="mt-1 text-[12.5px] text-ink-soft">
          <summary className="cursor-pointer font-semibold text-ink">Earlier versions</summary>
          <ul className="mt-1.5 space-y-1">
            {q.versions.slice(1).map((old) => (
              <li key={old.id} className="tnum">
                Version {old.versionNumber}, {formatDate(old.createdAt)}: {quantityOf(old)}, buyer pays {old.money ? money(old.money.amountCharged, old.currency) : "an unreadable price"}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-rule pt-3">
        {q.seller.phone && (
          <>
            <a href={`tel:${q.seller.phone}`}><Btn size="sm" variant="secondary" icon={<Phone size={14} />}>{q.seller.phone}</Btn></a>
            <a href={`https://wa.me/${whatsappNumber(q.seller.phone)}?text=${encodeURIComponent(greeting)}`} target="_blank" rel="noreferrer">
              <Btn size="sm" variant="secondary" icon={<MessageCircle size={14} />}>WhatsApp</Btn>
            </a>
          </>
        )}
        {q.seller.email && (
          <a href={`mailto:${q.seller.email}?subject=${encodeURIComponent(`Your quote on "${product}"`)}&body=${encodeURIComponent(`${greeting}\n\n`)}`} title={q.seller.email}>
            <Btn size="sm" variant="secondary" icon={<Mail size={14} />}>Email</Btn>
          </a>
        )}
        {!q.seller.phone && !q.seller.email && <p className="text-[12.5px] text-ink-faint">This seller has no phone or email on file.</p>}
      </div>
    </Card>
  );
}

export default function QuotesDrawer({ request, onClose }: { request: StaffRequest | null; onClose: () => void }) {
  const { currentData, isError, isFetching, refetch } = useGetRequestQuotesQuery({ id: request?.id ?? "" }, { skip: !request, refetchOnMountOrArgChange: true });
  const quotes = currentData?.data.quotes;
  if (!request) return null;

  const wanted = request.quantity ? `${formatNumber(Number(request.quantity))} ${request.unit ?? ""}`.trim() : null;
  return (
    <Drawer
      open
      onClose={onClose}
      width="max-w-[600px]"
      title="Quotes received"
      subtitle={[request.title || request.productName, wanted ? `${wanted} wanted` : null, request.buyerName || request.buyerEmail].filter(Boolean).join(" · ")}
    >
      {isError ? (
        <EmptyState icon={<Receipt size={20} />} title="Could not load the quotes">
          <div className="mt-3"><Btn size="sm" variant="secondary" loading={isFetching} onClick={() => refetch()}>Try again</Btn></div>
        </EmptyState>
      ) : !quotes ? (
        <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-56" />)}</div>
      ) : !quotes.length ? (
        <EmptyState icon={<Receipt size={20} />} title="No quotes yet" />
      ) : (
        <div className="space-y-3">{quotes.map((q) => <QuoteCard key={q.replyId} quote={q} request={request} />)}</div>
      )}
    </Drawer>
  );
}
