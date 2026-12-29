import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BarChart3, FileText, LayoutDashboard, LogOut, MessageSquareText, PanelLeftClose, PanelLeftOpen, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import QuickProfileModal from "../components/QuickProfileModal";

const links = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/resumes", label: "Resume", icon: FileText },
  { to: "/interview/new", label: "Interview", icon: MessageSquareText },
  { to: "/analytics", label: "Analytics", icon: BarChart3 }
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem("hiresense_sidebar_collapsed") === "true"
  );
  const isLiveInterview = pathname !== "/interview/new" && /^\/interview\/[^/]+$/.test(pathname);

  useEffect(() => {
    localStorage.setItem("hiresense_sidebar_collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  const exit = () => {
    // A page with unsaved edits cancels beforeunload. Ask before logging out, while they can still be saved.
    const unsaved = !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    if (unsaved && !window.confirm("Log out and discard your unsaved changes?")) return;
    logout();
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-night text-white">
      <aside className={`fixed inset-y-0 left-0 z-30 hidden border-r border-white/10 bg-night/80 backdrop-blur-xl transition-[width,padding] duration-300 ease-in-out lg:block ${sidebarCollapsed ? "w-16 px-2 py-3" : "w-72 p-5"}`}>
        <div className={`flex ${sidebarCollapsed ? "flex-col" : "items-center"} gap-3`}>
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-cyan text-night">
            <Sparkles size={22} />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="font-semibold">HireSense AI</p>
              <p className="text-xs text-slate-500">Interview intelligence</p>
            </div>
          )}
          <button
            type="button"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!sidebarCollapsed}
            aria-controls="primary-sidebar-nav"
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-white/5 hover:text-white"
          >
            {sidebarCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
          </button>
        </div>

        <nav id="primary-sidebar-nav" className={`space-y-2 ${sidebarCollapsed ? "mt-8" : "mt-10"}`}>
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              title={sidebarCollapsed ? label : undefined}
              aria-label={label}
              className={({ isActive }) =>
                `flex items-center rounded-md py-3 text-sm transition ${sidebarCollapsed ? "justify-center px-2" : "gap-3 px-3"} ${isActive ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"}`
              }
            >
              <Icon size={18} />
              <span className={sidebarCollapsed ? "sr-only" : ""}>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className={`absolute bottom-20 border-t border-slate-800 pt-3 ${sidebarCollapsed ? "left-2 right-2" : "left-5 right-5"}`}>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setProfileOpen(true)}
            title={sidebarCollapsed ? user?.name || "Open profile" : undefined}
            aria-label="Open profile"
            className={`flex w-full items-center rounded-md p-2 text-left transition hover:bg-white/5 ${sidebarCollapsed ? "justify-center" : "gap-3"}`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-cyan/30 bg-cyan/10 text-sm font-semibold text-cyan">
              {(user?.name || "Candidate").trim().charAt(0).toUpperCase()}
            </span>
            <span className={sidebarCollapsed ? "sr-only" : "min-w-0"}>
              <span className="block truncate text-sm font-medium text-white">{user?.name || "Candidate"}</span>
              <span className="block truncate text-xs text-slate-500">{user?.targetRole || "Full Stack Developer"}</span>
            </span>
          </button>
        </div>

        <button
          onClick={exit}
          title={sidebarCollapsed ? "Logout" : undefined}
          aria-label="Logout"
          className={`btn-secondary absolute bottom-5 ${sidebarCollapsed ? "left-2 right-2 justify-center px-2" : "left-5 right-5"}`}
        >
          <LogOut size={18} /> <span className={sidebarCollapsed ? "sr-only" : ""}>Logout</span>
        </button>
      </aside>

      <div className={`transition-[padding] duration-300 ease-in-out ${sidebarCollapsed ? "lg:pl-16" : "lg:pl-72"}`}>
        <header className="sticky top-0 z-30 border-b border-white/10 bg-night/80 px-5 py-4 backdrop-blur-xl lg:hidden">
          <nav className="grid grid-cols-4 gap-2">
            {links.map(({ to, icon: Icon }) => (
              <NavLink key={to} to={to} className={({ isActive }) => `flex justify-center rounded-md border border-white/10 py-2 ${isActive ? "bg-white/10 text-cyan" : "text-slate-400"}`}>
                <Icon size={18} />
              </NavLink>
            ))}
          </nav>
        </header>

        <main className={`mx-auto px-5 py-8 ${isLiveInterview ? "max-w-none" : "max-w-7xl"}`}>
          <Outlet />
        </main>
      </div>

      {profileOpen && <QuickProfileModal onClose={() => setProfileOpen(false)} />}
    </div>
  );
}
