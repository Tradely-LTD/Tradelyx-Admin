import { useSearchParams } from "react-router-dom";
import { AlertTriangle, FlaskConical, Radio } from "lucide-react";

import { Card, PageHeader, Skeleton, Tabs } from "@/common/ui/kit";
import { ComplianceGate } from "./gate";
import { messageOf, useGetComplianceConfigQuery, type ComplianceConfig } from "./compliance-api";
import { useWatchRefusal } from "./refusal";
import RulesTab from "./rules-tab";
import CampaignsTab from "./campaigns-tab";
import DncTab from "./dnc-tab";
import DecisionsTab from "./decisions-tab";

/**
 * Automated contact: when the AI calling, WhatsApp and SMS agents may reach
 * someone (brief §11). Four tabs, chosen by ?tab=rules|campaigns|dnc|log so a
 * link can open one directly. Only for admins holding "outreach" by name.
 */
type Tab = "rules" | "campaigns" | "dnc" | "log";
const TABS: { value: Tab; label: string }[] = [
  { value: "rules", label: "Rules" },
  { value: "campaigns", label: "Campaigns" },
  { value: "dnc", label: "Do-not-contact" },
  { value: "log", label: "Decision log" },
];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t.value === v);

export default function AutomatedContactPage() {
  return (
    <>
      <PageHeader
        eyebrow="Communication"
        title="Automated contact"
        description="Our AI agents ask here before every call, WhatsApp or SMS, and only go ahead when the answer is yes. Set when they may reach people, who they must never contact, and see every answer the gate gave."
      />
      <ComplianceGate>
        <Content />
      </ComplianceGate>
    </>
  );
}

function Content() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = isTab(raw) ? raw : "rules";
  const { data: config, isLoading, isError, error, refetch } = useGetComplianceConfigQuery();
  useWatchRefusal(error);

  const select = (t: Tab) => {
    const next = new URLSearchParams(params);
    next.set("tab", t);
    setParams(next, { replace: true });
  };

  return (
    <>
      {config && <EnvironmentBanner config={config} />}
      <div className="mb-6">
        <Tabs value={tab} onChange={select} items={TABS} />
      </div>
      {tab === "rules" || tab === "campaigns" ? (
        isLoading ? (
          <Card className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</Card>
        ) : isError || !config ? (
          <Card className="p-5">
            <p role="alert" className="text-[13.5px] text-danger-deep">{messageOf(error, "Couldn't load the rules.")}</p>
            <button onClick={() => refetch()} className="mt-2 cursor-pointer text-[13px] font-semibold text-brand-900 hover:underline">
              Try again
            </button>
          </Card>
        ) : tab === "rules" ? (
          <RulesTab config={config} />
        ) : (
          <CampaignsTab config={config} />
        )
      ) : tab === "dnc" ? (
        <DncTab campaigns={config?.campaigns ?? []} />
      ) : (
        <DecisionsTab campaigns={config?.campaigns ?? []} />
      )}
    </>
  );
}

function EnvironmentBanner({ config }: { config: ComplianceConfig }) {
  const missing = [!config.machineKeyConfigured && "the automation's key", !config.tokenSecretConfigured && "the approval secret"].filter(Boolean) as string[];
  return (
    <div className="mb-5 space-y-2.5">
      {missing.length > 0 && (
        <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-danger-soft px-4 py-3 text-[13.5px] font-medium text-danger-deep ring-1 ring-inset ring-danger/20">
          <AlertTriangle size={17} className="mt-px shrink-0" />
          <span>
            Not set up on the server: {missing.join(" and ")}. Until engineering adds {missing.length > 1 ? "them" : "it"}, the gate answers no to everyone, whatever the rules
            below say.
          </span>
        </p>
      )}
      {config.environment === "test" ? (
        <p role="status" className="flex items-start gap-2.5 rounded-xl bg-attention-soft px-4 py-3 text-[13.5px] text-attention-deep ring-1 ring-inset ring-attention/25">
          <FlaskConical size={17} className="mt-px shrink-0" />
          <span>
            <strong className="font-semibold">Test environment:</strong> only {config.allowlistSize} allowlisted contact{config.allowlistSize === 1 ? "" : "s"} can be reached, whatever
            the rules say.
          </span>
        </p>
      ) : (
        <p role="status" className="flex items-start gap-2.5 rounded-xl bg-brand-50 px-4 py-3 text-[13.5px] text-brand-950 ring-1 ring-inset ring-brand-200">
          <Radio size={17} className="mt-px shrink-0" />
          <span>
            <strong className="font-semibold">Live:</strong> real people can be contacted when a channel and a campaign are both switched on.
          </span>
        </p>
      )}
    </div>
  );
}
