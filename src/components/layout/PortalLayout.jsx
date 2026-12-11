import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  BookOpenCheck,
  Code2,
  Database,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Trophy,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const ADMIN_NAV = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/students", label: "Students", icon: Users },
  { to: "/admin/quizzes", label: "Quizzes", icon: BookOpenCheck },
  { to: "/admin/question-bank", label: "Question Bank", icon: Database },
  { to: "/admin/courses", label: "Courses", icon: BookOpen },
  { to: "/admin/results/quiz", label: "Quiz Results", icon: BarChart3 },
  { to: "/admin/results/student", label: "Student Results", icon: UserCheck },
];

const STUDENT_NAV = [
  { to: "/student", label: "Allotted Quizzes", icon: GraduationCap, end: true },
  { to: "/student/courses", label: "Courses", icon: BookOpen },
  { to: "/student/mcq-practice", label: "MCQ Practice", icon: ListChecks },
  { to: "/student/practice", label: "Coding Practice", icon: Code2 },
  { to: "/student/sql-practice", label: "SQL Practice", icon: Database },
  { to: "/student/results", label: "My Results", icon: BarChart3 },
  { to: "/student/leaderboard", label: "Leaderboard", icon: Trophy },
  { to: "/student/profile", label: "My Profile", icon: User },
];

export default function PortalLayout({ title, subtitle, actions, children }) {
  const { user, logout } = useAuth();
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

  const SidebarContent = ({ showDesktopCollapse = false, showMobileClose = false }) => (
    <div className="flex h-full flex-col justify-between overflow-y-auto bg-gradient-to-b from-white via-sky-50/50 to-blue-100/60 text-slate-800">
      <div>
        <div className="flex items-center justify-between gap-2 border-b border-sky-100 px-4 py-4 sm:px-5 sm:py-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight tracking-tight text-slate-900">
                Quiz Portal for Sai
              </p>
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-sky-700">
                {user?.role === "admin" ? "Admin Console" : "Student Portal"}
              </p>
            </div>
          </div>
          {showDesktopCollapse && (
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              aria-label="Collapse sidebar"
              title="Close sidebar"
              className="hidden shrink-0 rounded-lg border border-sky-200/70 bg-white/80 p-1.5 text-slate-500 transition-colors hover:bg-sky-100 hover:text-sky-900 lg:inline-flex"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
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

        <nav className="space-y-1.5 p-3.5" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `group flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all duration-150 ${
                    isActive
                      ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/20"
                      : "text-slate-600 hover:bg-white/80 hover:text-sky-900 hover:shadow-sm"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-sky-100 p-4">
        <div className="mb-3 rounded-xl border border-sky-100 bg-white/90 p-3 shadow-sm">
          <p className="truncate text-sm font-bold text-slate-900">{user?.name}</p>
          <p className="truncate text-xs text-slate-500">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200/80 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="portal-canvas min-h-screen lg:flex">
      {/* Desktop Sidebar (Open/Closeable) */}
      <aside
        className={`hidden bg-white transition-all duration-200 lg:fixed lg:inset-y-0 lg:z-40 lg:flex lg:flex-col ${
          desktopSidebarOpen
            ? "lg:w-64 lg:border-r lg:border-sky-100"
            : "lg:w-0 lg:overflow-hidden lg:border-r-0"
        }`}
      >
        <div className="h-full w-64">
          <SidebarContent showDesktopCollapse={true} />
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
            <SidebarContent showDesktopCollapse={false} showMobileClose={true} />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-all duration-200 ${
          desktopSidebarOpen ? "lg:pl-64" : "lg:pl-0"
        }`}
      >
        <header className="sticky top-0 z-30 border-b border-sky-200/70 bg-white/95 shadow-2xs backdrop-blur-md">
          <div className="flex w-full flex-col gap-2 px-3 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-3.5 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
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
    </div>
  );
}
