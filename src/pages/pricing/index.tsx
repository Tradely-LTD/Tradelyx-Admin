import { useSearchParams } from "react-router-dom";

import { PageHeader, Pill, Tabs } from "@/common/ui/kit";
import { useMembershipAccess } from "./access";
import AuditLog from "./audit";
import FeaturesTab from "./features-editor";
import LimitsTab from "./limits-editor";
import PlansTab from "./plan-editor";
import { useGetMembershipCatalogQuery } from "./pricing-api";
import SettingsTab from "./settings-editor";
import { LoadError, LoadingCard, NoAccess } from "./ui";
import { percent } from "./format";

/**
 * Admin → Pricing (brief §7): plans, features, limits & switches, settings
 * and the audit log of the membership engine. Everything here is edited
 * without a deploy and every save asks for a reason. The tab is in the URL
 * (?tab=limits) so the Marketplace "Plan limits" menu item lands on it.
 */

type Tab = "plans" | "features" | "limits" | "settings" | "audit";
const TABS: Tab[] = ["plans", "features", "limits", "settings", "audit"];

export default function PricingPage() {
  const access = useMembershipAccess();
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab") as Tab | null;
  const { data: catalog, isLoading, error, refetch } = useGetMembershipCatalogQuery(undefined, { skip: !access.seeCatalog });

  if (access.loading) return <LoadingCard />;
  if (!access.seeCatalog) return <NoAccess what="Pricing" need="Finance or Growth" />;

  // Growth-only staff land on limits; the audit log is finance (or view) only
  const visible = TABS.filter((t) => t !== "audit" || access.seeMoney);
  const tab: Tab = asked && visible.includes(asked) ? asked : access.finance || !access.limits ? "plans" : "limits";
  const setTab = (t: Tab) => setParams(t === "plans" ? {} : { tab: t }, { replace: true });

  const s = catalog?.settings;

  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title="Pricing"
        description="Plans, prices, features and limits members see on the pricing page and at checkout. Changes show within a minute, with no deploy."
        actions={
          s && (
            <div className="flex flex-wrap items-center gap-1.5">
              {s.checkoutEnabled ? <Pill tone="green" dot>Checkout on</Pill> : <Pill tone="orange" dot>Checkout off · Coming soon</Pill>}
              {s.vatEnabled ? <Pill tone="blue">VAT {percent(s.vatRate)}</Pill> : <Pill tone="gray">VAT off</Pill>}
            </div>
          )
        }
      />
      <div className="mb-6">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "plans" as Tab, label: "Plans", count: catalog?.plans.length },
            { value: "features" as Tab, label: "Features", count: catalog?.features.length },
            { value: "limits" as Tab, label: "Limits & switches", count: catalog ? catalog.limits.filter((l) => l.enabled).length : undefined },
            { value: "settings" as Tab, label: "Settings" },
            { value: "audit" as Tab, label: "Audit" },
          ].filter((i) => visible.includes(i.value))}
        />
      </div>
      {isLoading ? (
        <LoadingCard rows={4} />
      ) : error || !catalog ? (
        <LoadError error={error} onRetry={refetch} what="Pricing" need="Finance or Growth" />
      ) : tab === "plans" ? (
        <PlansTab catalog={catalog} access={access} />
      ) : tab === "features" ? (
        <FeaturesTab catalog={catalog} access={access} />
      ) : tab === "limits" ? (
        <LimitsTab catalog={catalog} access={access} />
      ) : tab === "settings" ? (
        <SettingsTab catalog={catalog} access={access} />
      ) : (
        <AuditLog plans={catalog.plans} />
      )}
    </>
  );
}
