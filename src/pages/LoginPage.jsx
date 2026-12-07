import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  GraduationCap,
  Layers,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui/Common";

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: "Fullscreen Anti-Malpractice Proctoring",
    description:
      "Tab-switch detection, fullscreen lock, and clipboard blocking protect exam integrity.",
    tone: "bg-sky-100 text-sky-700 border-sky-200",
  },
  {
    icon: Layers,
    title: "Four Versatile Question Formats",
    description:
      "MCQ, Fill-in-the-Blank, Match the Following, and True/False with automated grading.",
    tone: "bg-blue-100 text-blue-700 border-blue-200",
  },
  {
    icon: Database,
    title: "Subject-Grouped Question Bank & Random Pools",
    description:
      "Bulk upload via Excel or CSV and serve randomized subsets across multiple attempts.",
    tone: "bg-emerald-100 text-emerald-700 border-emerald-200",
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Please enter both email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({
        email: email.trim(),
        password,
        expectedRole: role,
      });
      navigate(user.role === "admin" ? "/admin" : "/student", { replace: true });
    } catch (err) {
      setError(err.message || "Unable to sign in. Please check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const fillAdminDemo = () => {
    setRole("admin");
    setEmail("admin@quizportal.com");
    setPassword("Admin@12345");
    setError("");
  };

  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-12">
      {/* Left Light-Blue Gradient Showcase (Desktop) */}
      <div className="relative hidden overflow-hidden border-r border-sky-100 bg-gradient-to-br from-white via-sky-50 to-blue-100/90 px-10 py-12 text-slate-900 lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:col-span-7 xl:px-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.2),transparent_50%),radial-gradient(circle_at_85%_80%,rgba(59,130,246,0.16),transparent_50%)]"
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/25">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-slate-900">
              Quiz Portal for Sai
            </span>
            <p className="text-xs font-semibold text-sky-700">Proctored Assessment Suite</p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-xl space-y-8 py-12">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white/90 px-3 py-1 text-xs font-semibold text-sky-800 shadow-sm">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              High-Integrity Academic Testing
            </span>
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-slate-900 xl:text-4xl">
              Seamless assessments for educators, focused exam rooms for students.
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 xl:text-base">
              Manage student cohorts, author rich multi-format question banks, and run
              strictly proctored full-screen exams with instant analytics.
            </p>
          </div>

          <div className="space-y-3.5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-4 rounded-2xl border border-sky-200/70 bg-white/85 p-4 shadow-sm backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:shadow-md"
                >
                  <div className={`shrink-0 rounded-xl border p-2.5 ${item.tone}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="relative z-10 text-xs font-medium text-slate-500">
          Built for reliable desktop, tablet, and mobile evaluation workflows.
        </p>
      </div>

      {/* Right Sign-In Column */}
      <div className="portal-canvas flex min-h-screen flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-6 xl:col-span-5">
        <div className="animate-fade-in-up mx-auto w-full max-w-md">
          {/* Mobile/Tablet Brand Header */}
          <div className="mb-7 text-center lg:text-left">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/25 lg:hidden">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <p className="mb-1 text-sm font-bold uppercase tracking-wider text-sky-700 lg:hidden">
              Quiz Portal for Sai
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Welcome back
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Choose your portal and sign in to continue.
            </p>
          </div>

          <div className="rounded-2xl border border-sky-100 bg-white p-6 shadow-xl shadow-sky-900/[0.06] sm:p-8">
            {/* Role Switcher */}
            <div
              role="tablist"
              aria-label="Select login portal"
              className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl border border-sky-100 bg-sky-50/70 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={role === "student"}
                onClick={() => {
                  setRole("student");
                  setError("");
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-all duration-150 ${
                  role === "student"
                    ? "bg-white text-sky-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <GraduationCap className="h-4 w-4" />
                <span>Student</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={role === "admin"}
                onClick={() => {
                  setRole("admin");
                  setError("");
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-all duration-150 ${
                  role === "admin"
                    ? "bg-white text-sky-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Admin</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {error && (
                <div
                  role="alert"
                  className="animate-fade-in rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
                >
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={role === "admin" ? "admin@quizportal.com" : "student@example.com"}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 transition-colors placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 transition-colors placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-sky-50 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" loading={submitting} className="w-full" size="lg">
                Sign in as {role === "admin" ? "Administrator" : "Student"}
              </Button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500">
              {role === "admin" ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>Default dev admin: admin@quizportal.com</span>
                  <button
                    type="button"
                    onClick={fillAdminDemo}
                    className="font-semibold text-sky-700 hover:underline"
                  >
                    Fill credentials
                  </button>
                </div>
              ) : (
                <p>
                  Students receive their login email and initial password when registered by the
                  administrator.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
