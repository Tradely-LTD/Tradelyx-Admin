import { useEffect, useMemo, useRef, useState } from "react";
import { Lock, Plus } from "lucide-react";
import { toast } from "react-toastify";

import { Btn, Card, Drawer, Pill, formatNumber } from "@/common/ui/kit";
import type { MembershipAccess } from "./access";
import { codeOf, failureOf, messageOf } from "./format";
import { AUDIENCE_LABEL, LIMIT_LABELS, type LimitKey } from "./labels";
import { type Catalog, type FeatureRow, type PlanRow, useCreateFeatureMutation, useLazyGetPlanHoldersQuery, useSetPlanFeaturesMutation, useUpdateFeatureMutation } from "./pricing-api";
import { holderCount, holdersOf, planIncludes, sortPlans } from "./catalog";
import { Field, Notice, ReasonDialog, inputCls, textareaCls } from "./ui";

/**
 * Features tab (criteria 6, 7, 10): the named switches plans include. A
 * coming-soon feature shows on the pricing page but grants nothing; making
 * it live grants it to every holder of a plan that includes it, so the save
 * says how many members that is. Features tied to a limit (unlimited_*, AI
 * readings) follow the plans' limit numbers and are read-only here.
 */

const members = (n: number) => `${formatNumber(n)} member${n === 1 ? "" : "s"}`;

/** Members on the plans that include a feature: who a status change touches */
const affectedBy = (c: Catalog, f: FeatureRow) => c.plans.filter((p) => planIncludes(c, f, p)).reduce((n, p) => n + holderCount(holdersOf(c, p.id)), 0);

export default function FeaturesTab({ catalog, access }: { catalog: Catalog; access: MembershipAccess }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const features = [...catalog.features].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  const plans = sortPlans(catalog.plans);
  const open = catalog.features.find((f) => f.id === openId) ?? null;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[13px] text-ink-soft">Feature changes apply to every member on the plan at once. Coming-soon features are shown but never granted.</p>
        {access.finance && (
          <Btn icon={<Plus size={15} />} onClick={() => setCreating(true)}>
            New feature
          </Btn>
        )}
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-rule bg-paper text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                <th className="px-5 py-3">Feature</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Included in</th>
                <th className="px-3 py-3">Members with it</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {features.map((f) => {
                const inPlans = plans.filter((p) => planIncludes(catalog, f, p));
                return (
                  <tr key={f.id} onClick={() => setOpenId(f.id)} className="cursor-pointer align-top transition-colors hover:bg-brand-50/40">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-ink">{f.name}</p>
                      <p className="font-mono text-[11.5px] text-ink-faint">{f.key}</p>
                      {f.limitKey && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] text-ink-faint">
                          <Lock size={11} /> follows the {LIMIT_LABELS[f.limitKey as LimitKey]?.name.toLowerCase() ?? f.limitKey} limit
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3">{f.status === "live" ? <Pill tone="green" dot>Live</Pill> : <Pill tone="orange" dot>Coming soon</Pill>}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {inPlans.length ? inPlans.map((p) => <Pill key={p.id} tone="gray">{p.name}</Pill>) : <span className="text-ink-faint">No plan</span>}
                      </div>
                    </td>
                    <td className="tnum px-3 py-3 text-ink-soft">{f.status === "live" ? formatNumber(affectedBy(catalog, f)) : <span className="text-ink-faint">none (coming soon)</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      {open && <FeatureDrawer feature={open} catalog={catalog} canEdit={access.finance} onClose={() => setOpenId(null)} />}
      <CreateFeatureDialog open={creating} catalog={catalog} onClose={() => setCreating(false)} />
    </>
  );
}

type Draft = { name: string; description: string; status: "live" | "coming_soon"; sortOrder: string };
const draftOf = (f: FeatureRow): Draft => ({ name: f.name, description: f.description ?? "", status: f.status, sortOrder: String(f.sortOrder) });

function FeatureDrawer({ feature, catalog, canEdit, onClose }: { feature: FeatureRow; catalog: Catalog; canEdit: boolean; onClose: () => void }) {
  const [d, setD] = useState<Draft>(() => draftOf(feature));
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [save, { isLoading }] = useUpdateFeatureMutation();
  useEffect(() => setD(draftOf(feature)), [feature]);

  const sort = Number(d.sortOrder);
  const valid = d.name.trim().length > 0 && /^\d+$/.test(d.sortOrder) && sort <= 1000;
  const patch: Record<string, unknown> = {};
  if (d.name.trim() !== feature.name) patch.name = d.name.trim();
  if ((d.description.trim() || null) !== (feature.description ?? null)) patch.description = d.description.trim() || null;
  if (d.status !== feature.status) patch.status = d.status;
  if (sort !== feature.sortOrder) patch.sortOrder = sort;
  const changed = Object.keys(patch);
  const affected = affectedBy(catalog, feature);
  const statusChange = d.status !== feature.status;

  return (
    <Drawer open onClose={onClose} title={feature.name} subtitle={<span className="font-mono">{feature.key}</span>} width="max-w-[600px]">
      <div className="space-y-8">
        <section className="space-y-4">
          <Field label="Display name" htmlFor="f-name">
            <input id="f-name" className={inputCls} maxLength={80} value={d.name} disabled={!canEdit} onChange={(e) => setD({ ...d, name: e.target.value })} />
          </Field>
          <Field label="Description" hint="Shown under the name on the pricing page" htmlFor="f-desc">
            <textarea id="f-desc" className={textareaCls} rows={3} maxLength={2000} value={d.description} disabled={!canEdit} onChange={(e) => setD({ ...d, description: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status" htmlFor="f-status">
              <select id="f-status" className={inputCls} value={d.status} disabled={!canEdit} onChange={(e) => setD({ ...d, status: e.target.value as Draft["status"] })}>
                <option value="coming_soon">Coming soon (shown, grants nothing)</option>
                <option value="live">Live (granted to holders)</option>
              </select>
            </Field>
            <Field label="Order" hint="Smaller shows first" htmlFor="f-sort">
              <input id="f-sort" className={`${inputCls} tnum`} inputMode="numeric" value={d.sortOrder} disabled={!canEdit} onChange={(e) => setD({ ...d, sortOrder: e.target.value })} />
            </Field>
          </div>
          {statusChange && (
            <Notice>
              {d.status === "live" ? "Making this live grants it" : "Making this coming soon takes it away from"} {members(affected)} on {catalog.plans.filter((p) => planIncludes(catalog, feature, p)).length} plan(s), straight away.
            </Notice>
          )}
          {canEdit && (
            <div className="flex justify-end">
              <Btn size="sm" disabled={!valid || !changed.length} onClick={() => { setError(null); setConfirming(true); }}>
                Save feature
              </Btn>
            </div>
          )}
        </section>
        <PlanInclusion feature={feature} catalog={catalog} canEdit={canEdit} />
      </div>
      <ReasonDialog
        open={confirming}
        title={`Change ${feature.name}?`}
        confirmLabel={statusChange ? `Save and apply to ${members(affected)}` : "Save feature"}
        danger={statusChange && affected > 0}
        loading={isLoading}
        error={error}
        onCancel={() => setConfirming(false)}
        onConfirm={async (reason) => {
          try {
            await save({ id: feature.id, patch, reason }).unwrap();
            toast.success(`${d.name.trim()} saved`);
            setConfirming(false);
          } catch (err) {
            setError(messageOf(err));
          }
        }}
      >
        {statusChange ? (
          <Notice tone={affected > 0 ? "attention" : "info"}>
            <strong>{members(affected)}</strong> {d.status === "live" ? "get this feature" : "lose this feature"} at once. Badges are refreshed for them.
          </Notice>
        ) : (
          <p>Changes {changed.join(", ")}.</p>
        )}
      </ReasonDialog>
    </Drawer>
  );
}

/**
 * Which plans include this feature. Each plan's feature set is saved on its
 * own, with that plan's member count confirmed (CONFIRM_AFFECTED).
 */
function PlanInclusion({ feature, catalog, canEdit }: { feature: FeatureRow; catalog: Catalog; canEdit: boolean }) {
  const plans = sortPlans(catalog.plans);
  const derived = !!feature.limitKey;
  const now = useMemo(() => new Set(plans.filter((p) => planIncludes(catalog, feature, p)).map((p) => p.id)), [plans, catalog, feature]);
  const [ticked, setTicked] = useState<Set<string>>(now);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [moved, setMoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [getHolders, { isFetching: counting }] = useLazyGetPlanHoldersQuery();
  const [savePlan] = useSetPlanFeaturesMutation();
  // Follow the saved state, except while a save is being confirmed: a plan
  // saved part-way through refreshes the catalogue, and the ticks for the
  // plans still to save must survive that
  const confirmingRef = useRef(false);
  confirmingRef.current = counts !== null;
  useEffect(() => {
    if (!confirmingRef.current) setTicked(new Set(now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, feature.id]);

  const changedPlans = plans.filter((p) => ticked.has(p.id) !== now.has(p.id));
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 0;

  const start = async () => {
    setError(null);
    setMoved(false);
    try {
      const out: Record<string, number> = {};
      for (const p of changedPlans) out[p.id] = holderCount(await getHolders(p.id).unwrap());
      setCounts(out);
    } catch (err) {
      toast.error(messageOf(err, "Couldn't count the members on these plans. Try again."));
    }
  };

  /** The plan's hand-ticked features with this one added or removed */
  const featureIdsFor = (p: PlanRow) => {
    const ids = new Set(catalog.planFeatures.filter((pf) => pf.planId === p.id).map((pf) => pf.featureId));
    if (ticked.has(p.id)) ids.add(feature.id);
    else ids.delete(feature.id);
    return [...ids].filter((id) => !catalog.features.find((f) => f.id === id)?.limitKey);
  };

  return (
    <section>
      <h3 className="text-[15px] font-bold text-ink">Plans that include it</h3>
      <p className="mb-3 mt-0.5 text-[12.5px] text-ink-soft">
        {derived ? "Included automatically when a plan's limit beats its free plan's. Change the plan's limit numbers to change this." : "Ticking a plan gives this feature to everyone on it at once (when live)."}
      </p>
      <ul className="divide-y divide-rule rounded-xl ring-1 ring-inset ring-rule">
        {plans.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-3.5 py-2.5">
            <input
              id={`fi-${p.id}`}
              type="checkbox"
              checked={ticked.has(p.id)}
              disabled={derived || !canEdit}
              onChange={() => {
                const next = new Set(ticked);
                if (next.has(p.id)) next.delete(p.id);
                else next.add(p.id);
                setTicked(next);
              }}
              className="h-4 w-4 cursor-pointer accent-brand-900 disabled:cursor-not-allowed"
            />
            <label htmlFor={`fi-${p.id}`} className="flex flex-1 cursor-pointer items-center justify-between gap-3 text-[13.5px]">
              <span className="font-semibold text-ink">
                {p.name} <span className="font-normal text-ink-faint">· {AUDIENCE_LABEL[p.audience]}</span>
              </span>
              <span className="tnum text-[12.5px] text-ink-soft">{members(holderCount(holdersOf(catalog, p.id)))}</span>
            </label>
          </li>
        ))}
      </ul>
      {canEdit && !derived && (
        <div className="mt-4 flex justify-end gap-2">
          {changedPlans.length > 0 && (
            <Btn variant="ghost" size="sm" onClick={() => setTicked(new Set(now))}>
              Undo changes
            </Btn>
          )}
          <Btn size="sm" disabled={!changedPlans.length} loading={counting} onClick={start}>
            Save plans
          </Btn>
        </div>
      )}
      <ReasonDialog
        open={counts !== null}
        title={`Change which plans include ${feature.name}?`}
        confirmLabel={`Apply to ${members(total)}`}
        danger={total > 0 && feature.status === "live"}
        loading={saving}
        error={error}
        onCancel={() => setCounts(null)}
        onConfirm={async (reason) => {
          if (!counts) return;
          setSaving(true);
          setError(null);
          const done: string[] = [];
          try {
            for (const p of changedPlans) {
              await savePlan({ id: p.id, featureIds: featureIdsFor(p), expectAffected: counts[p.id] ?? 0, reason }).unwrap();
              done.push(p.name);
            }
            toast.success(`${feature.name}: ${done.join(", ")} saved`);
            setCounts(null);
          } catch (err) {
            if (codeOf(err) === "CONFIRM_AFFECTED") {
              setMoved(true);
              const failed = changedPlans[done.length];
              if (failed) setCounts({ ...counts, [failed.id]: Number(failureOf(err)?.data?.data?.affected ?? 0) });
            } else setError(`${done.length ? `Saved ${done.join(", ")}. ` : ""}${messageOf(err)}`);
          } finally {
            setSaving(false);
          }
        }}
      >
        {feature.status !== "live" && <p className="mb-2">This feature is coming soon, so nobody gets anything until it is made live.</p>}
        <ul className="space-y-1">
          {changedPlans.map((p) => (
            <li key={p.id}>
              {ticked.has(p.id) ? <span className="text-brand-950">+ {p.name}</span> : <span className="text-danger-deep">− {p.name}</span>} <span className="tnum text-ink-faint">({members(counts?.[p.id] ?? 0)})</span>
            </li>
          ))}
        </ul>
        {moved && <Notice className="mt-3">The number of members changed while you were deciding. Check it and save again.</Notice>}
      </ReasonDialog>
    </section>
  );
}

const KEY_RE = /^[a-z][a-z0-9_]{1,39}$/;

function CreateFeatureDialog({ open, catalog, onClose }: { open: boolean; catalog: Catalog; onClose: () => void }) {
  const blank = { key: "", name: "", description: "", status: "coming_soon" as const, sortOrder: "100" };
  const [f, setF] = useState<{ key: string; name: string; description: string; status: "live" | "coming_soon"; sortOrder: string }>(blank);
  const [error, setError] = useState<string | null>(null);
  const [create, { isLoading }] = useCreateFeatureMutation();
  useEffect(() => {
    if (open) {
      setF(blank);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const taken = catalog.features.some((x) => x.key === f.key.trim());
  const valid = KEY_RE.test(f.key.trim()) && !taken && f.name.trim().length > 0 && /^\d+$/.test(f.sortOrder) && Number(f.sortOrder) <= 1000;
  return (
    <ReasonDialog
      open={open}
      title="New feature"
      subtitle="Add it to plans afterwards, from the feature or from each plan."
      confirmLabel="Create feature"
      loading={isLoading}
      error={error}
      canConfirm={valid}
      onCancel={onClose}
      onConfirm={async (reason) => {
        try {
          const row = await create({ key: f.key.trim(), name: f.name.trim(), description: f.description.trim() || null, status: f.status, sortOrder: Number(f.sortOrder), reason }).unwrap();
          toast.success(`${row.name} created`);
          onClose();
        } catch (err) {
          setError(messageOf(err));
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Key" hint="Can't be changed later" htmlFor="nf-key" error={taken ? "A feature with that key already exists" : f.key && !KEY_RE.test(f.key.trim()) ? "Start with a letter; a–z, 0–9 and _ only (2–40)" : null}>
          <input id="nf-key" className={`${inputCls} font-mono`} maxLength={40} value={f.key} onChange={(e) => setF({ ...f, key: e.target.value.toLowerCase() })} placeholder="e.g. trade_insights" />
        </Field>
        <Field label="Status" htmlFor="nf-status">
          <select id="nf-status" className={inputCls} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as "live" | "coming_soon" })}>
            <option value="coming_soon">Coming soon</option>
            <option value="live">Live</option>
          </select>
        </Field>
        <Field label="Display name" htmlFor="nf-name" className="sm:col-span-2">
          <input id="nf-name" className={inputCls} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Description" htmlFor="nf-desc" className="sm:col-span-2">
          <textarea id="nf-desc" className={textareaCls} rows={2} maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <Field label="Order" htmlFor="nf-sort">
          <input id="nf-sort" className={`${inputCls} tnum`} inputMode="numeric" value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: e.target.value })} />
        </Field>
      </div>
    </ReasonDialog>
  );
}
