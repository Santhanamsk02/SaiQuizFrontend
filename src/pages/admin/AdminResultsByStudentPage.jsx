import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  CheckCircle2,
  Mail,
  Phone,
  UserCheck,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Card, EmptyState, Spinner, StatCard } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { adminApi } from "../../services/api";
import AttemptDetailModal from "../../components/admin/AttemptDetailModal";
import ResultsTableCard from "../../components/results/ResultsTableCard";
import ScoreRing from "../../components/results/ScoreRing";

function getInitials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "ST";
}

export default function AdminResultsByStudentPage() {
  const { studentId } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [students, setStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState(studentId || "");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [report, setReport] = useState(null);
  const [inspectAttemptId, setInspectAttemptId] = useState(null);

  useEffect(() => {
    adminApi
      .listStudents()
      .then((list) => {
        setStudents(list);
        if (!studentId && list.length > 0) {
          setSelectedStudentId(String(list[0].id));
        }
      })
      .catch((err) => addToast(err.message || "Failed to load students", "error"))
      .finally(() => setLoadingList(false));
  }, [studentId, addToast]);

  useEffect(() => {
    if (studentId) setSelectedStudentId(studentId);
  }, [studentId]);

  useEffect(() => {
    if (!selectedStudentId) {
      setReport(null);
      return;
    }
    setLoadingResults(true);
    adminApi
      .getStudentResults(selectedStudentId)
      .then(setReport)
      .catch((err) => addToast(err.message || "Failed to load student results", "error"))
      .finally(() => setLoadingResults(false));
  }, [selectedStudentId, addToast]);

  const handleSelectStudent = (id) => {
    setSelectedStudentId(id);
    navigate(id ? `/admin/results/student/${id}` : "/admin/results/student");
  };

  const summary = report?.summary || {};
  const student = report?.student;

  return (
    <PortalLayout
      title="Results by Student"
      subtitle="Inspect an individual student's quiz history, scores, and exam integrity"
    >
      {loadingList ? (
        <Spinner label="Loading students..." />
      ) : students.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No students registered"
          description="Add students and assign quizzes to review individual performance here."
        />
      ) : (
        <div className="space-y-6">
          <Card className="p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor="student-selector" className="text-sm font-semibold text-slate-800">
                Select Student
              </label>
              <select
                id="student-selector"
                value={selectedStudentId}
                onChange={(e) => handleSelectStudent(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 sm:max-w-md focus:border-brand-600 focus:outline-none"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.email})
                  </option>
                ))}
              </select>
            </div>
          </Card>

          {loadingResults ? (
            <Spinner label="Loading student report..." />
          ) : (
            report && (
              <>
                {/* Modern Student Profile Banner */}
                <Card className="flex flex-col justify-between gap-5 p-6 md:flex-row md:items-center">
                  <div className="flex items-start gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 font-mono text-lg font-bold text-white shadow-sm shadow-sky-500/20">
                      {getInitials(student.name)}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-xl font-bold text-slate-900">{student.name}</h2>
                        <Badge variant={student.is_active ? "success" : "neutral"}>
                          {student.is_active ? "Active Student" : "Inactive"}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 text-slate-400" />
                          {student.email}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {student.phone || "—"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {summary.average_percentage != null && (
                    <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3.5">
                      <ScoreRing
                        percentage={summary.average_percentage}
                        passed={summary.pass_rate != null ? summary.pass_rate >= 50 : null}
                        size={82}
                        strokeWidth={8}
                      />
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Overall Average
                        </p>
                        <p className="font-mono text-lg font-bold text-slate-900">
                          {summary.average_percentage}%
                        </p>
                        <p className="text-xs text-slate-500">
                          Best score: {summary.highest_percentage}%
                        </p>
                      </div>
                    </div>
                  )}
                </Card>

                {/* KPI Strip */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    label="Quizzes Allotted"
                    value={summary.total_assigned ?? 0}
                    hint={`${summary.completed_count ?? 0} attempts finished • ${summary.pending_count ?? 0} pending`}
                    icon={BookOpenCheck}
                    tone="brand"
                  />
                  <StatCard
                    label="Average Score"
                    value={summary.average_percentage != null ? `${summary.average_percentage}%` : "—"}
                    hint={
                      summary.highest_percentage != null
                        ? `Best: ${summary.highest_percentage}% • Low: ${summary.lowest_percentage}%`
                        : "No completed quizzes"
                    }
                    icon={Award}
                    tone="emerald"
                  />
                  <StatCard
                    label="Pass Rate"
                    value={summary.pass_rate != null ? `${summary.pass_rate}%` : "—"}
                    icon={CheckCircle2}
                    tone="slate"
                  />
                  <StatCard
                    label="Total Violations"
                    value={summary.total_violations ?? 0}
                    hint={`${summary.terminated_count ?? 0} terminated attempts`}
                    icon={AlertTriangle}
                    tone={summary.total_violations > 0 ? "rose" : "emerald"}
                  />
                </div>

                {/* Modern Filterable + Exportable Results Table */}
                <ResultsTableCard
                  title={`Quiz History — ${student.name}`}
                  mode="student"
                  results={report.results}
                  emptyText="No quizzes have been assigned to this student yet."
                  exportFilename={`student_${student.id}_results.csv`}
                  onInspectAttempt={setInspectAttemptId}
                />
              </>
            )
          )}
        </div>
      )}

      <AttemptDetailModal
        attemptId={inspectAttemptId}
        open={Boolean(inspectAttemptId)}
        onClose={() => setInspectAttemptId(null)}
      />
    </PortalLayout>
  );
}
