import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart2,
  Check,
  Copy,
  Edit3,
  KeyRound,
  Mail,
  Phone,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, EmptyState, Modal, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { adminApi } from "../../services/api";

function getInitials(name = "") {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "ST"
  );
}

export default function AdminStudentsPage() {
  const { addToast } = useToast();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Add Student Modal
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [saving, setSaving] = useState(false);

  // Edit Student Modal
  const [editStudent, setEditStudent] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "" });
  const [updating, setUpdating] = useState(false);

  // Credentials Reveal Modal
  const [credentials, setCredentials] = useState(null);
  const [copied, setCopied] = useState(false);

  const fetchStudents = useCallback(
    async (query = "") => {
      setLoading(true);
      try {
        const list = await adminApi.listStudents(query);
        setStudents(list);
      } catch (err) {
        addToast(err.message || "Failed to load students", "error");
      } finally {
        setLoading(false);
      }
    },
    [addToast]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchStudents(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search, fetchStudents]);

  const handleCreateStudent = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.phone.trim()) {
      addToast("Name, email, and phone number are required.", "warning");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        ...(form.password.trim() ? { password: form.password.trim() } : {}),
      };
      const res = await adminApi.createStudent(payload);
      setAddOpen(false);
      setForm({ name: "", email: "", phone: "", password: "" });
      setCredentials({
        name: res.student.name,
        email: res.student.email,
        password: res.initial_password,
        title: "Student Account Created",
      });
      setCopied(false);
      fetchStudents(search);
      addToast(`Added student ${res.student.name}`, "success");
    } catch (err) {
      addToast(err.message || "Failed to create student", "error");
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (student) => {
    setEditStudent(student);
    setEditForm({
      name: student.name,
      email: student.email,
      phone: student.phone || "",
    });
  };

  const handleUpdateStudent = async (e) => {
    e.preventDefault();
    if (!editForm.name.trim() || !editForm.email.trim() || !editForm.phone.trim()) {
      addToast("Name, email, and phone number are required.", "warning");
      return;
    }
    setUpdating(true);
    try {
      await adminApi.updateStudent(editStudent.id, {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
      });
      addToast(`Updated ${editForm.name.trim()}`, "success");
      setEditStudent(null);
      fetchStudents(search);
    } catch (err) {
      addToast(err.message || "Failed to update student", "error");
    } finally {
      setUpdating(false);
    }
  };

  const handleResetPassword = async (student) => {
    try {
      const res = await adminApi.resetStudentPassword(student.id);
      setCredentials({
        name: student.name,
        email: res.email,
        password: res.new_password,
        title: "Student Password Reset",
      });
      setCopied(false);
      addToast(`Password reset for ${student.name}`, "success");
    } catch (err) {
      addToast(err.message || "Failed to reset password", "error");
    }
  };

  const handleToggleActive = async (student) => {
    try {
      await adminApi.updateStudent(student.id, { is_active: !student.is_active });
      addToast(
        `${student.name} is now ${!student.is_active ? "active" : "inactive"}.`,
        "info"
      );
      fetchStudents(search);
    } catch (err) {
      addToast(err.message || "Failed to update student", "error");
    }
  };

  const handleDelete = async (student) => {
    if (!window.confirm(`Remove student "${student.name}" and all their quiz records?`)) return;
    try {
      await adminApi.deleteStudent(student.id);
      addToast(`Removed ${student.name}`, "info");
      fetchStudents(search);
    } catch (err) {
      addToast(err.message || "Failed to delete student", "error");
    }
  };

  const copyCredentials = async () => {
    if (!credentials) return;
    const text = `Quiz Portal for Sai — Student Login\nEmail: ${credentials.email}\nPassword: ${credentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast("Could not copy automatically. Please copy manually.", "warning");
    }
  };

  return (
    <PortalLayout
      title="Students"
      subtitle="Register and manage students with name, email, and phone number"
      actions={
        <Button size="sm" onClick={() => setAddOpen(true)}>
          <UserPlus className="h-4 w-4" />
          Add Student
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, or phone..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm shadow-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <p className="text-xs font-semibold text-slate-500">
            {students.length} registered student{students.length === 1 ? "" : "s"}
          </p>
        </div>

        <Card className="overflow-hidden">
          {loading ? (
            <Spinner label="Loading students..." />
          ) : students.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Users}
                title="No students registered"
                description="Add your first student using their name, email, and phone number."
                action={
                  <Button onClick={() => setAddOpen(true)}>
                    <UserPlus className="h-4 w-4" />
                    Add Student
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              {/* Mobile Student Cards */}
              <div className="divide-y divide-slate-100 md:hidden">
                {students.map((s) => (
                  <div key={s.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 font-mono text-xs font-bold text-white shadow-sm">
                          {getInitials(s.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900">{s.name}</p>
                          <p className="truncate text-xs text-slate-500">{s.email}</p>
                        </div>
                      </div>
                      <button type="button" onClick={() => handleToggleActive(s)}>
                        <Badge variant={s.is_active ? "success" : "neutral"}>
                          {s.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {s.phone || "—"}
                      </span>
                      <span className="font-mono">
                        {s.completed_count}/{s.assigned_count} quizzes • Avg{" "}
                        {s.average_percentage != null ? `${s.average_percentage}%` : "—"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <Link to={`/admin/results/student/${s.id}`}>
                        <Button variant="secondary" size="sm">
                          <BarChart2 className="h-3.5 w-3.5" />
                          Results
                        </Button>
                      </Link>
                      <Button variant="ghost" size="sm" onClick={() => openEditModal(s)}>
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleResetPassword(s)}
                        aria-label={`Reset password for ${s.name}`}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(s)}
                        aria-label={`Delete ${s.name}`}
                        className="text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-3">Student</th>
                      <th className="px-6 py-3">Contact</th>
                      <th className="px-6 py-3">Quizzes</th>
                      <th className="px-6 py-3">Avg Score</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {students.map((s) => (
                      <tr key={s.id} className="transition-colors hover:bg-slate-50/70">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 font-mono text-xs font-bold text-white shadow-sm">
                              {getInitials(s.name)}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">{s.name}</p>
                              <p className="text-xs text-slate-500">ID #{s.id}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1.5 text-slate-700">
                            <Mail className="h-3.5 w-3.5 text-slate-400" />
                            <span>{s.email}</span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            <span>{s.phone || "—"}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-slate-700">
                          {s.completed_count} / {s.assigned_count} completed
                        </td>
                        <td className="px-6 py-4 font-mono text-xs font-semibold text-slate-900">
                          {s.average_percentage != null ? `${s.average_percentage}%` : "—"}
                        </td>
                        <td className="px-6 py-4">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(s)}
                            title="Click to toggle active status"
                          >
                            <Badge variant={s.is_active ? "success" : "neutral"}>
                              {s.is_active ? "Active" : "Inactive"}
                            </Badge>
                          </button>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Link to={`/admin/results/student/${s.id}`}>
                              <Button variant="secondary" size="sm">
                                <BarChart2 className="h-3.5 w-3.5" />
                                Results
                              </Button>
                            </Link>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditModal(s)}
                              aria-label={`Edit ${s.name}`}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleResetPassword(s)}
                              title="Generate new password"
                              aria-label={`Reset password for ${s.name}`}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(s)}
                              aria-label={`Delete ${s.name}`}
                              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Add Student Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add New Student"
        subtitle="Enter the student's name, email, and phone number. A temporary password will be generated if left blank."
      >
        <form onSubmit={handleCreateStudent} className="space-y-4">
          <div>
            <label htmlFor="student-name" className="mb-1 block text-sm font-medium text-slate-700">
              Full Name *
            </label>
            <input
              id="student-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Aarav Mehta"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="student-email" className="mb-1 block text-sm font-medium text-slate-700">
              Email Address *
            </label>
            <input
              id="student-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="e.g. aarav@university.edu"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="student-phone" className="mb-1 block text-sm font-medium text-slate-700">
              Phone Number *
            </label>
            <input
              id="student-phone"
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="e.g. +91 9876543210"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="student-password"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Initial Password{" "}
              <span className="text-slate-400">(optional — auto-generated if empty)</span>
            </label>
            <input
              id="student-password"
              type="text"
              minLength={6}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder="Leave blank to auto-generate"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create Student
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Student Modal */}
      <Modal
        open={Boolean(editStudent)}
        onClose={() => setEditStudent(null)}
        title={`Edit Student: ${editStudent?.name || ""}`}
        subtitle="Update contact information for this student."
      >
        <form onSubmit={handleUpdateStudent} className="space-y-4">
          <div>
            <label htmlFor="edit-name" className="mb-1 block text-sm font-medium text-slate-700">
              Full Name *
            </label>
            <input
              id="edit-name"
              type="text"
              required
              value={editForm.name}
              onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="edit-email" className="mb-1 block text-sm font-medium text-slate-700">
              Email Address *
            </label>
            <input
              id="edit-email"
              type="email"
              required
              value={editForm.email}
              onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="edit-phone" className="mb-1 block text-sm font-medium text-slate-700">
              Phone Number *
            </label>
            <input
              id="edit-phone"
              type="tel"
              required
              value={editForm.phone}
              onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditStudent(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={updating}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Generated Credentials Modal */}
      <Modal
        open={Boolean(credentials)}
        onClose={() => setCredentials(null)}
        title={credentials?.title || "Student Credentials"}
        subtitle={`Share these login credentials with ${credentials?.name || "the student"}.`}
      >
        {credentials && (
          <div className="space-y-4">
            <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4 font-mono text-sm">
              <div className="flex flex-wrap justify-between gap-2 py-1">
                <span className="text-slate-500">Email:</span>
                <span className="break-all font-semibold text-slate-900">{credentials.email}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2 py-1">
                <span className="text-slate-500">Password:</span>
                <span className="font-semibold text-brand-800">{credentials.password}</span>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={copyCredentials}>
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy Credentials"}
              </Button>
              <Button onClick={() => setCredentials(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>
    </PortalLayout>
  );
}
