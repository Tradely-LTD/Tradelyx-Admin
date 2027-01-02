import { Users } from "lucide-react";

import { Btn, Drawer, EmptyState, Pill, Skeleton, formatDate, formatNumber } from "@/common/ui/kit";
import AddCall from "./AddCall";
import { Person, useGetStoreVisitorsQuery } from "./attention-api";
import { PersonBlock } from "./parts";

/**
 * Who visited a store while signed in, those who never wrote to the seller
 * first: the people worth introducing. Everyone else is only a number.
 */
/** As classified by TradelyBackend store/views.ts */
const SOURCE: Record<string, string> = {
  direct: "opened the link directly",
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
  linkedin: "LinkedIn",
  google: "Google",
  tradelyx: "TradelyX pages",
  sticker: "QR sticker",
  share: "shared link",
  other: "other websites",
  unknown: "not known",
};

export default function VisitorsDrawer({ seller, days, onClose }: { seller: Person | null; days: number; onClose: () => void }) {
  const { data, isLoading, isError, refetch } = useGetStoreVisitorsQuery({ sellerId: seller?.id ?? "", days }, { skip: !seller });
  const v = data?.data;
  const store = seller?.company || seller?.name || "this store";
  return (
    <Drawer open={Boolean(seller)} onClose={onClose} title="Who visited" subtitle={`${store} · last ${days} days`}>
      {isLoading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : isError || !v ? (
        <EmptyState icon={<Users size={20} />} title="Couldn't load the visitors">
          <div className="mt-3"><Btn size="sm" variant="secondary" onClick={() => refetch()}>Try again</Btn></div>
        </EmptyState>
      ) : (
        <>
          <p className="rounded-lg bg-attention-soft px-3 py-2.5 text-[13px] leading-relaxed text-attention-deep">
            For our team only. Don't tell the seller who visited: our Privacy Notice promises visitors that.
          </p>
          <ul className="mt-4 divide-y divide-rule">
            {v.people.map((p) => (
              <li key={p.person.id} className="py-4">
                <div className="mb-2 flex flex-wrap gap-1.5">
                  <Pill tone={p.messaged ? "green" : "orange"} dot>{p.messaged ? "Has messaged the seller" : "Never messaged the seller"}</Pill>
                  {p.marketingOptOut && <Pill tone="gray">Opted out of marketing</Pill>}
                </div>
                <PersonBlock label={`${p.views} ${p.views === 1 ? "view" : "views"} · last on ${formatDate(p.lastAt)}`} person={p.person} />
                {p.products.length > 0 && <p className="mt-2 break-words text-[13px] leading-relaxed text-ink-soft">Looked at {p.products.join(", ")}</p>}
                {!p.marketingOptOut && (
                  <div className="mt-3">
                    <AddCall userId={p.person.id} title={`Looked at ${store}`.slice(0, 200)} context={p.products.length ? `Viewed ${p.products.join(", ")}`.slice(0, 400) : "Viewed the store page."} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="border-t border-rule pt-4 text-[13px] leading-relaxed text-ink-soft">
            <p>{v.anonymous > 0 ? `${formatNumber(v.anonymous)} other ${v.anonymous === 1 ? "visitor wasn't" : "visitors weren't"} signed in, so we can't tell who they are.` : "Everyone who visited was signed in."}</p>
            {v.sources.length > 0 && <p className="mt-1.5">Came from: {v.sources.map((s) => `${SOURCE[s.source] ?? s.source} (${formatNumber(s.visitors)})`).join(", ")}</p>}
          </div>
        </>
      )}
    </Drawer>
  );
}
