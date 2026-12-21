import { useEffect, useMemo, useState } from "react";
import { Plus, Search, ShieldCheck, X } from "lucide-react";
import { toast } from "react-toastify";

import { Btn, Card, Pill, formatDate, formatNumber } from "@/common/ui/kit";
import type { MembershipAccess } from "./access";
import { messageOf } from "./format";
import { ALWAYS_ON_LIMIT, LIMIT_KEYS, LIMIT_LABELS, QUICK_COUNTRIES, type LimitKey, countryName } from "./labels";
import { type Catalog, type CategoryOption, type LimitRow, useGetMembershipCategoriesQuery, useUpdateLimitSwitchMutation } from "./pricing-api";
import { limitOf, sortPlans } from "./catalog";
import { Notice, ReasonDialog, Switch, inputCls } from "./ui";

/**
 * Limits & switches tab (criteria 13–16, S5). Every limit ships OFF and is
 * switched on for chosen categories AND chosen countries (or all). An action
 * counts only when both its category and the member's country are on. The
 * AI reading limit is always on (Gate 2 decision 1): no switch, no scopes.
 */

export default function LimitsTab({ catalog, access }: { catalog: Catalog; access: MembershipAccess }) {
  const { data: categories, isLoading: loadingCategories, isError: categoriesFailed } = useGetMembershipCategoriesQuery(undefined, { skip: !access.seeCatalog });
  return (
    <div className="space-y-4">
      <Notice tone="info">
        A limit refuses an action only when it is switched on, the item's category is on and the member's country is on. Grace: accounts created before a limit is first switched on keep unlimited use
        until {catalog.settings.graceEndsAt ? <strong>{formatDate(catalog.settings.graceEndsAt)}</strong> : "the grace end date (none set; Settings tab)"}.
      </Notice>
      {LIMIT_KEYS.map((key) => {
        const row = catalog.limits.find((l) => l.key === key);
        if (!row) return null;
        return key === ALWAYS_ON_LIMIT ? (
          <AlwaysOnCard key={key} catalog={catalog} />
        ) : (
          <LimitCard key={key} row={row} catalog={catalog} canEdit={access.limits} categories={categories ?? []} loadingCategories={loadingCategories} categoriesFailed={categoriesFailed} />
        );
      })}
    </div>
  );
}

function PlanNumbers({ catalog, limitKey }: { catalog: Catalog; limitKey: LimitKey }) {
  const plans = sortPlans(catalog.plans).filter((p) => limitOf(catalog, p.id, limitKey) !== undefined);
  if (!plans.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {plans.map((p) => {
        const v = limitOf(catalog, p.id, limitKey);
        return (
          <span key={p.id} className="rounded-full bg-paper-deep px-2 py-0.5 text-[12px] text-ink-soft">
            {p.name}: <span className="tnum font-semibold text-ink">{v === null ? "unlimited" : v}</span>
          </span>
        );
      })}
    </div>
  );
}

function AlwaysOnCard({ catalog }: { catalog: Catalog }) {
  const meta = LIMIT_LABELS[ALWAYS_ON_LIMIT];
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-ink">
            {meta.name} <span className="text-[13px] font-normal text-ink-faint">{meta.unit}</span>
          </h3>
          <p className="mt-0.5 max-w-2xl text-[12.5px] text-ink-soft">{meta.counts} A reading happens before there is a category, so it applies in every country and category.</p>
        </div>
        <Pill tone="green" dot>
          <ShieldCheck size={12} /> Always on
        </Pill>
      </div>
      <PlanNumbers catalog={catalog} limitKey={ALWAYS_ON_LIMIT} />
      <p className="mt-2 text-[12px] text-ink-faint">Change the numbers on each plan in the Plans tab.</p>
    </Card>
  );
}

type Draft = { enabled: boolean; allCategories: boolean; allCountries: boolean; categories: { value: string; label: string }[]; countries: string[] };

const draftOf = (row: LimitRow, catalog: Catalog): Draft => {
  const scopes = catalog.scopes.filter((s) => s.limitKey === row.key);
  return {
    enabled: row.enabled,
    allCategories: row.allCategories,
    allCountries: row.allCountries,
    categories: scopes.filter((s) => s.scope === "category").map((s) => ({ value: s.value, label: s.label || s.value })),
    countries: scopes.filter((s) => s.scope === "country").map((s) => s.value),
  };
};

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

function LimitCard({ row, catalog, canEdit, categories, loadingCategories, categoriesFailed }: { row: LimitRow; catalog: Catalog; canEdit: boolean; categories: CategoryOption[]; loadingCategories: boolean; categoriesFailed: boolean }) {
  const meta = LIMIT_LABELS[row.key];
  const saved = useMemo(() => draftOf(row, catalog), [row, catalog]);
  const [d, setD] = useState<Draft>(saved);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [save, { isLoading }] = useUpdateLimitSwitchMutation();
  useEffect(() => setD(saved), [saved]);

  const dirty =
    d.enabled !== saved.enabled ||
    d.allCategories !== saved.allCategories ||
    d.allCountries !== saved.allCountries ||
    !sameSet(d.categories.map((c) => c.value), saved.categories.map((c) => c.value)) ||
    !sameSet(d.countries, saved.countries);
  // Switched on with nowhere to apply would refuse nobody: say so rather than block
  const nowhere = d.enabled && ((!d.allCategories && !d.categories.length) || (!d.allCountries && !d.countries.length));
  const where = `${d.allCategories ? "every category" : `${d.categories.length} categor${d.categories.length === 1 ? "y" : "ies"}`} in ${d.allCountries ? "every country" : `${d.countries.length} countr${d.countries.length === 1 ? "y" : "ies"}`}`;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-ink">
            {meta.name} <span className="text-[13px] font-normal text-ink-faint">{meta.unit} · {meta.side}</span>
            {saved.enabled ? <Pill tone="green" dot>On</Pill> : <Pill tone="gray" dot>Off</Pill>}
          </h3>
          <p className="mt-0.5 max-w-2xl text-[12.5px] text-ink-soft">{meta.counts}</p>
          {row.firstEnabledAt && <p className="mt-0.5 text-[12px] text-ink-faint">First switched on {formatDate(row.firstEnabledAt, true)} (accounts created before this get grace).</p>}
        </div>
      </div>
      <PlanNumbers catalog={catalog} limitKey={row.key} />

      <div className="mt-5 space-y-5 border-t border-rule pt-4">
        <Switch checked={d.enabled} disabled={!canEdit} onChange={(v) => setD({ ...d, enabled: v })} label="Switched on" hint="Off: nobody is refused. Counts already made this month are kept in case it is switched back on." />

        <div>
          <Switch checked={d.allCategories} disabled={!canEdit} onChange={(v) => setD({ ...d, allCategories: v })} label="All categories" hint="Or pick the categories where the market can take it." />
          {!d.allCategories && (
            <CategoryPicker
              value={d.categories}
              onChange={(categories) => setD({ ...d, categories })}
              options={categories}
              loading={loadingCategories}
              failed={categoriesFailed}
              disabled={!canEdit}
            />
          )}
        </div>

        <div>
          <Switch checked={d.allCountries} disabled={!canEdit} onChange={(v) => setD({ ...d, allCountries: v })} label="All countries" hint="Or pick countries. The member's operating country counts." />
          {!d.allCountries && <CountryPicker value={d.countries} onChange={(countries) => setD({ ...d, countries })} disabled={!canEdit} />}
        </div>

        {nowhere && <Notice>Switched on with no {!d.allCategories && !d.categories.length ? "categories" : "countries"} picked, so it refuses nobody yet.</Notice>}

        {canEdit && (
          <div className="flex justify-end gap-2">
            {dirty && (
              <Btn variant="ghost" size="sm" onClick={() => setD(saved)}>
                Undo changes
              </Btn>
            )}
            <Btn size="sm" disabled={!dirty} onClick={() => { setError(null); setConfirming(true); }}>
              Save switch
            </Btn>
          </div>
        )}
      </div>

      <ReasonDialog
        open={confirming}
        title={d.enabled ? `Switch on ${meta.name.toLowerCase()}?` : saved.enabled ? `Switch off ${meta.name.toLowerCase()}?` : `Save ${meta.name.toLowerCase()}?`}
        confirmLabel={d.enabled && !saved.enabled ? "Switch on" : "Save switch"}
        danger={d.enabled && !saved.enabled}
        loading={isLoading}
        error={error}
        onCancel={() => setConfirming(false)}
        onConfirm={async (reason) => {
          try {
            await save({ key: row.key, enabled: d.enabled, allCategories: d.allCategories, allCountries: d.allCountries, categories: d.allCategories ? [] : d.categories, countries: d.allCountries ? [] : d.countries, reason }).unwrap();
            toast.success(`${meta.name}: ${d.enabled ? `on for ${where}` : "switched off"}`);
            setConfirming(false);
          } catch (err) {
            setError(messageOf(err));
          }
        }}
      >
        {d.enabled ? (
          <>
            <p>
              Members over their plan's number will be refused in <strong className="text-ink">{where}</strong>, from now. Only actions after this count.
            </p>
            {!d.allCategories && d.categories.length > 0 && <p className="mt-2 text-[12.5px]">Categories: {d.categories.map((c) => c.label).join(", ")}</p>}
            {!d.allCountries && d.countries.length > 0 && <p className="mt-1 text-[12.5px]">Countries: {d.countries.map(countryName).join(", ")}</p>}
          </>
        ) : (
          <p>Nobody is refused for this limit while it is off.</p>
        )}
      </ReasonDialog>
    </Card>
  );
}

function Chip({ children, onRemove, disabled }: { children: React.ReactNode; onRemove: () => void; disabled?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-0.5 pl-2.5 pr-1 text-[12.5px] font-semibold text-brand-950 ring-1 ring-inset ring-brand-200">
      {children}
      {!disabled && (
        <button type="button" onClick={onRemove} aria-label="Remove" className="grid h-5 w-5 cursor-pointer place-items-center rounded-full hover:bg-white/70">
          <X size={12} />
        </button>
      )}
    </span>
  );
}

function CategoryPicker({ value, onChange, options, loading, failed, disabled }: { value: { value: string; label: string }[]; onChange: (v: { value: string; label: string }[]) => void; options: CategoryOption[]; loading: boolean; failed: boolean; disabled?: boolean }) {
  const [q, setQ] = useState("");
  const chosen = new Set(value.map((c) => c.value));
  const matches = options.filter((o) => !chosen.has(o.value) && o.label.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 12);
  return (
    <div className="mt-3 rounded-xl bg-paper p-3">
      <div className="flex flex-wrap gap-1.5">
        {!value.length && <span className="text-[12.5px] italic text-ink-faint">No categories picked.</span>}
        {value.map((c) => (
          <Chip key={c.value} disabled={disabled} onRemove={() => onChange(value.filter((x) => x.value !== c.value))}>
            {c.label}
          </Chip>
        ))}
      </div>
      {!disabled && (
        <>
          <div className="relative mt-3">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input className={`${inputCls} h-9 pl-8`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={loading ? "Loading categories…" : "Find a category in use"} aria-label="Find a category" />
          </div>
          {failed && <p className="mt-1.5 text-[12.5px] text-danger-deep">Couldn't load the category list. Reload to try again.</p>}
          {matches.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {matches.map((o) => (
                <li key={o.value}>
                  <button
                    type="button"
                    onClick={() => onChange([...value, { value: o.value, label: o.label }])}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[12.5px] text-ink ring-1 ring-inset ring-rule hover:ring-brand-900"
                  >
                    <Plus size={11} /> {o.label} <span className="tnum text-ink-faint">{formatNumber(o.count)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function CountryPicker({ value, onChange, disabled }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const [code, setCode] = useState("");
  const add = (c: string) => {
    const up = c.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(up) && !value.includes(up)) onChange([...value, up]);
  };
  const typed = code.trim().toUpperCase();
  const typedOk = /^[A-Z]{2}$/.test(typed);
  return (
    <div className="mt-3 rounded-xl bg-paper p-3">
      <div className="flex flex-wrap gap-1.5">
        {!value.length && <span className="text-[12.5px] italic text-ink-faint">No countries picked.</span>}
        {value.map((c) => (
          <Chip key={c} disabled={disabled} onRemove={() => onChange(value.filter((x) => x !== c))}>
            {countryName(c)} <span className="font-mono text-[11px] opacity-70">{c}</span>
          </Chip>
        ))}
      </div>
      {!disabled && (
        <>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {QUICK_COUNTRIES.filter((c) => !value.includes(c)).map((c) => (
              <li key={c}>
                <button type="button" onClick={() => add(c)} className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[12.5px] text-ink ring-1 ring-inset ring-rule hover:ring-brand-900">
                  <Plus size={11} /> {countryName(c)}
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-2 flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add(code);
              setCode("");
            }}
          >
            <input className={`${inputCls} h-9 w-28 font-mono uppercase`} maxLength={2} value={code} onChange={(e) => setCode(e.target.value)} placeholder="ISO code" aria-label="Country code (2 letters)" />
            <Btn type="submit" size="sm" variant="secondary" className="h-9" disabled={!typedOk || value.includes(typed)}>
              Add {typedOk ? countryName(typed) : "country"}
            </Btn>
          </form>
        </>
      )}
    </div>
  );
}
