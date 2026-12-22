import axios from "axios";
import { useEffect, useState } from "react";
import { Navigate, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bike,
  Car,
  ClipboardList,
  CreditCard,
  FileCheck2,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Truck,
  Users,
  X,
} from "lucide-react";
import BikeDeliveryManagement from "../office/BikeDeliveryManagement";
import BookingManagement from "../office/BookingManagement";
import DocumentReview from "../office/DocumentReview";
import DriverManagement from "../office/DriverManagement";
import FinancePayments from "../office/FinancePayments";
import HaulageManagement from "../office/HaulageManagement";
import MarketingGrowth from "../office/MarketingGrowth";
import OfficeOverview from "../office/OfficeOverview";
import PricingTariffs from "../office/PricingTariffs";
import ReportsAnalytics from "../office/ReportsAnalytics";
import RiderManagement from "../office/RiderManagement";
import SafetyCompliance from "../office/SafetyCompliance";
import SupportHub from "../office/SupportHub";
import SystemAdmin from "../office/SystemAdmin";
import { InlineNotice } from "../office/shared";
import { formatLabel, hasPermission, officeApi } from "../office/utils";

function OfficeLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    sessionStorage.removeItem("officeToken");
    try {
      const response = await axios.post(`${officeApi}/auth/login`, { email, password });
      sessionStorage.setItem("officeToken", response.data.token);
      navigate("/office", { replace: true });
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Backend Office sign-in failed. Check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  if (sessionStorage.getItem("officeToken")) {
    return <Navigate to="/office" replace />;
  }

  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-12">
      <section className="mx-auto mt-8 max-w-md rounded-2xl bg-white p-8 shadow-lg ring-1 ring-slate-200">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-[#800000] p-3 text-white">
            <ShieldCheck size={24} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">TagRide Back Office</h1>
            <p className="text-sm text-slate-500">Rides · Bike Delivery · Haulage Control Centre</p>
          </div>
        </div>
        <form className="space-y-4" onSubmit={submit}>
          <label className="block text-sm font-medium text-slate-700">
            Work email
            <input
              autoComplete="username"
              className="mt-1 h-12 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Password
            <input
              autoComplete="current-password"
              className="mt-1 h-12 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          {error && <InlineNotice>{error}</InlineNotice>}
          <button
            className="flex h-12 w-full items-center justify-center rounded-lg bg-[#800000] font-semibold text-white transition hover:bg-[#5c0009] disabled:opacity-60"
            disabled={loading}
            type="submit"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}

function OfficeGuard() {
  const navigate = useNavigate();
  const [staff, setStaff] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!sessionStorage.getItem("officeToken")) {
      navigate("/office/login", { replace: true });
      return;
    }
    setLoadError("");
    axios
      .get(`${officeApi}/auth/me`)
      .then((response) => setStaff(response.data.staff))
      .catch((requestError) => {
        if (requestError.response?.status === 401) {
          sessionStorage.removeItem("officeToken");
          navigate("/office/login", { replace: true });
          return;
        }
        setLoadError(
          requestError.response?.data?.message ||
            "Could not verify the Backend Office session. Check your connection."
        );
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center bg-slate-100 text-slate-600">
        Checking staff session…
      </div>
    );
  }
  if (loadError) {
    return (
      <main className="grid min-h-dvh place-items-center bg-slate-100 p-6">
        <section className="max-w-md rounded-xl bg-white p-6 shadow ring-1 ring-slate-200">
          <InlineNotice>{loadError}</InlineNotice>
          <button
            className="mt-4 h-11 rounded-lg bg-[#800000] px-4 font-semibold text-white transition hover:bg-[#5c0009]"
            onClick={() => window.location.reload()}
            type="button"
          >
            Retry
          </button>
        </section>
      </main>
    );
  }
  if (!staff) return null;
  return <OfficeShell staff={staff} />;
}

function OfficeShell({ staff }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [signOutError, setSignOutError] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const signOut = async () => {
    setSignOutError("");
    try {
      await axios.post(`${officeApi}/auth/logout`);
      sessionStorage.removeItem("officeToken");
      navigate("/office/login", { replace: true });
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        sessionStorage.removeItem("officeToken");
        navigate("/office/login", { replace: true });
        return;
      }
      setSignOutError("Sign-out could not be confirmed. Reconnect and retry.");
    }
  };

  const navGroups = [
    {
      label: "Operations",
      items: [
        { to: "/office", label: "Live Dashboard", icon: LayoutDashboard, perm: "office:overview:read", end: true },
        { to: "/office/bookings", label: "Trips & Bookings", icon: ClipboardList, perm: "office:bookings:read" },
        { to: "/office/riders", label: "Riders & Customers", icon: Users, perm: "office:riders:read" },
      ],
    },
    {
      label: "Fleet & Services",
      items: [
        { to: "/office/drivers", label: "Car Drivers", icon: Car, perm: "office:drivers:read" },
        { to: "/office/documents", label: "Document Review", icon: FileCheck2, perm: "office:drivers:review" },
        { to: "/office/bikes", label: "Bike Delivery", icon: Bike, perm: "office:bikes:read" },
        { to: "/office/haulage", label: "Haulage & Waybills", icon: Truck, perm: "office:haulage:read" },
      ],
    },
    {
      label: "Commercial",
      items: [
        { to: "/office/finance", label: "Finance & Payments", icon: CreditCard, perm: "office:finance:read" },
        { to: "/office/pricing", label: "Pricing & Tariffs", icon: Tag, perm: "office:pricing:read" },
        { to: "/office/marketing", label: "Marketing & Growth", icon: Megaphone, perm: "office:marketing:read" },
        { to: "/office/reports", label: "Reports & Analytics", icon: BarChart3, perm: "office:reports:read" },
      ],
    },
    {
      label: "Compliance & Admin",
      items: [
        { to: "/office/safety", label: "Safety & Compliance", icon: ShieldAlert, perm: "office:safety:read" },
        { to: "/office/support", label: "Support & Disputes", icon: LifeBuoy, perm: "office:support:read" },
        { to: "/office/admin", label: "System Admin", icon: Settings, perm: "office:admin:read" },
      ],
    },
  ];

  const renderPage = () => {
    if (pathname.startsWith("/office/riders")) {
      return hasPermission(staff, "office:riders:read") ? <RiderManagement staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/drivers")) {
      return hasPermission(staff, "office:drivers:read") ? <DriverManagement staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/documents")) {
      return hasPermission(staff, "office:drivers:review") ? <DocumentReview /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/bikes")) {
      return hasPermission(staff, "office:bikes:read") ? <BikeDeliveryManagement staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/haulage")) {
      return hasPermission(staff, "office:haulage:read") ? <HaulageManagement staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/bookings")) {
      return hasPermission(staff, "office:bookings:read") ? <BookingManagement staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/finance")) {
      return hasPermission(staff, "office:finance:read") ? <FinancePayments staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/pricing")) {
      return hasPermission(staff, "office:pricing:read") ? <PricingTariffs staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/safety")) {
      return hasPermission(staff, "office:safety:read") ? <SafetyCompliance staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/support")) {
      return hasPermission(staff, "office:support:read") ? <SupportHub staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/marketing")) {
      return hasPermission(staff, "office:marketing:read") ? <MarketingGrowth staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/reports")) {
      return hasPermission(staff, "office:reports:read") ? <ReportsAnalytics staff={staff} /> : <Navigate to="/office" replace />;
    }
    if (pathname.startsWith("/office/admin")) {
      return hasPermission(staff, "office:admin:read") ? <SystemAdmin staff={staff} /> : <Navigate to="/office" replace />;
    }
    return <OfficeOverview staff={staff} />;
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-[#800000] p-2 text-white">
            <ShieldCheck size={20} aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">TagRide Portal</p>
            <p className="text-[11px] text-slate-400">Back Office Control Centre</p>
          </div>
        </div>
        <button
          aria-label="Close navigation"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          type="button"
        >
          <X size={18} />
        </button>
      </div>
      <nav aria-label="Back Office navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) => hasPermission(staff, item.perm));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {group.label}
              </p>
              <div className="mt-1.5 space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                          isActive
                            ? "bg-[#800000] text-white shadow-sm"
                            : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                        }`
                      }
                      end={item.end}
                      key={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      to={item.to}
                    >
                      <Icon size={16} aria-hidden="true" />
                      {item.label}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-slate-800 p-4">
        <p className="truncate text-sm font-semibold text-white">{staff.name}</p>
        <p className="truncate text-xs text-slate-400">
          {formatLabel(staff.role)} · {formatLabel(staff.department || "operations")}
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-slate-100 text-slate-900">
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[85vw]">{sidebarContent}</div>
          <button
            aria-label="Dismiss menu"
            className="flex-1 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
            type="button"
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex items-center justify-between gap-4 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <button
                aria-label="Open navigation"
                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
                onClick={() => setMobileMenuOpen(true)}
                type="button"
              >
                <Menu size={18} />
              </button>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#800000]">
                  TagRide · Rides · Bike Delivery · Haulage
                </p>
                <h1 className="text-lg font-bold text-slate-900">Back Office Control Centre</h1>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm font-semibold text-slate-900">{staff.name}</p>
                <p className="text-xs text-slate-500">{formatLabel(staff.role)}</p>
              </div>
              <button
                className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium transition hover:bg-slate-50"
                onClick={signOut}
                type="button"
              >
                <LogOut size={15} aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 p-5">
          {signOutError && <InlineNotice>{signOutError}</InlineNotice>}
          {renderPage()}
        </main>
      </div>
    </div>
  );
}

export default function BackendOffice() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const loginPage = pathname === "/office/login" || pathname === "/office/login/";

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Back Office Portal | TagRide";
    return () => {
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    if (!loginPage && !sessionStorage.getItem("officeToken")) {
      navigate("/office/login", { replace: true });
    }
  }, [loginPage, navigate]);

  return loginPage ? <OfficeLogin /> : <OfficeGuard />;
}
