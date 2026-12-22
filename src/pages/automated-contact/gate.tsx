import { ReactNode, useCallback, useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { Lock } from "lucide-react";

import { Btn, Card, EmptyState, Skeleton } from "@/common/ui/kit";
import { useUserSlice } from "@/pages/auth/authSlice";
import { canManageOutreach, useGetMyAccessQuery } from "@/pages/staff/staff-api";
import { baseApi } from "@/store/baseApi";
import { RefuseContext } from "./refusal";

/**
 * Automated contact is for admins holding "outreach" by name (AC34): never
 * full access by default, never View only, never country admins. Without it
 * the page shows a no-access card and calls nothing.
 *
 * The server checks on every request, so access can go while the page is
 * open. Any 403 from any endpoint calls `refuse()`, which swaps the page for
 * the same card and asks for the signed-in person's sections again, so the
 * menu item goes too.
 */
export function ComplianceGate({ children }: { children: ReactNode }) {
  const dispatch = useDispatch();
  const { loginResponse } = useUserSlice();
  const role = loginResponse?.user?.roles ?? null;
  const isAdmin = role === "admin";
  const { data: access, isLoading, isError, isFetching, refetch } = useGetMyAccessQuery(undefined, { skip: !isAdmin });
  const [refused, setRefused] = useState(false);

  const refuse = useCallback(() => {
    setRefused(true);
    dispatch(baseApi.util.invalidateTags(["STAFF"]));
  }, [dispatch]);

  // A fresh grant (seen in the refetched sections) lets them back in
  const allowed = canManageOutreach(role, access);
  useEffect(() => {
    if (!allowed) setRefused(false);
  }, [allowed]);

  if (isAdmin && isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Card className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</Card>
      </div>
    );
  }
  // Offline or a server error: unknown, not "no"
  if (isAdmin && isError && access === undefined) {
    return (
      <Card>
        <EmptyState title="Couldn't check your access">
          Check your connection and try again.
          <span className="mt-3 block">
            <Btn size="sm" variant="secondary" loading={isFetching} onClick={() => refetch()}>
              Try again
            </Btn>
          </span>
        </EmptyState>
      </Card>
    );
  }
  if (!allowed || refused) return <NoComplianceAccess />;
  return <RefuseContext.Provider value={refuse}>{children}</RefuseContext.Provider>;
}

export function NoComplianceAccess() {
  return (
    <Card>
      <EmptyState icon={<Lock size={20} />} title="You don't have access to Automated contact">
        Your staff account can't manage automated contact. It is given by name to admins: ask an admin who manages staff. If you manage staff yourself, you can give it to
        yourself on the Staff page.
      </EmptyState>
    </Card>
  );
}
