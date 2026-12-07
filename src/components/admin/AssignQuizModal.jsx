import { useEffect, useMemo, useState } from "react";
import { Check, Search, Users } from "lucide-react";
import { adminApi } from "../../services/api";
import { useToast } from "../ui/ToastContext";
import { Badge, Button, Modal, Spinner } from "../ui/Common";

export default function AssignQuizModal({ quiz, open, onClose, onAssigned }) {
  const { addToast } = useToast();
  const [students, setStudents] = useState([]);
  const [existingIds, setExistingIds] = useState(new Set());
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [search, setSearch] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !quiz) return;
    let cancelled = false;
    setLoading(true);
    setSelectedIds(new Set());
    setSearch("");
    setDueAt("");

    Promise.all([
      adminApi.listStudents(),
      adminApi.listAssignments({ quizId: quiz.id }),
    ])
      .then(([studentList, assignmentList]) => {
        if (cancelled) return;
        setStudents(studentList);
        setExistingIds(new Set(assignmentList.map((a) => a.student_id)));
      })
      .catch((err) => {
        if (!cancelled) addToast(err.message || "Failed to load students", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, quiz, addToast]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.phone || "").toLowerCase().includes(q)
    );
  }, [students, search]);

  const selectableIds = useMemo(
    () => filteredStudents.filter((s) => !existingIds.has(s.id) && s.is_active).map((s) => s.id),
    [filteredStudents, existingIds]
  );

  const toggleStudent = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        selectableIds.forEach((id) => next.delete(id));
      } else {
        selectableIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleAssign = async () => {
    if (selectedIds.size === 0) {
      addToast("Select at least one student to assign.", "warning");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        student_ids: Array.from(selectedIds),
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
      };
      const res = await adminApi.assignQuiz(quiz.id, payload);
      addToast(
        `Assigned quiz to ${res.created.length} student${res.created.length === 1 ? "" : "s"}.`,
        "success"
      );
      onAssigned?.();
      onClose();
    } catch (err) {
      addToast(err.message || "Failed to assign quiz", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Assign Quiz: ${quiz?.title || ""}`}
      subtitle="Select students who should attend this assessment."
      maxWidth="max-w-xl"
    >
      {loading ? (
        <Spinner label="Loading students..." />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by name, email, phone..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>
            <div>
              <input
                type="datetime-local"
                aria-label="Optional due date and time"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{selectedIds.size} selected</span>
            {selectableIds.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAllVisible}
                className="font-semibold text-brand-700 hover:underline"
              >
                {selectableIds.every((id) => selectedIds.has(id))
                  ? "Deselect visible"
                  : "Select all available"}
              </button>
            )}
          </div>

          <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {filteredStudents.length === 0 ? (
              <div className="flex flex-col items-center py-8 text-center text-sm text-slate-500">
                <Users className="mb-2 h-5 w-5 text-slate-400" />
                No students match your filter.
              </div>
            ) : (
              filteredStudents.map((s) => {
                const alreadyAssigned = existingIds.has(s.id);
                const disabled = alreadyAssigned || !s.is_active;
                const checked = selectedIds.has(s.id);
                return (
                  <label
                    key={s.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 text-sm ${
                      disabled ? "cursor-not-allowed bg-slate-50/70 opacity-70" : "cursor-pointer hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={checked || alreadyAssigned}
                        onChange={() => toggleStudent(s.id)}
                        className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{s.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {s.email} {s.phone ? `• ${s.phone}` : ""}
                        </p>
                      </div>
                    </div>
                    {alreadyAssigned ? (
                      <Badge variant="success">
                        <Check className="h-3 w-3" /> Assigned
                      </Badge>
                    ) : !s.is_active ? (
                      <Badge variant="neutral">Inactive</Badge>
                    ) : null}
                  </label>
                );
              })
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleAssign} loading={submitting} disabled={selectedIds.size === 0}>
              Assign to {selectedIds.size || ""} Student{selectedIds.size === 1 ? "" : "s"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
