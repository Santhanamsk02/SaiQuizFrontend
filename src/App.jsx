import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./components/ui/ToastContext";
import ErrorBoundary from "./components/ui/ErrorBoundary";
import { Spinner } from "./components/ui/Common";
import { SingaariProvider } from "./singaari/SingaariContext";
import SingaariWidget from "./singaari/SingaariWidget";

import LoginPage from "./pages/LoginPage";
import AdminOverviewPage from "./pages/admin/AdminOverviewPage";
import AdminStudentsPage from "./pages/admin/AdminStudentsPage";
import AdminQuizzesPage from "./pages/admin/AdminQuizzesPage";
import AdminQuizFormPage from "./pages/admin/AdminQuizFormPage";
import AdminQuestionBankPage from "./pages/admin/AdminQuestionBankPage";
import AdminQuestionBankEditPage from "./pages/admin/AdminQuestionBankEditPage";
import AdminCoursesPage from "./pages/admin/AdminCoursesPage";
import AdminCourseEditorPage from "./pages/admin/AdminCourseEditorPage";
import AdminRoadmapPage from "./pages/admin/AdminRoadmapPage";
import AdminResultsByQuizPage from "./pages/admin/AdminResultsByQuizPage";
import AdminResultsByStudentPage from "./pages/admin/AdminResultsByStudentPage";

import StudentDashboardPage from "./pages/student/StudentDashboardPage";
import StudentMcqPracticePage from "./pages/student/StudentMcqPracticePage";
import StudentCodingPracticePage from "./pages/student/StudentCodingPracticePage";
import StudentSqlPracticePage from "./pages/student/StudentSqlPracticePage";
import StudentCodingSolvePage from "./pages/student/StudentCodingSolvePage";
import StudentAllResultsPage from "./pages/student/StudentAllResultsPage";
import StudentCoursesPage from "./pages/student/StudentCoursesPage";
import StudentCourseViewerPage from "./pages/student/StudentCourseViewerPage";
import StudentRoadmapPage from "./pages/student/StudentRoadmapPage";
import StudentFriendlyMatchHubPage from "./pages/student/StudentFriendlyMatchHubPage";
import StudentFriendlyMatchRoomPage from "./pages/student/StudentFriendlyMatchRoomPage";
import StudentLeaderboardPage from "./pages/student/StudentLeaderboardPage";
import StudentProfilePage from "./pages/student/StudentProfilePage";
import StudentSingaariPage from "./pages/student/StudentSingaariPage";
import SingaariEmotionsPage from "./pages/student/SingaariEmotionsPage";
import StudentExamPage from "./pages/student/StudentExamPage";
import StudentResultPage from "./pages/student/StudentResultPage";

function ProtectedRoute({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Spinner label="Checking session..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (role && user.role !== role) {
    return <Navigate to={user.role === "admin" ? "/admin" : "/student"} replace />;
  }
  return children;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Spinner label="Loading Quiz Portal for Sai..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "admin" ? "/admin" : "/student"} replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
          <SingaariProvider>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />

            {/* Admin Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute role="admin">
                  <AdminOverviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/students"
              element={
                <ProtectedRoute role="admin">
                  <AdminStudentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/quizzes"
              element={
                <ProtectedRoute role="admin">
                  <AdminQuizzesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/quizzes/new"
              element={
                <ProtectedRoute role="admin">
                  <AdminQuizFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/quizzes/:quizId/edit"
              element={
                <ProtectedRoute role="admin">
                  <AdminQuizFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/question-bank"
              element={
                <ProtectedRoute role="admin">
                  <AdminQuestionBankPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/question-bank/new"
              element={
                <ProtectedRoute role="admin">
                  <AdminQuestionBankEditPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/question-bank/:itemId/edit"
              element={
                <ProtectedRoute role="admin">
                  <AdminQuestionBankEditPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/courses"
              element={
                <ProtectedRoute role="admin">
                  <AdminCoursesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/courses/:courseId"
              element={
                <ProtectedRoute role="admin">
                  <AdminCourseEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/roadmap"
              element={
                <ProtectedRoute role="admin">
                  <AdminRoadmapPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/results/quiz"
              element={
                <ProtectedRoute role="admin">
                  <AdminResultsByQuizPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/results/quiz/:quizId"
              element={
                <ProtectedRoute role="admin">
                  <AdminResultsByQuizPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/results/student"
              element={
                <ProtectedRoute role="admin">
                  <AdminResultsByStudentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/results/student/:studentId"
              element={
                <ProtectedRoute role="admin">
                  <AdminResultsByStudentPage />
                </ProtectedRoute>
              }
            />

            {/* Student Routes */}
            <Route
              path="/student"
              element={
                <ProtectedRoute role="student">
                  <StudentDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/mcq-practice"
              element={
                <ProtectedRoute role="student">
                  <StudentMcqPracticePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/practice"
              element={
                <ProtectedRoute role="student">
                  <StudentCodingPracticePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/practice/:bankItemId"
              element={
                <ProtectedRoute role="student">
                  <StudentCodingSolvePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/sql-practice"
              element={
                <ProtectedRoute role="student">
                  <StudentSqlPracticePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/sql-practice/:bankItemId"
              element={
                <ProtectedRoute role="student">
                  <StudentCodingSolvePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/exam/:assignmentId"
              element={
                <ProtectedRoute role="student">
                  <StudentExamPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/results"
              element={
                <ProtectedRoute role="student">
                  <StudentAllResultsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/courses"
              element={
                <ProtectedRoute role="student">
                  <StudentCoursesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/courses/:courseId"
              element={
                <ProtectedRoute role="student">
                  <StudentCourseViewerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/roadmap"
              element={
                <ProtectedRoute role="student">
                  <StudentRoadmapPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/friendly-match"
              element={
                <ProtectedRoute role="student">
                  <StudentFriendlyMatchHubPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/friendly-match/:matchId"
              element={
                <ProtectedRoute role="student">
                  <StudentFriendlyMatchRoomPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/leaderboard"
              element={
                <ProtectedRoute role="student">
                  <StudentLeaderboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/leaderboard/:studentId"
              element={
                <ProtectedRoute role="student">
                  <StudentProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/profile"
              element={
                <ProtectedRoute role="student">
                  <StudentProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/singaari"
              element={
                <ProtectedRoute role="student">
                  <StudentSingaariPage />
                </ProtectedRoute>
              }
            />
            <Route path="/singaari-emotions" element={<SingaariEmotionsPage />} />
            <Route
              path="/student/result/:attemptId"
              element={
                <ProtectedRoute role="student">
                  <StudentResultPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <SingaariWidget />
          </SingaariProvider>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
    </ErrorBoundary>
  );
}
