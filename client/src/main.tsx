import { createRoot } from "react-dom/client";
import "./index.css";
import { createBrowserRouter, RouterProvider } from "react-router";
import UserLayout from "./layout/user/UserLayout";
import AdminLayout from "./layout/admin/AdminLayout";
import HospitalAdminPage from "./page/adminPage/HospitalAdminPage";
import UserHomePage from "./page/userPage/HomePage";
import HospitalPage from "./page/userPage/HospitalPage";
import HospitalPortalPage from "./page/userPage/HospitalPortalPage";
import LoginPage from "./page/userPage/LoginPage";
import PatientPortalPage from "./page/userPage/PatientPortalPage";
import PaymentPage from "./page/userPage/PaymentPage";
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
        path: "*",
        Component: NotFound,
      },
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
