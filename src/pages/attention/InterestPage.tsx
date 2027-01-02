import { ReactNode, useState } from "react";
import { Eye, Users } from "lucide-react";

import { Btn, Card, EmptyState, PageHeader, Pill, Skeleton, Tabs, formatNumber } from "@/common/ui/kit";
import { useUserSlice } from "@/pages/auth/authSlice";
import { canSeeContacts, useGetMyAccessQuery } from "@/pages/staff/staff-api";
import { Person, useGetInterestQuery } from "./attention-api";
import VisitorsDrawer from "./VisitorsDrawer";
import { PersonBlock } from "./parts";

/**
 * Which stores and products people look at, and whether looking turns into
 * asking. Who visited opens in a drawer, for staff with Contact details.
 */
type View = "stores" | "products";

export default function InterestPage() {
  const [days, setDays] = useState(30);
  const [view, setView] = useState<View>("stores");
  const { data, isLoading, isError, isFetching, refetch } = useGetInterestQuery(days);
  const { loginResponse } = useUserSlice();
  const { data: access } = useGetMyAccessQuery(undefined, { skip: !loginResponse });
  const [visitorsOf, setVisitorsOf] = useState<Person | null>(null);
  const stores = data?.data.stores ?? [];
  const products = data?.data.products ?? [];
  const empty = view === "stores" ? !stores.length : !products.length;

  return (
    <>
      <PageHeader
        title="Store and product views"
        description="What people look at most, and whether they go on to ask. Lots of views and no messages usually means the price, photos or details need work."
      />
      <div className="mb-4 flex gap-2" role="group" aria-label="Period">
        {[7, 30, 90].map((d) => <Btn key={d} size="sm" variant={d === days ? "primary" : "secondary"} aria-pressed={d === days} onClick={() => setDays(d)}>{d} days</Btn>)}
      </div>
      <div className="mb-4">
        <Tabs<View> value={view} onChange={setView} items={[{ value: "stores", label: "Stores" }, { value: "products", label: "Products" }]} />
      </div>
      <Card className={`overflow-hidden transition-opacity ${isFetching && !isLoading ? "opacity-60" : ""}`}>
        {isLoading ? (
          <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : isError ? (
          <EmptyState icon={<Eye size={20} />} title="Couldn't load views"><div className="mt-3"><Btn size="sm" variant="secondary" onClick={() => refetch()}>Try again</Btn></div></EmptyState>
        ) : empty ? (
          <EmptyState icon={<Eye size={20} />} title="No views in this period" />
        ) : (
          <ul className="divide-y divide-rule">
            {view === "stores"
              ? stores.map((s) => <Item key={s.seller.id} block={
                      <>
                        <PersonBlock label="Store" person={s.seller} />
                        {s.signedIn > 0 && canSeeContacts(access) && (
                          <div className="mt-3">
                            <Btn size="sm" variant="secondary" icon={<Users size={14} />} onClick={() => setVisitorsOf(s.seller)}>
                              See who visited ({s.signedIn})
                            </Btn>
                          </div>
                        )}
                      </>
                    } views={s.views} visitors={s.visitors} asked={s.messages} askedLabel="Messages" />)
              : products.map((p) => (
                  <Item
                    key={p.id}
                    block={
                      <>
                        <div className="mb-3 flex flex-wrap items-center gap-2">
                          <p className="min-w-0 break-words font-semibold text-ink">{p.title}</p>
                          {!p.verified && <Pill tone="orange">Not verified</Pill>}
                        </div>
                        <PersonBlock label="Seller" person={p.seller} />
                      </>
                    }
                    views={p.views}
                    visitors={p.visitors}
                    asked={p.asked}
                    askedLabel="People asked"
                  />
                ))}
          </ul>
        )}
      </Card>
      {!empty && !isLoading && !isError && <p className="mt-3 text-[12.5px] text-ink-faint">The 50 most viewed. One view is one visitor opening one page on one day.</p>}
      <VisitorsDrawer seller={visitorsOf} days={days} onClose={() => setVisitorsOf(null)} />
    </>
  );
}

function Item({ block, views, visitors, asked, askedLabel }: { block: ReactNode; views: number; visitors: number; asked: number; askedLabel: string }) {
  const numbers = [{ label: "Views", value: views }, { label: "Visitors", value: visitors }, { label: askedLabel, value: asked }];
  return (
    <li className="grid gap-4 px-5 py-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="min-w-0">{block}</div>
      <dl className="grid grid-cols-3 gap-6">
        {numbers.map((n) => (
          <div key={n.label} className="md:w-24 md:text-right">
            <dt className="text-[12px] text-ink-soft">{n.label}</dt>
            <dd className="tnum mt-0.5 text-[20px] font-bold text-ink">{formatNumber(n.value)}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}
