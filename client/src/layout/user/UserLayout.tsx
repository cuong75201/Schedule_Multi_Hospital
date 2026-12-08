import { Outlet } from "react-router";
import Footer from "./Footer";
import Header from "./Header";

const UserLayout = () => {
  return (
    <div
      className="bg-surface text-on-surface font-body min-h-256 flex flex-col"
      data-stitch-vh="min-h-[1024px]===min-h-screen"
    >
      <Header />
      <Outlet />
      <Footer />
    </div>
  );
};

export default UserLayout;
