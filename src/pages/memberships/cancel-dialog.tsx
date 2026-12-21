import { useEffect, useState } from "react";
import { toast } from "react-toastify";

import { formatDate } from "@/common/ui/kit";
import { messageOf } from "@/pages/pricing/format";
import { Notice, ReasonDialog } from "@/pages/pricing/ui";
import { type SubscriptionRow, useCancelSubscriptionMutation } from "./memberships-api";

/** End a plan now, with no refund (criterion 45). To give money back, record a refund on the payment instead. */
export default function CancelDialog({ sub, onClose }: { sub: SubscriptionRow | null; onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [cancel, { isLoading }] = useCancelSubscriptionMutation();
  useEffect(() => setError(null), [sub]);
  if (!sub) return null;
  return (
    <ReasonDialog
      open
      title={`Cancel ${sub.planName}?`}
      subtitle={sub.status === "scheduled" ? `Scheduled to start ${formatDate(sub.startsAt)}` : `Active until ${formatDate(sub.endsAt)}`}
      confirmLabel="Cancel plan now"
      danger
      loading={isLoading}
      error={error}
      onCancel={onClose}
      onConfirm={async (reason) => {
        try {
          await cancel({ id: sub.id, userId: sub.userId, reason }).unwrap();
          toast.success(`${sub.planName} cancelled`);
          onClose();
        } catch (err) {
          setError(messageOf(err));
        }
      }}
    >
      <Notice tone="danger">
        The plan ends now and the member goes back to the free plan: the badge and paid features stop. <strong>No money is refunded.</strong> To refund, close this and use Refund on the payment.
      </Notice>
    </ReasonDialog>
  );
}
