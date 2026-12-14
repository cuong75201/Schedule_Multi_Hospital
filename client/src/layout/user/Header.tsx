import { BriefcaseMedical, LogOut, ShieldCheck, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { useAuth } from "@/context/Auth.context";

const navigationItems = [
  { id: "booking-hero", label: "Đặt lịch khám" },
  { id: "hospitals-section", label: "Bệnh viện" },
  { id: "services-section", label: "Dịch vụ & Khoa" },
  { id: "hospital-partnership", label: "Hợp tác bệnh viện" },
] as const;

export default function Header() {
  const headerRef = useRef<HTMLElement>(null);
  const [activeSection, setActiveSection] = useState<string>("booking-hero");
  const { pathname } = useLocation();
  const { user, loading: authLoading, logout } = useAuth();
  const isHomePage = pathname === "/";
  const isHospitalPage = pathname === "/hospital";
  const isServicesPage = pathname === "/service" || pathname === "/services";

  useEffect(() => {
    if (!isHomePage) return;
    const sections = navigationItems
      .map(({ id }) => document.getElementById(id))
      .filter((section) => section !== null);
    const first = sections[0];
    const last = sections.at(-1);
    if (!first || !last) return;

    let frame: number | null = null;
    const updateActiveSection = () => {
      frame = null;
      const activationTop = (headerRef.current?.getBoundingClientRect().bottom ?? 0) + 8;
      const scrollHeight = document.documentElement.scrollHeight;
      const atPageEnd = scrollHeight > window.innerHeight
        && scrollHeight - window.scrollY - window.innerHeight <= 2;

      if (atPageEnd) {
        // Ở đáy trang, đích của liên kết có thể hiện mà không lên sát header.
        const target = sections.find(({ id }) => window.location.hash === `#${id}`);
        const targetTop = target?.getBoundingClientRect().top;
        if (target && targetTop !== undefined && targetTop >= activationTop && targetTop < window.innerHeight) {
          setActiveSection(target.id);
          return;
        }

        if (last.getBoundingClientRect().top < window.innerHeight) {
          setActiveSection(last.id);
          return;
        }
      }

      let active = first;
      for (const section of sections) {
        if (section.getBoundingClientRect().top > activationTop) break;
        active = section;
      }
      setActiveSection(active.id);
    };

    const scheduleUpdate = () => {
      if (frame === null) frame = window.requestAnimationFrame(updateActiveSection);
    };

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    window.addEventListener("hashchange", scheduleUpdate);
    scheduleUpdate();

    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("hashchange", scheduleUpdate);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [isHomePage]);

  const renderNavLink = ({ id, label }: (typeof navigationItems)[number], extraClassName = "") => {
    const isActive = isHomePage
      ? activeSection === id
      : (isHospitalPage && id === "hospitals-section") ||
        (isServicesPage && id === "services-section");
    const activeHref = isHomePage
      ? `#${id}`
      : isHospitalPage
        ? "#hospital-master-detail"
        : "#service-master-detail";
    const linkProps = {
      className: `whitespace-nowrap shrink-0 font-label transition-colors duration-state-change ${extraClassName} ${isActive ? "text-primary" : "text-on-surface-variant hover:text-on-surface"}`,
      "data-design-text-token": "label-lg",
      "aria-current": isActive ? "location" as const : undefined,
    };
    return isHomePage || isActive ? (
      <a key={id} href={activeHref} {...linkProps}>{label}</a>
    ) : (
      <Link key={id} to={`/#${id}`} {...linkProps}>{label}</Link>
    );
  };

  return (
    <header ref={headerRef} className="sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant">
      <div className="max-w-310 mx-auto px-page-margin h-16 flex items-center justify-between gap-3 lg:gap-4">
        <Link
          to="/"
          className="flex items-center gap-gutter-sm shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md"
        >
          <span className="w-9 h-9 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0">
            <BriefcaseMedical size={20} aria-hidden="true" />
          </span>
          <span className="flex flex-col">
            <span
              className="font-headline text-title-lg text-on-surface leading-none whitespace-nowrap"
              data-design-text-token="title-lg"
            >
              CarePath
            </span>
            <span
              className="hidden 2xl:block font-body text-body-sm text-on-surface-variant whitespace-nowrap"
              data-design-text-token="body-sm"
            >
              Nền tảng kết nối đặt lịch đa bệnh viện
            </span>
          </span>
        </Link>

        <nav
          aria-label="Điều hướng chính"
          className="hidden lg:flex items-center gap-4 xl:gap-gutter-lg min-w-0"
        >
          {navigationItems.map((item) => renderNavLink(item, "text-label-md xl:text-label-lg"))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <>
              {user.isVerified === true && (
                <span className="hidden xl:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full bg-success-container px-3 py-1 font-label text-label-md text-on-success-container">
                  <ShieldCheck size={16} className="shrink-0" aria-hidden="true" />
                  <span>Đã xác thực OTP</span>
                </span>
              )}
              <Link
                to="/portal"
                className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-outline-variant bg-surface-container-low px-3 sm:px-gutter-md font-label text-label-md sm:text-label-lg text-on-surface no-underline hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-state-change ease-state-change"
              >
                <User size={16} className="shrink-0 text-primary" aria-hidden="true" />
                <span className="max-w-28 sm:max-w-36 truncate">{user.username}</span>
              </Link>
              <button
                type="button"
                aria-label="Đăng xuất"
                onClick={logout}
                className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-outline-variant bg-surface-container-low px-3 sm:px-gutter-md font-label text-label-md sm:text-label-lg text-on-surface hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-state-change ease-state-change cursor-pointer"
              >
                <LogOut size={16} className="shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </>
          ) : authLoading ? null : (
            <>
              <Link
                to="/register"
                data-component-id="button-secondary"
                data-component-type="button"
                data-component-variant="secondary"
                className="inline-flex items-center justify-center gap-gutter-sm whitespace-nowrap shrink-0 px-3 sm:px-gutter-md py-2 sm:py-2.5 rounded-md bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-md sm:text-label-lg no-underline hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-state-change ease-state-change"
              >
                <span data-design-text-token="label-lg">Đăng ký</span>
              </Link>

              <Link
                to="/login"
                data-component-id="button-primary"
                data-component-type="button"
                data-component-variant="primary"
                className="inline-flex items-center justify-center gap-gutter-sm whitespace-nowrap shrink-0 px-3 sm:px-gutter-md py-2 sm:py-2.5 rounded-md bg-primary text-on-primary font-label text-label-md sm:text-label-lg no-underline hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-state-change ease-state-change"
              >
                <span data-design-text-token="label-lg">Đăng nhập</span>
              </Link>
            </>
          )}
        </div>
      </div>

      <nav
        aria-label="Điều hướng chính di động"
        className="lg:hidden border-t border-surface-container"
      >
        <div className="max-w-310 mx-auto px-page-margin h-11 flex items-center gap-5 overflow-x-auto">
          {navigationItems.map((item) => renderNavLink(item, "text-label-md"))}
        </div>
      </nav>
    </header>
  );
}
