import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, Lock, Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "react-toastify";

import { Btn, Card, Drawer, EmptyState, Pill, formatNumber } from "@/common/ui/kit";
import type { MembershipAccess } from "./access";
import { codeOf, failureOf, messageOf, money, parseAmount } from "./format";
import { ALWAYS_ON_LIMIT, AUDIENCE_LABEL, LIMIT_KEYS, LIMIT_LABELS, type LimitKey } from "./labels";
import { type Audience, type Catalog, type FeatureRow, type PlanRow, type PricePeriod, useCreatePlanMutation, useDeletePlanMutation, useLazyGetPlanHoldersQuery, useSetPlanFeaturesMutation, useSetPlanLimitsMutation, useSetPlanPricesMutation, useUpdatePlanMutation } from "./pricing-api";
import { holderCount, holdersOf, limitOf, planIncludes, priceOf, sortPlans, yearNotCheaper } from "./catalog";
import { Field, Notice, ReasonDialog, Switch, inputCls, textareaCls } from "./ui";

/**
 * Plans tab (criteria 1–5, 9, 10): every plan with its prices, features and
 * limits, and a drawer to change each part. Prices apply to new checkouts
 * only; feature changes apply to every holder at once, so the save shows how
 * many members are affected first and the server refuses if that number has
 * moved (CONFIRM_AFFECTED).
 */

const holdersText = (n: number) => `${formatNumber(n)} member${n === 1 ? "" : "s"}`;

export default function PlansTab({ catalog, access }: { catalog: Catalog; access: MembershipAccess }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const plans = sortPlans(catalog.plans);
  const open = catalog.plans.find((p) => p.id === openId) ?? null;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[13px] text-ink-soft">
          Plans are sold for 1 year, and for 3 months once a 3-month price is set. A new price applies to new checkouts within a minute; members who already paid keep their price until their plan ends.
        </p>
        {access.finance && (
          <Btn icon={<Plus size={15} />} onClick={() => setCreating(true)}>
            New plan
          </Btn>
        )}
      </div>
      {(["seller", "buyer"] as Audience[]).map((audience) => {
        const rows = plans.filter((p) => p.audience === audience);
        return (
          <section key={audience} className="mb-6">
            <h2 className="eyebrow mb-2">{AUDIENCE_LABEL[audience]} plans</h2>
            {!rows.length ? (
              <Card>
                <EmptyState title={`No ${audience} plans`} />
              </Card>
            ) : (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-[13.5px]">
                    <thead>
                      <tr className="border-b border-rule bg-paper text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                        <th className="px-5 py-3">Plan</th>
                        <th className="px-3 py-3">NGN</th>
                        <th className="px-3 py-3">USD</th>
                        <th className="px-3 py-3">Features</th>
                        <th className="px-3 py-3">Limits</th>
                        <th className="px-3 py-3">Holders</th>
                        <th className="px-3 py-3">Pricing page</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {rows.map((p) => (
                        <PlanRowView key={p.id} plan={p} catalog={catalog} onOpen={() => setOpenId(p.id)} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </section>
        );
      })}
      {open && <PlanDrawer plan={open} catalog={catalog} access={access} onClose={() => setOpenId(null)} />}
      <CreatePlanDialog open={creating} catalog={catalog} onClose={() => setCreating(false)} onCreated={(id) => setOpenId(id)} />
    </>
  );
}

function PlanRowView({ plan, catalog, onOpen }: { plan: PlanRow; catalog: Catalog; onOpen: () => void }) {
  const included = catalog.features.filter((f) => planIncludes(catalog, f, plan));
  const live = included.filter((f) => f.status === "live").length;
  const h = holdersOf(catalog, plan.id);
  const relevant = limitsFor(plan, catalog);
  const prefix = plan.pricePrefix ? `${plan.pricePrefix} ` : "";
  return (
    <tr onClick={onOpen} className="cursor-pointer align-top transition-colors hover:bg-brand-50/40">
      <td className="px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-ink">{plan.name}</span>
          {plan.isFree && <Pill tone="gray">Free</Pill>}
        </div>
        <p className="mt-0.5 font-mono text-[11.5px] text-ink-faint">
          {plan.key} · rank {plan.rank} · order {plan.sortOrder}
        </p>
      </td>
      {(["NGN", "USD"] as const).map((currency) => {
        const year = priceOf(catalog, plan.id, currency);
        const quarter = priceOf(catalog, plan.id, currency, "quarter");
        return (
          <td key={currency} className="tnum whitespace-nowrap px-3 py-3 font-semibold text-ink">
            {plan.isFree ? "Free" : year === null ? <span className="text-danger-deep">Not set</span> : `${prefix}${money(year, currency)} / year`}
            {!plan.isFree && quarter !== null && (
              <span className="block text-[12.5px] font-normal text-ink-soft">
                {prefix}
                {money(quarter, currency)} / 3 months
              </span>
            )}
          </td>
        );
      })}
      <td className="tnum px-3 py-3 text-ink-soft">
        {included.length} <span className="text-ink-faint">({live} live)</span>
      </td>
      <td className="px-3 py-3 text-[12.5px] text-ink-soft">
        {relevant.map((k) => {
          const v = limitOf(catalog, plan.id, k);
          return (
            <div key={k} className="whitespace-nowrap">
              {LIMIT_LABELS[k].name}: <span className="tnum font-semibold text-ink">{v === undefined ? "—" : v === null ? "Unlimited" : v}</span>
            </div>
          );
        })}
      </td>
      <td className="tnum px-3 py-3 text-ink-soft">
        {formatNumber(h.active)}
        {h.scheduled > 0 && <span className="text-ink-faint"> +{formatNumber(h.scheduled)} next</span>}
      </td>
      <td className="px-3 py-3">{plan.visible ? <Pill tone="green" dot>Shown</Pill> : <Pill tone="gray" dot>Hidden</Pill>}</td>
    </tr>
  );
}

/** The limits that matter for a plan: its side's, the AI reading limit, and any it already has a number for */
const limitsFor = (plan: PlanRow, catalog: Catalog): LimitKey[] =>
  LIMIT_KEYS.filter((k) => {
    const row = catalog.limits.find((l) => l.key === k);
    return row?.audience === plan.audience || row?.audience === "any" || k === ALWAYS_ON_LIMIT || limitOf(catalog, plan.id, k) !== undefined;
  });

// ---------------------------------------------------------------- drawer

function PlanDrawer({ plan, catalog, access, onClose }: { plan: PlanRow; catalog: Catalog; access: MembershipAccess; onClose: () => void }) {
  const h = holdersOf(catalog, plan.id);
  return (
    <Drawer
      open
      onClose={onClose}
      width="max-w-[640px]"
      title={plan.name}
      subtitle={
        <span className="inline-flex flex-wrap items-center gap-2">
          <span className="font-mono">{plan.key}</span> · {AUDIENCE_LABEL[plan.audience]} plan · <Users size={12} className="inline" /> {holdersText(h.active)} now
          {h.scheduled > 0 && `, ${formatNumber(h.scheduled)} starting later`}
        </span>
      }
    >
      <div className="space-y-8">
        {!access.finance && (
          <Notice tone="info">
            {access.limits ? "You can change this plan's limit numbers. Prices, features and plan details need the Finance section." : "View only. Changes need the Finance section."}
          </Notice>
        )}
        <DetailsSection plan={plan} canEdit={access.finance} />
        {!plan.isFree && <PricesSection plan={plan} catalog={catalog} canEdit={access.finance} />}
        <FeaturesSection plan={plan} catalog={catalog} canEdit={access.finance} />
        <LimitsSection plan={plan} catalog={catalog} canEdit={access.limits} />
        {access.finance && <DeleteSection plan={plan} catalog={catalog} onDeleted={onClose} />}
      </div>
    </Drawer>
  );
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-3">
      <h3 className="text-[15px] font-bold text-ink">{title}</h3>
      {hint && <p className="mt-0.5 text-[12.5px] text-ink-soft">{hint}</p>}
    </div>
  );
}

type Details = { name: string; description: string; rank: string; pricePrefix: string; visible: boolean; quarterOnRequest: boolean; sortOrder: string };
const detailsOf = (p: PlanRow): Details => ({ name: p.name, description: p.description ?? "", rank: String(p.rank), pricePrefix: p.pricePrefix ?? "", visible: p.visible, quarterOnRequest: !!p.quarterOnRequest, sortOrder: String(p.sortOrder) });

function DetailsSection({ plan, canEdit }: { plan: PlanRow; canEdit: boolean }) {
  const [d, setD] = useState<Details>(() => detailsOf(plan));
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [save, { isLoading }] = useUpdatePlanMutation();
  useEffect(() => setD(detailsOf(plan)), [plan]);

  const rank = Number(d.rank);
  const sort = Number(d.sortOrder);
  const valid = d.name.trim().length > 0 && /^\d+$/.test(d.rank) && rank <= 100 && /^\d+$/.test(d.sortOrder) && sort <= 1000 && d.pricePrefix.length <= 12;
  const patch = useMemo(() => {
    const out: Record<string, unknown> = {};
    if (d.name.trim() !== plan.name) out.name = d.name.trim();
    if ((d.description.trim() || null) !== (plan.description ?? null)) out.description = d.description.trim() || null;
    if (rank !== plan.rank) out.rank = rank;
    if ((d.pricePrefix.trim() || null) !== (plan.pricePrefix ?? null)) out.pricePrefix = d.pricePrefix.trim() || null;
    if (d.visible !== plan.visible) out.visible = d.visible;
    if (d.quarterOnRequest !== !!plan.quarterOnRequest) out.quarterOnRequest = d.quarterOnRequest;
    if (sort !== plan.sortOrder) out.sortOrder = sort;
    return out;
  }, [d, plan, rank, sort]);
  const changed = Object.keys(patch);

  return (
    <section>
      <SectionTitle title="Details" hint="Name and description show on the pricing page. A higher rank is an upgrade; order sets where it sits on the page." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="plan-name" className="sm:col-span-2">
          <input id="plan-name" className={inputCls} value={d.name} maxLength={80} disabled={!canEdit} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Field>
        <Field label="Description" htmlFor="plan-desc" className="sm:col-span-2">
          <textarea id="plan-desc" className={textareaCls} rows={3} maxLength={2000} value={d.description} disabled={!canEdit} onChange={(e) => setD({ ...d, description: e.target.value })} />
        </Field>
        <Field label="Rank" hint={plan.isFree ? "0 for the free plan" : "Higher = upgrade"} htmlFor="plan-rank">
          <input id="plan-rank" className={`${inputCls} tnum`} inputMode="numeric" value={d.rank} disabled={!canEdit} onChange={(e) => setD({ ...d, rank: e.target.value })} />
        </Field>
        <Field label="Order on the page" hint="Smaller shows first" htmlFor="plan-sort">
          <input id="plan-sort" className={`${inputCls} tnum`} inputMode="numeric" value={d.sortOrder} disabled={!canEdit} onChange={(e) => setD({ ...d, sortOrder: e.target.value })} />
        </Field>
        <Field label="Price label" hint={'e.g. "from" (Trade House)'} htmlFor="plan-prefix">
          <input id="plan-prefix" className={inputCls} maxLength={12} value={d.pricePrefix} disabled={!canEdit} onChange={(e) => setD({ ...d, pricePrefix: e.target.value })} />
        </Field>
        <div className="sm:col-span-2">
          <Switch
            checked={d.visible}
            disabled={!canEdit}
            onChange={(v) => setD({ ...d, visible: v })}
            label={
              <span className="inline-flex items-center gap-1.5">
                {d.visible ? <Eye size={14} /> : <EyeOff size={14} />} Shown on the pricing page
              </span>
            }
            hint="A hidden plan can't be bought or renewed. Members who hold it keep it until it ends."
          />
        </div>
        {!plan.isFree && (
          <div className="sm:col-span-2">
            <Switch
              checked={d.quarterOnRequest}
              disabled={!canEdit}
              onChange={(v) => setD({ ...d, quarterOnRequest: v })}
              label="3 months on request only"
              hint="Members see “contact us” instead of the 3-month price and can't pay for it online. You can still grant 3 months after a bank transfer."
            />
          </div>
        )}
      </div>
      {canEdit && (
        <div className="mt-4 flex justify-end gap-2">
          {changed.length > 0 && (
            <Btn variant="ghost" size="sm" onClick={() => setD(detailsOf(plan))}>
              Undo changes
            </Btn>
          )}
          <Btn size="sm" icon={<Pencil size={13} />} disabled={!valid || !changed.length} onClick={() => { setError(null); setConfirming(true); }}>
            Save details
          </Btn>
        </div>
      )}
      <ReasonDialog
        open={confirming}
        title={`Change ${plan.name}?`}
        confirmLabel="Save details"
        loading={isLoading}
        error={error}
        onCancel={() => setConfirming(false)}
        onConfirm={async (reason) => {
          try {
            await save({ id: plan.id, patch, reason }).unwrap();
            toast.success(`${plan.name} saved`);
            setConfirming(false);
          } catch (err) {
            setError(messageOf(err));
          }
        }}
      >
        <ul className="list-disc space-y-0.5 pl-5">
          {changed.map((k) => (
            <li key={k}>
              {k === "visible" ? (patch.visible ? "Show it on the pricing page" : "Hide it from the pricing page (holders keep it until it ends)") : k === "quarterOnRequest" ? (patch.quarterOnRequest ? "3 months on request only: hide its price and stop online sales" : "Show and sell the 3-month price online") : `${k}: ${String(patch[k] ?? "(empty)")}`}
            </li>
          ))}
        </ul>
      </ReasonDialog>
    </section>
  );
}

type PriceKey = `${"NGN" | "USD"}-${PricePeriod}`;
const PRICE_SLOTS: { key: PriceKey; currency: "NGN" | "USD"; period: PricePeriod; label: string }[] = [
  { key: "NGN-year", currency: "NGN", period: "year", label: "NGN a year (₦)" },
  { key: "USD-year", currency: "USD", period: "year", label: "USD a year (US$)" },
  { key: "NGN-quarter", currency: "NGN", period: "quarter", label: "NGN for 3 months (₦)" },
  { key: "USD-quarter", currency: "USD", period: "quarter", label: "USD for 3 months (US$)" },
  { key: "NGN-month", currency: "NGN", period: "month", label: "NGN a month (₦)" },
  { key: "USD-month", currency: "USD", period: "month", label: "USD a month (US$)" },
];

function PricesSection({ plan, catalog, canEdit }: { plan: PlanRow; catalog: Catalog; canEdit: boolean }) {
  const current = useMemo(() => {
    const out = {} as Record<PriceKey, number | null>;
    for (const s of PRICE_SLOTS) out[s.key] = priceOf(catalog, plan.id, s.currency, s.period);
    return out;
  }, [catalog, plan.id]);
  const initial = () => Object.fromEntries(PRICE_SLOTS.map((s) => [s.key, current[s.key] === null ? "" : String(current[s.key])])) as Record<PriceKey, string>;
  const [draft, setDraft] = useState<Record<PriceKey, string>>(initial);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [save, { isLoading }] = useSetPlanPricesMutation();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setDraft(initial()), [current]);

  const parsed = PRICE_SLOTS.map((s) => ({ ...s, raw: draft[s.key], value: draft[s.key].trim() === "" ? null : parseAmount(draft[s.key]) }));
  const problemOf = (p: (typeof parsed)[number]) =>
    p.raw.trim() === "" ? null : p.value === null ? "A number, up to 2 decimals" : p.period === "quarter" && p.value === 0 ? "More than 0, or leave it empty to stop selling 3 months" : null;
  const invalid = parsed.some((p) => problemOf(p) !== null);
  // Clearing a 3-month price takes it off sale. Clearing any other box is not a change: those prices can only be changed
  const changes = parsed.filter((p) => p.value !== current[p.key] && (p.value !== null || p.period === "quarter"));
  const valueOf = (key: PriceKey) => parsed.find((p) => p.key === key)?.value ?? null;
  const noSaving = (["NGN", "USD"] as const).filter((c) => yearNotCheaper(valueOf(`${c}-year`) ?? current[`${c}-year`], valueOf(`${c}-quarter`)));

  return (
    <section>
      <SectionTitle title="Prices" hint="VAT is added on top at checkout for Nigeria when VAT is on. Applies to new checkouts only; open checkouts keep the price they showed." />
      <div className="grid gap-4 sm:grid-cols-2">
        {parsed.map((p) => {
          const month = p.period === "month";
          return (
            <Field
              key={p.key}
              label={
                <span className={month ? "text-ink-soft" : undefined}>
                  {p.label} {month && <span className="font-normal text-ink-faint">· not sold until auto-renew (Phase 3)</span>}
                </span>
              }
              htmlFor={`price-${p.key}`}
              error={problemOf(p)}
              hint={p.period === "quarter" ? "Empty = not sold for 3 months" : undefined}
            >
              <input
                id={`price-${p.key}`}
                className={`${inputCls} tnum ${month ? "bg-paper text-ink-soft" : ""}`}
                inputMode="decimal"
                placeholder="Not set"
                value={p.raw}
                disabled={!canEdit}
                onChange={(e) => setDraft({ ...draft, [p.key]: e.target.value })}
              />
              {p.value !== null && <p className="mt-1 text-[12px] text-ink-faint">{money(p.value, p.currency)}</p>}
            </Field>
          );
        })}
      </div>
      {noSaving.length > 0 && (
        <div className="mt-3">
          <Notice>Four 3-month payments in {noSaving.join(" and ")} cost the same as a year or less, so nobody saves by paying yearly. You can still save.</Notice>
        </div>
      )}
      {canEdit && (
        <div className="mt-4 flex justify-end">
          <Btn size="sm" disabled={invalid || !changes.length} onClick={() => { setError(null); setConfirming(true); }}>
            Save prices
          </Btn>
        </div>
      )}
      <ReasonDialog
        open={confirming}
        title={`Change the prices of ${plan.name}?`}
        confirmLabel="Save prices"
        loading={isLoading}
        error={error}
        onCancel={() => setConfirming(false)}
        onConfirm={async (reason) => {
          try {
            await save({ id: plan.id, prices: changes.map((c) => ({ currency: c.currency, period: c.period, amount: c.value })), reason }).unwrap();
            toast.success(`Prices of ${plan.name} saved. New checkouts use them within a minute.`);
            setConfirming(false);
          } catch (err) {
            setError(messageOf(err));
          }
        }}
      >
        <ul className="space-y-1">
          {changes.map((c) => (
            <li key={c.key} className="tnum">
              {c.label}: <span className="line-through">{current[c.key] === null ? "not set" : money(current[c.key], c.currency)}</span> → <strong className="text-ink">{c.value === null ? "not sold" : money(c.value, c.currency)}</strong>
            </li>
          ))}
        </ul>
        <p className="mt-2">Members who already paid keep their price until their plan ends.</p>
      </ReasonDialog>
    </section>
  );
}

function FeaturesSection({ plan, catalog, canEdit }: { plan: PlanRow; catalog: Catalog; canEdit: boolean }) {
  const features = [...catalog.features].sort((a, b) => a.sortOrder - b.sortOrder);
  const tickedNow = useMemo(() => new Set(catalog.planFeatures.filter((pf) => pf.planId === plan.id).map((pf) => pf.featureId)), [catalog.planFeatures, plan.id]);
  const [ticked, setTicked] = useState<Set<string>>(tickedNow);
  const [affected, setAffected] = useState<number | null>(null);
  const [moved, setMoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [getHolders, { isFetching: counting }] = useLazyGetPlanHoldersQuery();
  const [save, { isLoading }] = useSetPlanFeaturesMutation();
  useEffect(() => setTicked(new Set(tickedNow)), [tickedNow]);

  const added = features.filter((f) => !f.limitKey && ticked.has(f.id) && !tickedNow.has(f.id));
  const removed = features.filter((f) => !f.limitKey && !ticked.has(f.id) && tickedNow.has(f.id));
  const dirty = added.length + removed.length > 0;

  const toggle = (f: FeatureRow) => {
    const next = new Set(ticked);
    if (next.has(f.id)) next.delete(f.id);
    else next.add(f.id);
    setTicked(next);
  };

  /** Ask the server how many hold the plan right now; that number is what we confirm */
  const start = async () => {
    setError(null);
    setMoved(false);
    try {
      const h = await getHolders(plan.id).unwrap();
      setAffected(holderCount(h));
    } catch (err) {
      toast.error(messageOf(err, "Couldn't count the members on this plan. Try again."));
    }
  };

  return (
    <section>
      <SectionTitle title="Features" hint="Changes apply to every member on this plan straight away. Coming-soon features show on the pricing page but grant nothing until made live." />
      <ul className="divide-y divide-rule rounded-xl ring-1 ring-inset ring-rule">
        {features.map((f) => {
          const derived = !!f.limitKey;
          const on = derived ? planIncludes(catalog, f, plan) : ticked.has(f.id);
          return (
            <li key={f.id} className="flex items-start gap-3 px-3.5 py-2.5">
              <input
                type="checkbox"
                id={`pf-${f.id}`}
                checked={on}
                disabled={derived || !canEdit}
                onChange={() => toggle(f)}
                className="mt-1 h-4 w-4 cursor-pointer accent-brand-900 disabled:cursor-not-allowed"
              />
              <label htmlFor={`pf-${f.id}`} className="min-w-0 flex-1 cursor-pointer">
                <span className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold text-ink">
                  {f.name}
                  {f.status === "live" ? <Pill tone="green">Live</Pill> : <Pill tone="orange">Coming soon</Pill>}
                  {derived && (
                    <span className="inline-flex items-center gap-1 text-[11.5px] font-normal text-ink-faint">
                      <Lock size={11} /> follows the {LIMIT_LABELS[f.limitKey as LimitKey]?.name.toLowerCase() ?? f.limitKey} limit
                    </span>
                  )}
                </span>
                {f.description && <span className="mt-0.5 block text-[12.5px] text-ink-soft">{f.description}</span>}
              </label>
            </li>
          );
        })}
      </ul>
      {canEdit && (
        <div className="mt-4 flex justify-end gap-2">
          {dirty && (
            <Btn variant="ghost" size="sm" onClick={() => setTicked(new Set(tickedNow))}>
              Undo changes
            </Btn>
          )}
          <Btn size="sm" disabled={!dirty} loading={counting} onClick={start}>
            Save features
          </Btn>
        </div>
      )}
      <ReasonDialog
        open={affected !== null}
        title={`Change the features of ${plan.name}?`}
        confirmLabel={`Apply to ${holdersText(affected ?? 0)}`}
        danger={(affected ?? 0) > 0}
        loading={isLoading}
        error={error}
        onCancel={() => setAffected(null)}
        onConfirm={async (reason) => {
          if (affected === null) return;
          try {
            const r = await save({ id: plan.id, featureIds: [...ticked].filter((id) => !catalog.features.find((f) => f.id === id)?.limitKey), expectAffected: affected, reason }).unwrap();
            toast.success(`Features of ${plan.name} saved. ${holdersText(r.affected)} affected.`);
            setAffected(null);
          } catch (err) {
            if (codeOf(err) === "CONFIRM_AFFECTED") {
              const n = Number(failureOf(err)?.data?.data?.affected ?? 0);
              setAffected(n);
              setMoved(true);
              setError(null);
            } else setError(messageOf(err));
          }
        }}
      >
        <Notice tone={(affected ?? 0) > 0 ? "attention" : "info"}>
          <strong>{holdersText(affected ?? 0)}</strong> {affected === 1 ? "holds" : "hold"} this plan now or from a renewal. They get the new feature set at once.
          {moved && <span className="mt-1 block font-semibold">The number changed while you were deciding. Check it and save again.</span>}
        </Notice>
        <ul className="mt-3 space-y-0.5">
          {added.map((f) => (
            <li key={f.id} className="text-brand-950">+ {f.name}</li>
          ))}
          {removed.map((f) => (
            <li key={f.id} className="text-danger-deep">− {f.name}</li>
          ))}
        </ul>
      </ReasonDialog>
    </section>
  );
}

type LimitDraft = Record<LimitKey, { unlimited: boolean; value: string }>;

function LimitsSection({ plan, catalog, canEdit }: { plan: PlanRow; catalog: Catalog; canEdit: boolean }) {
  const keys = limitsFor(plan, catalog);
  const initial = useMemo(() => {
    const out = {} as LimitDraft;
    for (const k of LIMIT_KEYS) {
      const v = limitOf(catalog, plan.id, k);
      out[k] = { unlimited: v === null, value: v === null || v === undefined ? "" : String(v) };
    }
    return out;
  }, [catalog, plan.id]);
  const [draft, setDraft] = useState<LimitDraft>(initial);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [save, { isLoading }] = useSetPlanLimitsMutation();
  useEffect(() => setDraft(initial), [initial]);

  const valueOf = (k: LimitKey): number | null | undefined => {
    const d = draft[k];
    if (d.unlimited) return null;
    if (!/^\d+$/.test(d.value.trim())) return undefined;
    const n = Number(d.value);
    return n <= 1_000_000 ? n : undefined;
  };
  const invalid = keys.some((k) => !draft[k].unlimited && draft[k].value.trim() !== "" && valueOf(k) === undefined);
  const changes = keys.filter((k) => {
    const v = valueOf(k);
    return v !== undefined && v !== limitOf(catalog, plan.id, k);
  });

  return (
    <section>
      <SectionTitle title="Limits" hint="The numbers members on this plan get. A limit only refuses anyone once it is switched on (Limits & switches tab)." />
      <div className="space-y-3">
        {keys.map((k) => {
          const d = draft[k];
          const meta = LIMIT_LABELS[k];
          const row = catalog.limits.find((l) => l.key === k);
          const bad = !d.unlimited && d.value.trim() !== "" && valueOf(k) === undefined;
          return (
            <div key={k} className="rounded-xl px-3.5 py-3 ring-1 ring-inset ring-rule">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold text-ink">
                    {meta.name} <span className="font-normal text-ink-faint">{meta.unit}</span>
                    {k === ALWAYS_ON_LIMIT ? <Pill tone="green">Always on</Pill> : row?.enabled ? <Pill tone="green">Switched on</Pill> : <Pill tone="gray">Off</Pill>}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-soft">
                    <input
                      type="checkbox"
                      checked={d.unlimited}
                      disabled={!canEdit}
                      onChange={(e) => setDraft({ ...draft, [k]: { ...d, unlimited: e.target.checked } })}
                      className="h-4 w-4 accent-brand-900"
                    />
                    Unlimited
                  </label>
                  <input
                    aria-label={`${meta.name} number`}
                    className={`${inputCls} tnum h-9 w-24 ${bad ? "ring-danger" : ""}`}
                    inputMode="numeric"
                    disabled={!canEdit || d.unlimited}
                    value={d.unlimited ? "" : d.value}
                    placeholder={d.unlimited ? "∞" : "Not set"}
                    onChange={(e) => setDraft({ ...draft, [k]: { ...d, value: e.target.value } })}
                  />
                </div>
              </div>
              {bad && <p className="mt-1 text-[12.5px] text-danger-deep">A whole number from 0 to 1,000,000</p>}
            </div>
          );
        })}
      </div>
      {canEdit && (
        <div className="mt-4 flex justify-end">
          <Btn size="sm" disabled={invalid || !changes.length} onClick={() => { setError(null); setConfirming(true); }}>
            Save limits
          </Btn>
        </div>
      )}
      <ReasonDialog
        open={confirming}
        title={`Change the limits of ${plan.name}?`}
        confirmLabel="Save limits"
        loading={isLoading}
        error={error}
        onCancel={() => setConfirming(false)}
        onConfirm={async (reason) => {
          try {
            const limits = Object.fromEntries(changes.map((k) => [k, valueOf(k) as number | null]));
            await save({ id: plan.id, limits, reason }).unwrap();
            toast.success(`Limits of ${plan.name} saved`);
            setConfirming(false);
          } catch (err) {
            setError(messageOf(err));
          }
        }}
      >
        <ul className="space-y-1">
          {changes.map((k) => {
            const before = limitOf(catalog, plan.id, k);
            const after = valueOf(k);
            const show = (v: number | null | undefined) => (v === undefined ? "not set" : v === null ? "unlimited" : String(v));
            return (
              <li key={k} className="tnum">
                {LIMIT_LABELS[k].name}: <span className="line-through">{show(before)}</span> → <strong className="text-ink">{show(after)}</strong>
              </li>
            );
          })}
        </ul>
        <p className="mt-2">A new number applies at once, including to this month's count.</p>
      </ReasonDialog>
    </section>
  );
}

function DeleteSection({ plan, catalog, onDeleted }: { plan: PlanRow; catalog: Catalog; onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remove, { isLoading }] = useDeletePlanMutation();
  const held = holderCount(holdersOf(catalog, plan.id)) > 0;
  return (
    <section className="border-t border-rule pt-5">
      <SectionTitle title="Delete plan" hint="Only a plan nobody has ever held or started paying for can be deleted. Otherwise hide it." />
      <Btn variant="danger" size="sm" icon={<Trash2 size={13} />} disabled={held} title={held ? "Members hold this plan: hide it instead" : undefined} onClick={() => { setError(null); setConfirming(true); }}>
        Delete {plan.name}
      </Btn>
      {held && <p className="mt-1.5 text-[12.5px] text-ink-soft">Members hold this plan, so it can't be deleted. Switch off "Shown on the pricing page" instead.</p>}
      <ReasonDialog
        open={confirming}
        title={`Delete ${plan.name}?`}
        confirmLabel="Delete plan"
        danger
        loading={isLoading}
        error={error}
        onCancel={() => setConfirming(false)}
        onConfirm={async (reason) => {
          try {
            await remove({ id: plan.id, reason }).unwrap();
            toast.success(`${plan.name} deleted`);
            setConfirming(false);
            onDeleted();
          } catch (err) {
            if (codeOf(err) === "PLAN_IN_USE") {
              const d = failureOf(err)?.data?.data;
              setError(`${messageOf(err)} (${d?.subscriptions ?? 0} plan terms, ${d?.checkouts ?? 0} checkouts)`);
            } else setError(messageOf(err));
          }
        }}
      >
        This can't be undone. Its prices, features and limits go with it.
      </ReasonDialog>
    </section>
  );
}

// ---------------------------------------------------------------- create

const KEY_RE = /^[a-z][a-z0-9_]{1,39}$/;

function CreatePlanDialog({ open, catalog, onClose, onCreated }: { open: boolean; catalog: Catalog; onClose: () => void; onCreated: (id: string) => void }) {
  const blank = { key: "", audience: "seller" as Audience, name: "", description: "", isFree: false, rank: "1", pricePrefix: "", visible: false, sortOrder: "10" };
  const [f, setF] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const [create, { isLoading }] = useCreatePlanMutation();
  useEffect(() => {
    if (open) {
      setF(blank);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const keyTaken = catalog.plans.some((p) => p.key === f.key.trim());
  const freeTaken = f.isFree && catalog.plans.some((p) => p.isFree && p.audience === f.audience);
  const valid = KEY_RE.test(f.key.trim()) && !keyTaken && !freeTaken && f.name.trim().length > 0 && /^\d+$/.test(f.rank) && Number(f.rank) <= 100 && /^\d+$/.test(f.sortOrder) && Number(f.sortOrder) <= 1000;

  return (
    <ReasonDialog
      open={open}
      title="New plan"
      subtitle="Starts hidden by default: set its prices, features and limits, then show it."
      confirmLabel="Create plan"
      width="max-w-xl"
      loading={isLoading}
      error={error}
      canConfirm={valid}
      onCancel={onClose}
      onConfirm={async (reason) => {
        try {
          const plan = await create({
            key: f.key.trim(),
            audience: f.audience,
            name: f.name.trim(),
            description: f.description.trim() || null,
            isFree: f.isFree,
            rank: Number(f.rank),
            pricePrefix: f.pricePrefix.trim() || null,
            visible: f.visible,
            sortOrder: Number(f.sortOrder),
            reason,
          }).unwrap();
          toast.success(`${plan.name} created`);
          onClose();
          onCreated(plan.id);
        } catch (err) {
          setError(messageOf(err));
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Key" hint="Lower case, digits and _; can't be changed later" htmlFor="np-key" error={keyTaken ? "A plan with that key already exists" : f.key && !KEY_RE.test(f.key.trim()) ? "Start with a letter; a–z, 0–9 and _ only (2–40)" : null}>
          <input id="np-key" className={`${inputCls} font-mono`} value={f.key} maxLength={40} onChange={(e) => setF({ ...f, key: e.target.value.toLowerCase() })} placeholder="e.g. export_plus" />
        </Field>
        <Field label="For" htmlFor="np-aud">
          <select id="np-aud" className={inputCls} value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value as Audience })}>
            <option value="seller">Sellers</option>
            <option value="buyer">Buyers</option>
          </select>
        </Field>
        <Field label="Name" htmlFor="np-name" className="sm:col-span-2">
          <input id="np-name" className={inputCls} value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Description" htmlFor="np-desc" className="sm:col-span-2">
          <textarea id="np-desc" className={textareaCls} rows={2} maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <Field label="Rank" hint="Higher = upgrade" htmlFor="np-rank">
          <input id="np-rank" className={`${inputCls} tnum`} inputMode="numeric" value={f.rank} onChange={(e) => setF({ ...f, rank: e.target.value })} />
        </Field>
        <Field label="Order on the page" htmlFor="np-sort">
          <input id="np-sort" className={`${inputCls} tnum`} inputMode="numeric" value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: e.target.value })} />
        </Field>
        <Field label="Price label" hint={'Optional, e.g. "from"'} htmlFor="np-prefix">
          <input id="np-prefix" className={inputCls} maxLength={12} value={f.pricePrefix} onChange={(e) => setF({ ...f, pricePrefix: e.target.value })} />
        </Field>
        <div className="space-y-3 sm:col-span-2">
          <Switch checked={f.isFree} onChange={(v) => setF({ ...f, isFree: v, rank: v ? "0" : f.rank })} label="Free plan" hint={freeTaken ? "This audience already has a free plan." : "Each audience has exactly one free plan."} />
          <Switch checked={f.visible} onChange={(v) => setF({ ...f, visible: v })} label="Shown on the pricing page" />
        </div>
      </div>
    </ReasonDialog>
  );
}
