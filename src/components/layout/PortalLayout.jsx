import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  BookOpenCheck,
  Code2,
  Database,
  GitBranch,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useSingaari } from "../../singaari/SingaariContext";
import FriendlyMatchPresenceWatcher from "../friendly/FriendlyMatchPresenceWatcher";

const ADMIN_NAV = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/students", label: "Students", icon: Users },
  { to: "/admin/quizzes", label: "Quizzes", icon: BookOpenCheck },
  { to: "/admin/question-bank", label: "Question Bank", icon: Database },
  { to: "/admin/courses", label: "Courses", icon: BookOpen },
  { to: "/admin/roadmap", label: "Roadmaps", icon: GitBranch },
  { to: "/admin/results/quiz", label: "Quiz Results", icon: BarChart3 },
  { to: "/admin/results/student", label: "Student Results", icon: UserCheck },
];

const STUDENT_NAV = [
  { to: "/student", label: "Allotted Quizzes", icon: GraduationCap, end: true, tour: "nav-dashboard" },
  { to: "/student/courses", label: "Courses", icon: BookOpen, tour: "nav-courses" },
  { to: "/student/roadmap", label: "Roadmap", icon: GitBranch, tour: "nav-roadmap" },
  { to: "/student/friendly-match", label: "Friendly Match", icon: Swords, tour: "nav-match" },
  { to: "/student/mcq-practice", label: "MCQ Practice", icon: ListChecks, tour: "nav-mcq" },
  { to: "/student/practice", label: "Coding Practice", icon: Code2, tour: "nav-java" },
  { to: "/student/sql-practice", label: "SQL Practice", icon: Database, tour: "nav-sql" },
  { to: "/student/results", label: "My Results", icon: BarChart3, tour: "nav-results" },
  { to: "/student/leaderboard", label: "Leaderboard", icon: Trophy, tour: "nav-leaderboard" },
  { to: "/student/singaari", label: "Singaari Buddy", icon: Sparkles, tour: "nav-singaari" },
  { to: "/student/profile", label: "My Profile", icon: User, tour: "nav-profile" },
];

export default function PortalLayout({ title, subtitle, actions, children }) {
  const { user, logout } = useAuth();
  const singaari = useSingaari();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(() => {
    try {
      const saved = window.localStorage.getItem("sai_portal_sidebar_open");
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });

  const toggleDesktopSidebar = () => {
    setDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("sai_portal_sidebar_open", String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleEsc = (e) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleEsc);
    };
  }, [mobileOpen]);

  const navItems = user?.role === "admin" ? ADMIN_NAV : STUDENT_NAV;

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const SidebarContent = ({ collapsed = false, showMobileClose = false }) => (
    <div className="flex h-full flex-col justify-between overflow-hidden bg-gradient-to-b from-white via-sky-50/50 to-blue-100/60 text-slate-800">
      <div className="flex min-h-0 flex-1 flex-col">
        <div
          className={`flex shrink-0 items-center border-b border-sky-200/70 lg:h-[72px] ${
            collapsed ? "justify-center px-2" : "justify-between gap-2 px-4 py-3.5"
          }`}
        >
          <div className={`flex min-w-0 items-center ${collapsed ? "justify-center" : "gap-2.5"}`}>
            <div
              title={collapsed ? "Quiz Portal for Sai" : undefined}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/25"
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-extrabold leading-tight tracking-tight text-slate-900">
                  Quiz Portal for Sai
                </p>
                <p className="truncate text-[10.5px] font-bold uppercase tracking-wider text-sky-700">
                  {user?.role === "admin" ? "Admin Console" : "Student Portal"}
                </p>
              </div>
            )}
          </div>
          {showMobileClose && (
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileOpen(false)}
              className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg border border-sky-200/70 bg-white/90 p-1.5 text-slate-600 hover:bg-sky-50 hover:text-slate-900 lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav
          className={`flex-1 space-y-1 overflow-y-auto py-2.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${
            collapsed ? "px-2" : "px-3"
          }`}
          aria-label="Primary navigation"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                data-singaari-tour={item.tour || undefined}
                title={collapsed ? item.label : undefined}
                aria-label={item.label}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `group flex min-h-[38px] items-center rounded-xl text-sm font-semibold transition-all duration-150 ${
                    collapsed ? "justify-center px-0 py-2" : "gap-3 px-3.5 py-2"
                  } ${
                    isActive
                      ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/20"
                      : "text-slate-600 hover:bg-white/85 hover:text-sky-900 hover:shadow-2xs"
                  }`
                }
              >
                <Icon className="h-4.5 w-4.5 shrink-0 transition-transform duration-150 group-hover:scale-110" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className={`shrink-0 border-t border-sky-200/70 ${collapsed ? "px-2 py-3" : "px-3.5 py-3"}`}>
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <div
              title={`${user?.name || ""} (${user?.email || ""})`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-200 bg-white text-xs font-extrabold text-sky-800 shadow-2xs"
            >
              {user?.name?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-200/80 bg-white text-slate-700 shadow-2xs transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            {user?.role === "student" && singaari?.state?.settings?.avatar_hidden && (
              <button
                type="button"
                onClick={() => {
                  singaari.updateSettings?.({ avatar_hidden: false });
                  singaari.openPanel?.("today");
                }}
                className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition-colors hover:bg-indigo-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Show Singaari
              </button>
            )}
            <div className="mb-2.5 rounded-xl border border-sky-100 bg-white/90 px-3 py-2.5 shadow-2xs">
              <p className="truncate text-sm font-bold leading-tight text-slate-900">{user?.name}</p>
              <p className="truncate text-xs text-slate-500">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200/80 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="portal-canvas min-h-screen lg:flex">
      {/* Desktop Sidebar (Open / Mini Icon Rail) */}
      <aside
        className={`hidden border-r border-sky-200/70 bg-white transition-all duration-200 lg:fixed lg:inset-y-0 lg:z-40 lg:flex lg:flex-col ${
          desktopSidebarOpen ? "lg:w-64" : "lg:w-[72px]"
        }`}
      >
        <div className="h-full w-full">
          <SidebarContent collapsed={!desktopSidebarOpen} />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="animate-fade-in fixed inset-0 bg-sky-950/25 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="animate-slide-in-left relative flex w-72 max-w-[85vw] flex-col border-r border-sky-100 bg-white shadow-2xl">
            <SidebarContent collapsed={false} showMobileClose={true} />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-all duration-200 ${
          desktopSidebarOpen ? "lg:pl-64" : "lg:pl-[72px]"
        }`}
      >
        <header className="sticky top-0 z-30 border-b border-sky-200/70 bg-white/95 shadow-2xs backdrop-blur-md lg:flex lg:min-h-[72px] lg:items-center">
          <div className="flex w-full flex-col gap-2 px-3 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-3 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:min-w-[240px] sm:gap-3">
              {/* Mobile menu toggle */}
              <button
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(true)}
                className="inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-xl border border-sky-200/90 bg-sky-50/70 p-2 text-sky-800 shadow-2xs transition-colors hover:bg-sky-100 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              {/* Desktop sidebar open/close toggle */}
              <button
                type="button"
                aria-label={desktopSidebarOpen ? "Close sidebar" : "Open sidebar"}
                aria-expanded={desktopSidebarOpen}
                title={desktopSidebarOpen ? "Close sidebar" : "Open sidebar"}
                onClick={toggleDesktopSidebar}
                className="hidden shrink-0 rounded-xl border border-sky-200 bg-white p-2 text-sky-800 shadow-sm transition-colors hover:bg-sky-50 lg:inline-flex"
              >
                {desktopSidebarOpen ? (
                  <PanelLeftClose className="h-5 w-5" />
                ) : (
                  <PanelLeftOpen className="h-5 w-5" />
                )}
              </button>

              <div className="min-w-0 flex-1">
                <h1 className="truncate text-base font-extrabold tracking-tight text-slate-900 sm:text-xl">
                  {title}
                </h1>
                {subtitle && (
                  <p className="line-clamp-1 text-[11px] font-medium text-slate-500 sm:text-sm">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            {actions && (
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 sm:justify-end sm:gap-2">
                {actions}
              </div>
            )}
          </div>
        </header>

        <main className="animate-fade-in-up w-full min-w-0 flex-1 px-2.5 py-3.5 sm:px-6 sm:py-6 lg:px-8">
          {children}
        </main>
      </div>
      <FriendlyMatchPresenceWatcher enabled={user?.role === "student"} />
    </div>
  );
}
