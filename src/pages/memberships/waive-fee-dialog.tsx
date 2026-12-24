import { useEffect, useState } from "react";
import { toast } from "react-toastify";

import { messageOf, money } from "@/pages/pricing/format";
import { ReasonDialog } from "@/pages/pricing/ui";
import { useGetMembershipCatalogQuery } from "@/pages/pricing/pricing-api";
import { useWaiveJoiningFeeMutation } from "./memberships-api";

/** Waive the one-time joining fee for a member (criterion 37), with a reason. */
export default function WaiveFeeDialog({ open, userId, name, onClose }: { open: boolean; userId: string; name: string; onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [waive, { isLoading }] = useWaiveJoiningFeeMutation();
  const { data: catalog } = useGetMembershipCatalogQuery(undefined, { skip: !open });
  useEffect(() => setError(null), [open]);
  const fee = catalog ? `${money(catalog.settings.joiningFeeNgn, "NGN")} / ${money(catalog.settings.joiningFeeUsd, "USD")}` : "the joining fee";
  return (
    <ReasonDialog
      open={open}
      title={`Waive the joining fee for ${name}?`}
      confirmLabel="Waive joining fee"
      loading={isLoading}
      error={error}
      onCancel={onClose}
      onConfirm={async (reason) => {
        try {
          await waive({ userId, reason }).unwrap();
          toast.success(`Joining fee waived for ${name}`);
          onClose();
        } catch (err) {
          setError(messageOf(err));
        }
      }}
    >
      Their first paid plan won't include {fee}. This can't be undone from here.
    </ReasonDialog>
  );
}
