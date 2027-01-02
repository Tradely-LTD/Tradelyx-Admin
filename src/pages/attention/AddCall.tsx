import { PhoneCall } from "lucide-react";

import { Btn } from "@/common/ui/kit";
import { useUserSlice } from "@/pages/auth/authSlice";
import { useAddBuyerCallMutation } from "@/pages/insights/insights-api";
import { can, useGetMyAccessQuery } from "@/pages/staff/staff-api";

/** Puts the person on the shared call list (Calls page), for staff who use it. */
export default function AddCall({ userId, title, context }: { userId: string; title: string; context: string }) {
  const { loginResponse } = useUserSlice();
  const { data: access } = useGetMyAccessQuery(undefined, { skip: !loginResponse });
  const [add, { isLoading, isSuccess }] = useAddBuyerCallMutation();
  if (!can(access, "growth")) return null;
  return (
    <Btn size="sm" variant="secondary" icon={<PhoneCall size={14} />} loading={isLoading} disabled={isSuccess} onClick={() => add({ subjectUserId: userId, title, context })}>
      {isSuccess ? "On the call list" : "Add to calls"}
    </Btn>
  );
}
