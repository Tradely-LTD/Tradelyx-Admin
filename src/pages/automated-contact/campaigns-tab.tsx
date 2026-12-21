import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { Megaphone } from "lucide-react";
import { toast } from "react-toastify";

import { Btn, Card, Confirm, EmptyState } from "@/common/ui/kit";
import { messageOf, useUpdateCampaignMutation, type Campaign, type ComplianceConfig } from "./compliance-api";
import { WAT, formatWat } from "./labels";
import { useRefusal } from "./refusal";
import { campaignAttemptsSchema } from "./validation";

/**
 * The Campaigns tab (AC30, Q8): each reason the agents may get in touch.
 * Campaigns are added by engineering; staff switch them on or off and may
 * give one its own attempts limit (blank = the global value). A campaign
 * only reaches people while its channel is switched on too.
 */
export default function CampaignsTab({ config }: { config: ComplianceConfig }) {
  const channelsOn = config.channels.filter((c) => !c.killSwitchOn).length;
  return (
    <Card className="overflow-hidden">
      <p className="border-b border-rule px-5 py-3.5 text-[13px] text-ink-soft">
        A campaign reaches people only while it is ON <em>and</em> its channel is ON on the Rules tab.{" "}
        {channelsOn === 0 ? "Every channel is OFF right now, so nothing goes out." : `${channelsOn} of 3 channels are ON right now.`}
      </p>
      {!config.campaigns.length ? (
        <EmptyState icon={<Megaphone size={20} />} title="No campaigns yet">
          Engineering adds them.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-rule bg-paper text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                <th className="px-5 py-3">Campaign</th>
                <th className="px-3 py-3">On</th>
                <th className="px-3 py-3">Maximum attempts</th>
                <th className="px-3 py-3">Last changed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {config.campaigns.map((c) => (
                <Row key={c.key} campaign={c} globalMax={config.settings.maxAttempts} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function Row({ campaign: c, globalMax }: { campaign: Campaign; globalMax: number }) {
  const [update, { isLoading }] = useUpdateCampaignMutation();
  const [confirmOn, setConfirmOn] = useState(false);
  const [toggling, setToggling] = useState(false);
  const refused = useRefusal();

  const setEnabled = async (enabled: boolean) => {
    setToggling(true);
    try {
      await update({ key: c.key, enabled }).unwrap();
      toast.success(`${c.name} switched ${enabled ? "ON" : "OFF"}`, { position: "top-right" });
    } catch (err) {
      if (!refused(err)) toast.error(messageOf(err, "Couldn't change it. Try again."), { position: "top-right" });
    } finally {
      setToggling(false);
      setConfirmOn(false);
    }
  };

  return (
    <tr className="align-top">
      <td className="max-w-[380px] px-5 py-3">
        <p id={`oc-campaign-${c.key}`} className="font-semibold text-ink">
          {c.name}
        </p>
        <p className="mt-0.5 text-[12.5px] text-ink-soft">{c.description}</p>
        <p className="mt-0.5 font-mono text-[11.5px] text-ink-faint">{c.key}</p>
      </td>
      <td className="px-3 py-3">
        <button
          type="button"
          role="switch"
          aria-checked={c.enabled}
          aria-labelledby={`oc-campaign-${c.key}`}
          disabled={toggling || isLoading}
          onClick={() => (c.enabled ? setEnabled(false) : setConfirmOn(true))}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${c.enabled ? "bg-brand-900" : "bg-ink-faint/50"}`}
        >
          <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${c.enabled ? "translate-x-[22px]" : "translate-x-0.5"}`} />
        </button>
        <span className="mt-1 block text-[12px] font-medium text-ink-soft">{c.enabled ? "ON" : "OFF"}</span>
      </td>
      <td className="px-3 py-3">
        <AttemptsCell campaign={c} globalMax={globalMax} />
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-[12.5px] text-ink-soft">
        {c.updatedAt ? (
          <>
            {formatWat(c.updatedAt)}
            <span className="block text-[11.5px] text-ink-faint">
              {WAT}
              {c.updatedBy ? ` · ${c.updatedBy.name}` : ""}
            </span>
          </>
        ) : (
          <span className="text-ink-faint">Never</span>
        )}
      </td>
      <Confirm
        open={confirmOn}
        title={`Switch ${c.name} ON?`}
        confirmLabel="Switch ON"
        loading={toggling}
        onConfirm={() => setEnabled(true)}
        onCancel={() => setConfirmOn(false)}
      >
        Automated agents will be able to contact people for this campaign on every channel that is switched on, within its days and hours.
      </Confirm>
    </tr>
  );
}

type AttemptsForm = { maxAttempts?: number | null };

function AttemptsCell({ campaign: c, globalMax }: { campaign: Campaign; globalMax: number }) {
  const [update, { isLoading }] = useUpdateCampaignMutation();
  const refused = useRefusal();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<AttemptsForm>({ resolver: yupResolver(campaignAttemptsSchema), defaultValues: { maxAttempts: c.maxAttempts } });
  useEffect(() => reset({ maxAttempts: c.maxAttempts }), [c.maxAttempts, reset]);

  const submit = handleSubmit(async ({ maxAttempts }) => {
    try {
      const r = await update({ key: c.key, maxAttempts: maxAttempts ?? null }).unwrap();
      reset({ maxAttempts: r.maxAttempts });
      toast.success(r.maxAttempts === null ? `${c.name} uses the default again` : `${c.name}: at most ${r.maxAttempts} attempts`, { position: "top-right" });
    } catch (err) {
      if (!refused(err)) setError("maxAttempts", { message: messageOf(err, "Couldn't save. Try again.") });
    }
  });

  const id = `oc-attempts-${c.key}`;
  return (
    <form onSubmit={submit} noValidate>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="sr-only">
          Maximum attempts for {c.name}
        </label>
        <input
          id={id}
          inputMode="numeric"
          placeholder={`Default (${globalMax})`}
          aria-invalid={!!errors.maxAttempts}
          aria-describedby={`${id}-error`}
          className="tnum h-8 w-28 rounded-lg border-0 bg-white px-2.5 text-[13px] text-ink ring-1 ring-inset ring-rule placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-900 aria-[invalid=true]:ring-danger/60"
          {...register("maxAttempts")}
        />
        {isDirty && (
          <Btn type="submit" size="sm" variant="secondary" loading={isLoading}>
            Save
          </Btn>
        )}
      </div>
      <p className="mt-1 text-[11.5px] text-ink-faint">{c.maxAttempts === null ? `Using the default, ${globalMax}` : "Leave blank to use the default"}</p>
      {errors.maxAttempts?.message && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-[12px] font-medium text-danger-deep">
          {errors.maxAttempts.message}
        </p>
      )}
    </form>
  );
}
