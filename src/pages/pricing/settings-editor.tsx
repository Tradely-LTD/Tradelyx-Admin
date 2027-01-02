import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";

import { Btn, Card, formatDate } from "@/common/ui/kit";
import type { MembershipAccess } from "./access";
import { endOfDayWAT, messageOf, money, parseAmount, percent, toDateInput } from "./format";
import { type Catalog, type MembershipSettings, type SettingsPatch, useUpdateMembershipSettingsMutation } from "./pricing-api";
import { Field, Notice, ReasonDialog, Switch, inputCls, textareaCls } from "./ui";

/**
 * Settings tab. Finance: checkout switch, VAT (rate, TIN), joining fee,
 * receipt issuer, checkout validity. Finance or growth: the limit grace end
 * date and the post-expiry grace days. Only changed fields are sent, so a
 * growth-only save never trips the per-field PERMISSION_DENIED.
 */

type Draft = {
  checkoutEnabled: boolean;
  vatEnabled: boolean;
  vatPercent: string;
  tin: string;
  joiningFeeNgn: string;
  joiningFeeUsd: string;
  legalName: string;
  legalAddress: string;
  checkoutValidHours: string;
  graceDay: string;
  postExpiryGraceDays: string;
};

const draftOf = (s: MembershipSettings): Draft => ({
  checkoutEnabled: s.checkoutEnabled,
  vatEnabled: s.vatEnabled,
  vatPercent: String(Math.round(Number(s.vatRate) * 10000) / 100),
  tin: s.tin ?? "",
  joiningFeeNgn: String(Number(s.joiningFeeNgn)),
  joiningFeeUsd: String(Number(s.joiningFeeUsd)),
  legalName: s.legalName ?? "",
  legalAddress: s.legalAddress ?? "",
  checkoutValidHours: String(s.checkoutValidHours),
  graceDay: toDateInput(s.graceEndsAt),
  postExpiryGraceDays: String(s.postExpiryGraceDays),
});

const FIELD_LABEL: Record<keyof SettingsPatch, string> = {
  checkoutEnabled: "Checkout",
  vatEnabled: "VAT",
  vatRate: "VAT rate",
  tin: "TIN",
  joiningFeeNgn: "Joining fee (NGN)",
  joiningFeeUsd: "Joining fee (USD)",
  legalName: "Legal name",
  legalAddress: "Legal address",
  checkoutValidHours: "Checkout valid for",
  graceEndsAt: "Limit grace ends",
  postExpiryGraceDays: "Grace after a plan ends",
};

const int = (s: string, min: number, max: number) => (/^\d+$/.test(s.trim()) && Number(s) >= min && Number(s) <= max ? Number(s) : null);

export default function SettingsTab({ catalog, access }: { catalog: Catalog; access: MembershipAccess }) {
  const s = catalog.settings;
  const saved = useMemo(() => draftOf(s), [s]);
  const [d, setD] = useState<Draft>(saved);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [save, { isLoading }] = useUpdateMembershipSettingsMutation();
  useEffect(() => setD(saved), [saved]);
  const fin = access.finance;
  const lim = access.limits;

  // ---- validation
  const vatPct = d.vatPercent.trim() === "" ? null : Number(d.vatPercent);
  const vatOk = vatPct !== null && Number.isFinite(vatPct) && vatPct >= 0 && vatPct <= 50;
  const feeNgn = parseAmount(d.joiningFeeNgn);
  const feeUsd = parseAmount(d.joiningFeeUsd);
  const hours = int(d.checkoutValidHours, 1, 168);
  const graceDays = int(d.postExpiryGraceDays, 0, 60);
  const graceIso = d.graceDay ? endOfDayWAT(d.graceDay) : null;
  const tinMissing = d.vatEnabled && !d.tin.trim();
  const errors = {
    vat: !vatOk ? "A percentage from 0 to 50" : null,
    tin: tinMissing ? "Enter the company's TIN before switching VAT on" : null,
    feeNgn: feeNgn === null ? "An amount, up to 2 decimals" : null,
    feeUsd: feeUsd === null ? "An amount, up to 2 decimals" : null,
    hours: hours === null ? "Whole hours from 1 to 168" : null,
    graceDays: graceDays === null ? "Whole days from 0 to 60" : null,
    grace: d.graceDay && !graceIso ? "Pick a date" : null,
  };
  const invalid = Object.values(errors).some(Boolean);

  // ---- what changed (only fields this person may change are ever sent)
  const patch: SettingsPatch = {};
  if (fin) {
    if (d.checkoutEnabled !== saved.checkoutEnabled) patch.checkoutEnabled = d.checkoutEnabled;
    if (d.vatEnabled !== saved.vatEnabled) patch.vatEnabled = d.vatEnabled;
    if (vatOk && d.vatPercent !== saved.vatPercent) patch.vatRate = Math.round((vatPct as number) * 100) / 10000;
    if (d.tin.trim() !== saved.tin.trim()) patch.tin = d.tin.trim() || null;
    if (feeNgn !== null && feeNgn !== Number(s.joiningFeeNgn)) patch.joiningFeeNgn = feeNgn;
    if (feeUsd !== null && feeUsd !== Number(s.joiningFeeUsd)) patch.joiningFeeUsd = feeUsd;
    if (d.legalName.trim() !== saved.legalName.trim()) patch.legalName = d.legalName.trim() || null;
    if (d.legalAddress.trim() !== saved.legalAddress.trim()) patch.legalAddress = d.legalAddress.trim() || null;
    if (hours !== null && hours !== s.checkoutValidHours) patch.checkoutValidHours = hours;
  }
  if (lim) {
    if (d.graceDay !== saved.graceDay) patch.graceEndsAt = graceIso;
    if (graceDays !== null && graceDays !== s.postExpiryGraceDays) patch.postExpiryGraceDays = graceDays;
  }
  const changed = Object.keys(patch) as (keyof SettingsPatch)[];

  const show = (k: keyof SettingsPatch, which: "before" | "after"): string => {
    const v = which === "before" ? null : patch[k];
    switch (k) {
      case "checkoutEnabled":
        return (which === "before" ? s.checkoutEnabled : v) ? "on" : "off";
      case "vatEnabled":
        return (which === "before" ? s.vatEnabled : v) ? "on" : "off";
      case "vatRate":
        return percent(which === "before" ? s.vatRate : (v as number));
      case "joiningFeeNgn":
        return money(which === "before" ? s.joiningFeeNgn : (v as number), "NGN");
      case "joiningFeeUsd":
        return money(which === "before" ? s.joiningFeeUsd : (v as number), "USD");
      case "checkoutValidHours":
        return `${which === "before" ? s.checkoutValidHours : v} hours`;
      case "postExpiryGraceDays":
        return `${which === "before" ? s.postExpiryGraceDays : v} days`;
      case "graceEndsAt": {
        const iso = which === "before" ? s.graceEndsAt : (v as string | null);
        return iso ? formatDate(iso) : "none";
      }
      default: {
        const raw = which === "before" ? (s[k as "tin" | "legalName" | "legalAddress"] ?? null) : (v as string | null);
        return raw ? String(raw) : "(empty)";
      }
    }
  };

  return (
    <div className="space-y-4">
      {!fin && (
        <Notice tone="info">{lim ? "You can change the grace dates. Checkout, VAT, the joining fee and receipt details need the Finance section." : "View only."}</Notice>
      )}

      <Card className="space-y-5 p-5">
        <h3 className="text-[15px] font-bold text-ink">Checkout</h3>
        <Switch
          checked={d.checkoutEnabled}
          disabled={!fin}
          onChange={(v) => setD({ ...d, checkoutEnabled: v })}
          label="Members can buy plans"
          hint='Off: the pricing page shows plans as "Coming soon" and checkout is refused. Keep off until the Terms of Use are live.'
        />
        {d.checkoutEnabled && !saved.checkoutEnabled && <Notice tone="danger">Paid plans must not launch before the Terms of Use are live (legal review). Check before saving.</Notice>}
        <Field label="A checkout stays payable for" hint="Hours. The price shown is held for this long." htmlFor="set-hours" error={errors.hours} className="max-w-xs">
          <input id="set-hours" className={`${inputCls} tnum`} inputMode="numeric" value={d.checkoutValidHours} disabled={!fin} onChange={(e) => setD({ ...d, checkoutValidHours: e.target.value })} />
        </Field>
      </Card>

      <Card className="space-y-5 p-5">
        <h3 className="text-[15px] font-bold text-ink">VAT (Nigeria, NGN only)</h3>
        <Switch
          checked={d.vatEnabled}
          disabled={!fin}
          onChange={(v) => setD({ ...d, vatEnabled: v })}
          label="Charge VAT"
          hint="Added on top of the plan price and the joining fee for members paying in NGN. Never charged in USD."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="VAT rate (%)" htmlFor="set-vat" error={errors.vat}>
            <input id="set-vat" className={`${inputCls} tnum`} inputMode="decimal" value={d.vatPercent} disabled={!fin} onChange={(e) => setD({ ...d, vatPercent: e.target.value })} />
          </Field>
          <Field label="Company TIN" hint="Printed on receipts. Required while VAT is on." htmlFor="set-tin" error={errors.tin}>
            <input id="set-tin" className={`${inputCls} font-mono`} maxLength={40} value={d.tin} disabled={!fin} onChange={(e) => setD({ ...d, tin: e.target.value })} />
          </Field>
        </div>
      </Card>

      <Card className="space-y-5 p-5">
        <div>
          <h3 className="text-[15px] font-bold text-ink">Joining fee</h3>
          <p className="mt-0.5 text-[12.5px] text-ink-soft">Charged once per account, with its first paid plan. Never on renewal or upgrade. Staff can waive it per member.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="NGN (₦)" htmlFor="set-fee-ngn" error={errors.feeNgn}>
            <input id="set-fee-ngn" className={`${inputCls} tnum`} inputMode="decimal" value={d.joiningFeeNgn} disabled={!fin} onChange={(e) => setD({ ...d, joiningFeeNgn: e.target.value })} />
            {feeNgn !== null && <p className="mt-1 text-[12px] text-ink-faint">{money(feeNgn, "NGN")}</p>}
          </Field>
          <Field label="USD (US$)" htmlFor="set-fee-usd" error={errors.feeUsd}>
            <input id="set-fee-usd" className={`${inputCls} tnum`} inputMode="decimal" value={d.joiningFeeUsd} disabled={!fin} onChange={(e) => setD({ ...d, joiningFeeUsd: e.target.value })} />
            {feeUsd !== null && <p className="mt-1 text-[12px] text-ink-faint">{money(feeUsd, "USD")}</p>}
          </Field>
        </div>
      </Card>

      <Card className="space-y-5 p-5">
        <div>
          <h3 className="text-[15px] font-bold text-ink">Receipt issuer</h3>
          <p className="mt-0.5 text-[12.5px] text-ink-soft">Printed on every new receipt and credit note. Receipts already issued keep what they showed.</p>
        </div>
        <Field label="Legal name" htmlFor="set-legal-name">
          <input id="set-legal-name" className={inputCls} maxLength={200} value={d.legalName} disabled={!fin} onChange={(e) => setD({ ...d, legalName: e.target.value })} />
        </Field>
        <Field label="Address" htmlFor="set-legal-address">
          <textarea id="set-legal-address" className={textareaCls} rows={2} maxLength={500} value={d.legalAddress} disabled={!fin} onChange={(e) => setD({ ...d, legalAddress: e.target.value })} />
        </Field>
      </Card>

      <Card className="space-y-5 p-5">
        <h3 className="text-[15px] font-bold text-ink">Grace</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Limit grace ends"
            hint="Accounts created before a limit is first switched on keep unlimited use of it until the end of this day (WAT). Leave empty for no grace."
            htmlFor="set-grace"
            error={errors.grace}
          >
            <div className="flex gap-2">
              <input id="set-grace" type="date" className={inputCls} value={d.graceDay} disabled={!lim} onChange={(e) => setD({ ...d, graceDay: e.target.value })} />
              {lim && d.graceDay && (
                <Btn variant="ghost" size="sm" className="h-10" onClick={() => setD({ ...d, graceDay: "" })}>
                  Clear
                </Btn>
              )}
            </div>
          </Field>
          <Field label="Grace after a plan ends (days)" hint="Badge and paid features keep working this long after a plan's year ends, to give time to renew." htmlFor="set-post" error={errors.graceDays}>
            <input id="set-post" className={`${inputCls} tnum`} inputMode="numeric" value={d.postExpiryGraceDays} disabled={!lim} onChange={(e) => setD({ ...d, postExpiryGraceDays: e.target.value })} />
          </Field>
        </div>
      </Card>

      {(fin || lim) && !confirming && (
        <div className="sticky bottom-0 -mx-1 flex items-center justify-between gap-3 rounded-xl bg-white/95 px-4 py-3 shadow-card backdrop-blur">
          <p className="text-[12.5px] text-ink-soft">
            {changed.length ? `${changed.length} change${changed.length === 1 ? "" : "s"} not saved` : `Last changed ${formatDate(s.updatedAt, true)}`}
          </p>
          <div className="flex gap-2">
            {changed.length > 0 && (
              <Btn variant="ghost" size="sm" onClick={() => setD(saved)}>
                Undo changes
              </Btn>
            )}
            <Btn size="sm" disabled={invalid || !changed.length} onClick={() => { setError(null); setConfirming(true); }}>
              Save settings
            </Btn>
          </div>
        </div>
      )}

      <ReasonDialog
        open={confirming}
        title="Save membership settings?"
        confirmLabel="Save settings"
        danger={patch.checkoutEnabled === true}
        loading={isLoading}
        error={error}
        onCancel={() => setConfirming(false)}
        onConfirm={async (reason) => {
          try {
            await save({ ...patch, reason }).unwrap();
            toast.success("Settings saved. Checkout and the pricing page use them within a minute.");
            setConfirming(false);
          } catch (err) {
            setError(messageOf(err));
          }
        }}
      >
        <ul className="space-y-1">
          {changed.map((k) => (
            <li key={k}>
              {FIELD_LABEL[k]}: <span className="line-through">{show(k, "before")}</span> → <strong className="text-ink">{show(k, "after")}</strong>
            </li>
          ))}
        </ul>
        {patch.checkoutEnabled === true && <Notice tone="danger" className="mt-3">Members will be able to pay for plans straight away.</Notice>}
      </ReasonDialog>
    </div>
  );
}
