import { createRoot } from "react-dom/client";
import "./index.css";
import { createBrowserRouter, RouterProvider } from "react-router";
import UserLayout from "./layout/user/UserLayout";
import AdminLayout from "./layout/admin/AdminLayout";
import StaffLayout from "./layout/staff/StaffLayout";
import HospitalAdminPage from "./page/adminPage/HospitalAdminPage";
import PlatformAdminLayout from "./layout/platform/PlatformAdminLayout";
import PlatformLoginPage from "./page/platformPage/PlatformLoginPage";
import PlatformOverviewPage from "./page/platformPage/PlatformOverviewPage";
import PlatformHospitalsPage from "./page/platformPage/PlatformHospitalsPage";
import PlatformWalletsPage from "./page/platformPage/PlatformWalletsPage";
import PlatformAccountsPage from "./page/platformPage/PlatformAccountsPage";
import PlatformPaymentsPage from "./page/platformPage/PlatformPaymentsPage";
import PlatformWithdrawalsPage from "./page/platformPage/PlatformWithdrawalsPage";
import PlatformFeeTiersPage from "./page/platformPage/PlatformFeeTiersPage";
import PlatformInvoicesPage from "./page/platformPage/PlatformInvoicesPage";
import PlatformHospitalStaffPage from "./page/platformPage/PlatformHospitalStaffPage";
import HospitalStaffPage from "./page/staffPage/HospitalStaffPage";
import UserHomePage from "./page/userPage/HomePage";
import HospitalPage from "./page/userPage/HospitalPage";
import HospitalPortalPage from "./page/userPage/HospitalPortalPage";
import LoginPage from "./page/userPage/LoginPage";
import PatientPortalPage from "./page/userPage/PatientPortalPage";
import PaymentPage from "./page/userPage/PaymentPage";
import MockGatewayPage from "./page/userPage/MockGatewayPage";
import VnpayReturnPage from "./page/userPage/VnpayReturnPage";
import RegisterPage from "./page/userPage/RegisterPage";
import ServicesPage from "./page/userPage/ServicesPage";
import { StrictMode, Suspense } from "react";
import Loading from "./components/fallback/Loading";
import NotFound from "./components/notfound/NotFound";
import { ToastProvider } from "./context/Toast.context";
import { AuthProvider } from "./context/Auth.context";
import { GoogleOAuthProvider } from "@react-oauth/google";

const router = createBrowserRouter([
  {
    path: "/login",
    Component: LoginPage,
  },
  {
    path: "/register",
    Component: RegisterPage,
  },
  {
    path: "/",
    Component: UserLayout,
    children: [
      {
        index: true,
        Component: UserHomePage,
      },
      {
        path: "hospital",
        Component: HospitalPage,
      },
      {
        path: "service",
        Component: ServicesPage,
      },
      {
        path: "services",
        Component: ServicesPage,
      },
      {
        path: "portal",
        Component: PatientPortalPage,
      },
      {
        path: "hospital-portal",
        Component: HospitalPortalPage,
      },
      {
        path: "payment",
        Component: PaymentPage,
      },
      {
        path: "payment/mock-gateway",
        Component: MockGatewayPage,
      },
      {
        path: "payment/vnpay-return",
        Component: VnpayReturnPage,
      },
      {
        path: "*",
        Component: NotFound,
      },
    ],
  },
  {
    path: "/platform-admin/login",
    Component: PlatformLoginPage,
  },
  {
    path: "/platform-admin",
    Component: PlatformAdminLayout,
    children: [
      { index: true, Component: PlatformOverviewPage },
      { path: "hospitals", Component: PlatformHospitalsPage },
      { path: "hospitals/:hospitalId/staff", Component: PlatformHospitalStaffPage },
      { path: "accounts", Component: PlatformAccountsPage },
      { path: "payments", Component: PlatformPaymentsPage },
      { path: "wallets", Component: PlatformWalletsPage },
      { path: "withdrawals", Component: PlatformWithdrawalsPage },
      { path: "fee-tiers", Component: PlatformFeeTiersPage },
      { path: "invoices", Component: PlatformInvoicesPage },
    ],
  },
  {
    path: "/hospital-admin/:hospitalId",
    Component: AdminLayout,
    children: [
      {
        index: true,
        element: <HospitalAdminPage section="overview" />,
      },
      {
        path: "hospital",
        element: <HospitalAdminPage section="hospital" />,
      },
      {
        path: "services",
        element: <HospitalAdminPage section="services" />,
      },
      {
        path: "policies",
        element: <HospitalAdminPage section="policies" />,
      },
      {
        path: "staff",
        element: <HospitalAdminPage section="staff" />,
      },
      {
        path: "schedules",
        element: <HospitalAdminPage section="schedules" />,
      },
      {
        path: "finance",
        element: <HospitalAdminPage section="finance" />,
      },
      {
        path: "audit",
        element: <HospitalAdminPage section="audit" />,
      },
    ],
  },
  {
    path: "/hospital-staff/:hospitalId",
    Component: StaffLayout,
    children: [
      {
        index: true,
        element: <HospitalStaffPage section="reception" />,
      },
      {
        path: "schedules",
        element: <HospitalStaffPage section="schedules" />,
      },
      {
        path: "services",
        element: <HospitalStaffPage section="services" />,
      },
      {
        path: "policies",
        element: <HospitalStaffPage section="policies" />,
      },
    ],
  },
]);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ""}>
      <Suspense fallback={<Loading />}>
        <ToastProvider>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </ToastProvider>
      </Suspense>
    </GoogleOAuthProvider>
  </StrictMode>,
);
