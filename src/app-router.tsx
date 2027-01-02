import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import LoginPage from "./pages/auth/login/login";
import { appPaths } from "./utils/app-paths";
import PrivateRoute from "./common/router-helper/private-route";
import AdminDashboard from "./pages/dashboard";
import Layout from "./common/ui/layout";
import UserManagement from "./pages/user-management";
import ProductManagement from "./pages/products";
import SellOfferManagement from "./pages/selloffer";
import NotificationManagement from "./pages/notifications";
import ReferralManagement from "./pages/referrals";
import ReferralRewardsPage from "./pages/referral-rewards";
import EmailLandingPage from "./pages/email";
import EmailComposePage from "./pages/email/compose";
import KycReview from "./pages/kyc";
import CertificateReview from "./pages/certificates";
import OutreachPage from "./pages/outreach";
import ActivityPage from "./pages/activity";
import RequestsPage from "./pages/requests";
import AgentsPage from "./pages/agents";
import DisputesPage from "./pages/disputes";
import DisputeDetailPage from "./pages/disputes/detail";
import OrdersPage from "./pages/orders";
import OrderDetailPage from "./pages/orders/detail";
import StaffPage from "./pages/staff";
import ConversationsPage from "./pages/conversations";
import ConversationThreadPage from "./pages/conversations/thread";
import ProspectsPage from "./pages/prospects";
import LeadReviewPage from "./pages/lead-review";
import LeadQueuePage from "./pages/lead-review/search";
import CallsPage from "./pages/calls";
import SearchesPage from "./pages/searches";
import FunnelPage from "./pages/funnel";
import UnfinishedSignupsPage from "./pages/growth/UnfinishedSignupsPage";
import VisitorsPage from "./pages/growth/VisitorsPage";
import LikelyBuyersPage from "./pages/insights/LikelyBuyersPage";
import DemandPage from "./pages/insights/DemandPage";
import PricingPage from "./pages/pricing";
import MembershipsPage from "./pages/memberships";
import MemberDetailPage from "./pages/memberships/member-detail";
import MembershipPaymentsPage from "./pages/membership-payments";
import AutomatedContactPage from "./pages/automated-contact";
import AttentionPage from "./pages/attention";
import QuotesPage from "./pages/attention/QuotesPage";
import InterestPage from "./pages/attention/InterestPage";

function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path={appPaths.login} element={<LoginPage />} />

        <Route
          path={appPaths.dashboard}
          element={
            <PrivateRoute>
              <Layout />
            </PrivateRoute>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<UserManagement />} />
          <Route path="product" element={<ProductManagement />} />
          <Route path="sell-offer" element={<SellOfferManagement />} />
          <Route path="referrals" element={<ReferralManagement />} />
          <Route path="referral-rewards" element={<ReferralRewardsPage />} />
          <Route path="kyc" element={<KycReview />} />
          <Route path="certificates" element={<CertificateReview />} />
          <Route path="notifications" element={<NotificationManagement />} />
          <Route path="outreach" element={<OutreachPage />} />
          <Route path="automated-contact" element={<AutomatedContactPage />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="requests" element={<RequestsPage />} />
          <Route path="attention" element={<AttentionPage />} />
          <Route path="quotes" element={<QuotesPage />} />
          <Route path="interest" element={<InterestPage />} />
          <Route path="agents" element={<AgentsPage />} />
          <Route path="disputes" element={<DisputesPage />} />
          <Route path="disputes/:id" element={<DisputeDetailPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="orders/:id" element={<OrderDetailPage />} />
          <Route path="pricing" element={<PricingPage />} />
          <Route path="memberships" element={<MembershipsPage />} />
          <Route path="memberships/:userId" element={<MemberDetailPage />} />
          <Route path="membership-payments" element={<MembershipPaymentsPage />} />
          <Route path="conversations" element={<ConversationsPage />} />
          <Route path="conversations/:userA/:userB" element={<ConversationThreadPage />} />
          <Route path="staff" element={<StaffPage />} />
          <Route path="prospects" element={<ProspectsPage />} />
          <Route path="lead-review" element={<LeadReviewPage />} />
          <Route path="lead-review/:searchId" element={<LeadQueuePage />} />
          <Route path="calls" element={<CallsPage />} />
          <Route path="searches" element={<SearchesPage />} />
          <Route path="funnel" element={<FunnelPage />} />
          <Route path="unfinished-signups" element={<UnfinishedSignupsPage />} />
          <Route path="visitors" element={<VisitorsPage />} />
          <Route path="likely-buyers" element={<LikelyBuyersPage />} />
          <Route path="demand" element={<DemandPage />} />
          <Route path="emails" element={<EmailLandingPage />} />
          <Route path="emails/compose" element={<EmailComposePage />} />
          <Route path="*" element={<Navigate replace to="/" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default AppRouter;
