import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  ImagePlus,
  Layers,
  Loader2,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { usePGlite } from "../../hooks/usePGlite";
import { sqlEngine } from "../../engine/sqlEngine";
import { sqlApi } from "../../services/api";
import { formatSql } from "../../utils/sqlFormatter";
import { useToast } from "../ui/ToastContext";
import { Badge, Button } from "../ui/Common";
import InteractiveSchemaVisualizer from "../student/InteractiveSchemaVisualizer";
import { readExampleImageFile } from "./CodingQuestionEditor";

export const SQL_PRESETS = [
  {
    key: "dept-emp-projects-fk",
    label: "Multi-Table Department & Projects (FK + Constraints)",
    prompt:
      "Report each department's name, distinct employee count, rounded average salary, and distinct project count across multiple FK-linked tables.",
    marks: 15,
    payload: {
      title: "Department Salary & Project Summary (Multi-Table FK)",
      topic: "Multi-Table JOIN & Foreign Keys",
      difficulty: "Medium",
      description:
        "Write a PostgreSQL query to report each department's `dept_name`, `employee_count`, `avg_salary` (rounded to 2 decimal places, 0.00 if no employees), and `project_count`, ordered by `dept_name` ascending.",
      hint: "Use LEFT JOIN from `departments` to both `employees` and `projects` with COUNT(DISTINCT ...) so joining two child tables does not multiply counts.",
      constraints: [
        "departments.dept_id is PRIMARY KEY and dept_name is UNIQUE.",
        "employees.dept_id and projects.dept_id reference departments(dept_id) ON DELETE CASCADE.",
        "CHECK constraints require salary > 0 and budget >= 0.",
        "Output columns: dept_name, employee_count, avg_salary, project_count ordered by dept_name ASC.",
      ],
      order_sensitive: true,
      verification_query: "",
      schema_sql: `CREATE TABLE departments (
    dept_id INT PRIMARY KEY,
    dept_name VARCHAR(60) NOT NULL UNIQUE,
    budget NUMERIC(12, 2) NOT NULL CHECK (budget >= 0)
);

CREATE TABLE employees (
    emp_id INT PRIMARY KEY,
    emp_name VARCHAR(80) NOT NULL,
    salary NUMERIC(10, 2) NOT NULL CHECK (salary > 0),
    dept_id INT NOT NULL REFERENCES departments(dept_id) ON DELETE CASCADE
);

CREATE TABLE projects (
    project_id INT PRIMARY KEY,
    project_name VARCHAR(80) NOT NULL,
    dept_id INT NOT NULL REFERENCES departments(dept_id) ON DELETE CASCADE
);`,
      starter_code: `-- Write your PostgreSQL query below
SELECT
    d.dept_name,
    COUNT(DISTINCT e.emp_id) AS employee_count,
    COALESCE(ROUND(AVG(e.salary), 2), 0.00) AS avg_salary,
    COUNT(DISTINCT p.project_id) AS project_count
FROM departments d
-- Join child tables here
;
`,
      solution: `SELECT
    d.dept_name,
    COUNT(DISTINCT e.emp_id) AS employee_count,
    COALESCE(ROUND(AVG(e.salary), 2), 0.00) AS avg_salary,
    COUNT(DISTINCT p.project_id) AS project_count
FROM departments d
LEFT JOIN employees e ON e.dept_id = d.dept_id
LEFT JOIN projects p ON p.dept_id = d.dept_id
GROUP BY d.dept_id, d.dept_name
ORDER BY d.dept_name ASC;`,
      example_testcases: [
        {
          input:
            "departments=[(1,'Engineering'),(2,'Sales')], employees=[(101,'Alice',110000,1),(102,'Bob',90000,1),(103,'Carol',75000,2)], projects=[(10,'Cloud',1),(11,'Search',1),(12,'CRM',2)]",
          output: "[('Engineering', 2, 100000.00, 2), ('Sales', 1, 75000.00, 1)]",
          explanation: "Engineering has 2 employees (avg 100000.00) and 2 projects.",
          image: "",
        },
      ],
      input_testcases: [
        {
          label: "Sample 1 (Multiple Tables & FKs)",
          is_sample: true,
          seed_sql: `INSERT INTO departments (dept_id, dept_name, budget) VALUES
    (1, 'Engineering', 500000.00),
    (2, 'Sales', 200000.00);
INSERT INTO employees (emp_id, emp_name, salary, dept_id) VALUES
    (101, 'Alice', 110000.00, 1),
    (102, 'Bob', 90000.00, 1),
    (103, 'Carol', 75000.00, 2);
INSERT INTO projects (project_id, project_name, dept_id) VALUES
    (10, 'Cloud Sync', 1),
    (11, 'Search Engine', 1),
    (12, 'CRM Rollout', 2);`,
        },
        {
          label: "Sample 2 (Single Department)",
          is_sample: true,
          seed_sql: `INSERT INTO departments (dept_id, dept_name, budget) VALUES (5, 'Platform', 350000.00);
INSERT INTO employees (emp_id, emp_name, salary, dept_id) VALUES (201, 'Dan', 120000.00, 5);
INSERT INTO projects (project_id, project_name, dept_id) VALUES (20, 'Auth v2', 5);`,
        },
        {
          label: "Hidden (Department Without Children)",
          is_sample: false,
          seed_sql: `INSERT INTO departments (dept_id, dept_name, budget) VALUES
    (1, 'Research', 400000.00),
    (2, 'Legal', 150000.00);
INSERT INTO employees (emp_id, emp_name, salary, dept_id) VALUES (301, 'Eva', 130000.00, 1);`,
        },
      ],
    },
  },
  {
    key: "customers-orders-fk",
    label: "Customers Who Never Ordered (FK LEFT JOIN)",
    prompt: "Find all customers who have never placed an order.",
    marks: 10,
    payload: {
      title: "Customers Who Never Ordered",
      topic: "LEFT JOIN & NULL Filtering",
      difficulty: "Easy",
      description:
        "Write a PostgreSQL query to report the `name` as `customers` of all users in `customers` who never placed any row in `orders`. Return rows in any order.",
      hint: "LEFT JOIN orders ON customers.id = orders.customer_id and keep rows WHERE orders.id IS NULL.",
      constraints: [
        "customers.id is PRIMARY KEY.",
        "orders.customer_id REFERENCES customers(id).",
      ],
      order_sensitive: false,
      verification_query: "",
      schema_sql: `CREATE TABLE customers (
    id INT PRIMARY KEY,
    name VARCHAR(80) NOT NULL
);

CREATE TABLE orders (
    id INT PRIMARY KEY,
    customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0)
);`,
      starter_code: `-- Write your PostgreSQL query below
SELECT c.name AS customers
FROM customers c
-- Complete join & filter
;
`,
      solution: `SELECT c.name AS customers
FROM customers c
LEFT JOIN orders o ON c.id = o.customer_id
WHERE o.id IS NULL;`,
      example_testcases: [
        {
          input: "customers=[(1,'Joe'),(2,'Henry'),(3,'Sam'),(4,'Max')], orders=[(1,3,120.00),(2,1,45.50)]",
          output: "[('Henry',), ('Max',)]",
          explanation: "Henry and Max have no matching orders.",
          image: "",
        },
      ],
      input_testcases: [
        {
          label: "Sample 1",
          is_sample: true,
          seed_sql: `INSERT INTO customers (id, name) VALUES (1, 'Joe'), (2, 'Henry'), (3, 'Sam'), (4, 'Max');
INSERT INTO orders (id, customer_id, amount) VALUES (1, 3, 120.00), (2, 1, 45.50);`,
        },
        {
          label: "Hidden (No Orders)",
          is_sample: false,
          seed_sql: `INSERT INTO customers (id, name) VALUES (10, 'Ava'), (20, 'Leo');`,
        },
      ],
    },
  },
];

export function createDefaultSqlPayload() {
  return JSON.parse(JSON.stringify(SQL_PRESETS[0].payload));
}

const PREDEFINED_DB_SAMPLE_QUERIES = {
  student_management: `SELECT s.student_id, s.name, s.age, d.dept_name
FROM students s
JOIN departments d ON d.dept_id = s.dept_id
LEFT JOIN enrollments e ON e.student_id = s.student_id
WHERE e.enrollment_id IS NULL
ORDER BY s.student_id ASC;`,
  employee_management: `SELECT d.dept_name, COUNT(e.emp_id) AS employee_count, COALESCE(ROUND(AVG(e.salary), 2), 0.00) AS avg_salary
FROM departments d
LEFT JOIN employees e ON e.dept_id = d.dept_id
GROUP BY d.dept_id, d.dept_name
ORDER BY d.dept_name ASC;`,
  ecommerce: `SELECT c.customer_id, c.name, c.city, COUNT(o.order_id) AS order_count
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
GROUP BY c.customer_id, c.name, c.city
ORDER BY order_count DESC, c.customer_id ASC;`,
  hospital: `SELECT d.dept_name, COUNT(doc.doctor_id) AS doctor_count
FROM departments d
LEFT JOIN doctors doc ON doc.dept_id = d.dept_id
GROUP BY d.dept_id, d.dept_name
ORDER BY d.dept_name ASC;`,
  banking: `SELECT c.customer_id, c.name, c.city, COALESCE(SUM(a.balance), 0.00) AS total_balance
FROM customers c
LEFT JOIN accounts a ON a.customer_id = c.customer_id
GROUP BY c.customer_id, c.name, c.city
ORDER BY c.customer_id ASC;`,
};

const KNOWN_DEFAULT_SOLUTIONS = new Set([
  ...SQL_PRESETS.map((p) => String(p.payload?.solution || "").trim()),
  ...Object.values(PREDEFINED_DB_SAMPLE_QUERIES).map((s) => s.trim()),
]);

export default function SqlQuestionEditor({ question, onChange }) {
  const { addToast } = useToast();
  const { isReady: pgReady } = usePGlite(true);
  const [testingRef, setTestingRef] = useState(false);
  const [refVerifyResult, setRefVerifyResult] = useState(null);
  const [predefinedDbs, setPredefinedDbs] = useState([]);
  const [loadingDbs, setLoadingDbs] = useState(true);
  const [showPredefinedDdl, setShowPredefinedDdl] = useState(false);
  const [showPredefinedDiagram, setShowPredefinedDiagram] = useState(true);

  const payload = question.payload || createDefaultSqlPayload();
  const activeDbKey = String(payload.database_key || "").trim().toLowerCase();
  const examples = Array.isArray(payload.example_testcases) ? payload.example_testcases : [];
  const testCases = Array.isArray(payload.input_testcases) ? payload.input_testcases : [];
  const constraintsText = Array.isArray(payload.constraints) ? payload.constraints.join("\n") : "";

  useEffect(() => {
    let active = true;
    sqlApi
      .listDatabases()
      .then((res) => {
        if (active) setPredefinedDbs(res?.databases || []);
      })
      .catch(() => {
        if (active) setPredefinedDbs([]);
      })
      .finally(() => {
        if (active) setLoadingDbs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedPredefinedDb = useMemo(
    () => predefinedDbs.find((db) => db.key === activeDbKey) || null,
    [predefinedDbs, activeDbKey]
  );

  const updatePayload = (patch) => {
    const nextPayload = { ...payload, ...patch };
    onChange({
      payload: nextPayload,
      ...(patch.title !== undefined && !question.prompt?.trim() ? { prompt: patch.title } : {}),
    });
  };

  const handleSelectPredefinedDb = (dbSummary) => {
    setRefVerifyResult(null);
    if (!dbSummary) {
      updatePayload({
        database_key: "",
        database_name: "",
      });
      return;
    }
    const tableList = (dbSummary.table_names || []).join(", ");
    const curSol = String(payload.solution || "").trim();
    const nextSampleSol = PREDEFINED_DB_SAMPLE_QUERIES[dbSummary.key] || "";
    const shouldReplaceSolution = !curSol || KNOWN_DEFAULT_SOLUTIONS.has(curSol);
    updatePayload({
      database_key: dbSummary.key,
      database_name: dbSummary.name,
      schema_sql: "",
      starter_code: `-- Predefined DB: ${dbSummary.name} (${dbSummary.total_rows || ""} rows)\n-- Tables: ${tableList}\nSELECT\n`,
      ...(shouldReplaceSolution && nextSampleSol ? { solution: nextSampleSol } : {}),
      input_testcases: [
        {
          label: `${dbSummary.name}${dbSummary.total_rows ? ` (${dbSummary.total_rows} rows)` : ""}`,
          seed_sql: "",
          use_predefined_seed: true,
          is_sample: true,
        },
      ],
    });
    addToast(`Selected predefined DB: ${dbSummary.name}`, "info");
  };

  const applyPreset = (preset) => {
    setRefVerifyResult(null);
    onChange({
      prompt: preset.prompt,
      marks: preset.marks,
      payload: JSON.parse(JSON.stringify(preset.payload)),
    });
    addToast(`Loaded SQL preset: ${preset.label}`, "info");
  };

  const addExample = () => {
    updatePayload({
      example_testcases: [
        ...examples,
        { input: "", output: "", explanation: "", image: "" },
      ],
    });
  };

  const addDatasetCase = (isSample) => {
    const nextIdx = testCases.length + 1;
    updatePayload({
      input_testcases: [
        ...testCases,
        {
          label: isSample ? `Sample ${nextIdx}` : `Hidden ${nextIdx}`,
          seed_sql: "-- INSERT INTO parent_table ...;\n-- INSERT INTO child_table ...;",
          is_sample: isSample,
        },
      ],
    });
  };

  const handleTestReferenceInBrowser = async () => {
    if (!pgReady) {
      addToast("PostgreSQL WebAssembly engine is still loading...", "warning");
      return;
    }
    if (!activeDbKey && !String(payload.schema_sql || "").trim()) {
      addToast("Select a Predefined Database or add Schema SQL before testing.", "warning");
      return;
    }
    if (!String(payload.solution || "").trim()) {
      addToast("Add Reference Solution SQL query before testing.", "warning");
      return;
    }
    setTestingRef(true);
    setRefVerifyResult(null);
    try {
      let baseSchemaSql = payload.schema_sql || "";
      let predefinedSeedSql = "";
      let dbLabel = "Predefined DB Dataset";

      if (activeDbKey) {
        const dbDetail = await sqlApi.getDatabase(activeDbKey);
        if (!dbDetail?.schema_sql || !dbDetail?.seed_sql) {
          throw new Error("Could not load predefined PostgreSQL database schema & seed rows.");
        }
        baseSchemaSql = dbDetail.schema_sql;
        predefinedSeedSql = dbDetail.seed_sql;
        const totRows = Object.values(dbDetail.table_row_counts || {}).reduce((a, b) => a + b, 0);
        dbLabel = totRows ? `${dbDetail.name} (${totRows} rows)` : dbDetail.name;
      }

      const rawCases =
        testCases.length > 0
          ? testCases
          : [
              {
                label: dbLabel,
                seed_sql: "",
                use_predefined_seed: true,
                is_sample: true,
              },
            ];

      const res = await sqlEngine.runTestCases({
        sql: payload.solution,
        referenceSql: "",
        schemaSql: baseSchemaSql,
        verificationQuery: payload.verification_query || null,
        testCases: rawCases.map((tc, idx) => {
          const usePredefined =
            Boolean(activeDbKey) &&
            (Boolean(tc.use_predefined_seed) || !String(tc.seed_sql || "").trim());
          return {
            id: `admin-verify-${idx}`,
            label: tc.label || (usePredefined ? dbLabel : `Dataset ${idx + 1}`),
            schemaSql: tc.schema_sql || undefined,
            seedSql: usePredefined ? predefinedSeedSql : tc.seed_sql || "",
            orderSensitive: tc.order_sensitive ?? payload.order_sensitive ?? false,
            is_sample: tc.is_sample !== false,
          };
        }),
        defaultOrderSensitive: Boolean(payload.order_sensitive),
        timeoutMs: 25000,
      });
      setRefVerifyResult(res);
      if (res.error || (res.testResults || []).some((r) => !r.passed)) {
        addToast(
          res.error?.message || "Schema / seed / reference SQL reported an error.",
          "error"
        );
      } else {
        addToast(
          `Verified ${res.testResults.length} dataset(s) cleanly in PostgreSQL WASM.`,
          "success"
        );
      }
    } catch (err) {
      addToast(err?.message || "Failed to verify SQL in PGlite.", "error");
    } finally {
      setTestingRef(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-sky-200 bg-sky-50/40 p-4">
      {/* Predefined Multi-Table Database Selector */}
      <div className="space-y-3 rounded-xl border border-sky-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-sky-600" />
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Database Source (5 Predefined Realistic Multi-Table DBs or Custom DDL)
              </h4>
              <p className="text-[11px] text-slate-500">
                Choose a built-in realistic database with foreign keys, uneven distributions, and edge cases — only question + reference SQL needed.
              </p>
            </div>
          </div>
          {activeDbKey ? (
            <Badge variant="info">Using Predefined DB: {selectedPredefinedDb?.name || activeDbKey}</Badge>
          ) : (
            <Badge variant="neutral">Custom Schema DDL Mode</Badge>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {loadingDbs ? (
            <div className="col-span-full flex items-center gap-2 rounded-lg border border-sky-100 bg-sky-50/50 px-3 py-2 text-xs text-slate-600">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
              Loading predefined PostgreSQL databases...
            </div>
          ) : (
            predefinedDbs.map((db) => {
              const isSelected = activeDbKey === db.key;
              return (
                <button
                  key={db.key}
                  type="button"
                  onClick={() => handleSelectPredefinedDb(db)}
                  className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? "border-sky-500 bg-gradient-to-br from-sky-50 to-white ring-2 ring-sky-200"
                      : "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/30"
                  }`}
                >
                  <div className="mb-1 flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{db.name}</span>
                    <span className="rounded-md bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
                      {db.table_names?.length || 6} tbls • {db.total_rows || ""} rows
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[11px] text-slate-600">{db.description}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {(db.table_names || []).map((tbl) => {
                      const cnt = db.table_row_counts?.[tbl];
                      return (
                        <span
                          key={tbl}
                          className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                        >
                          {tbl}{cnt != null ? ` (${cnt})` : ""}
                        </span>
                      );
                    })}
                  </div>
                </button>
              );
            })
          )}

          <button
            type="button"
            onClick={() => handleSelectPredefinedDb(null)}
            className={`flex flex-col items-start justify-center rounded-xl border border-dashed p-3 text-left transition-all ${
              !activeDbKey
                ? "border-sky-500 bg-sky-50/60 ring-2 ring-sky-200"
                : "border-slate-300 bg-slate-50/50 hover:border-sky-300 hover:bg-white"
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Database className="h-3.5 w-3.5 text-sky-600" />
              Custom Schema DDL &amp; Seeds
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Write your own CREATE TABLE statements and custom INSERT INTO datasets.
            </p>
          </button>
        </div>

        {selectedPredefinedDb && (
          <div className="space-y-2 rounded-xl border border-sky-200/80 bg-sky-50/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Built-in Constraints &amp; Edge Cases Included ({selectedPredefinedDb.badge})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPredefinedDiagram((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50"
                >
                  {showPredefinedDiagram ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" /> Hide ER Diagram
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" /> Show ER Diagram
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPredefinedDdl((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50"
                >
                  {showPredefinedDdl ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" /> Hide Predefined Schema DDL
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" /> View Predefined Schema DDL
                    </>
                  )}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(selectedPredefinedDb.edge_cases || []).map((ec, idx) => (
                <span
                  key={idx}
                  className="rounded-lg border border-sky-200/70 bg-white px-2 py-0.5 text-[11px] text-slate-700"
                >
                  {ec}
                </span>
              ))}
            </div>
            {showPredefinedDiagram && (
              <InteractiveSchemaVisualizer
                schemaSql={selectedPredefinedDb.schema_sql}
                rowCountsByTable={selectedPredefinedDb.table_row_counts}
                title={selectedPredefinedDb.name}
                initialHeight={460}
                fontSize={15}
              />
            )}
            {showPredefinedDdl && (
              <pre className="max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-slate-800">
                {selectedPredefinedDb.schema_sql}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Quick SQL Presets (for Custom DDL Mode) */}
      {!activeDbKey && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-white px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-900">
            <Sparkles className="h-4 w-4 text-sky-600" />
            <span>Custom DDL Multi-Table Presets:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SQL_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyPreset(preset)}
                className="rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Metadata & Description */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            SQL Problem Title *
          </label>
          <input
            type="text"
            required
            value={payload.title || ""}
            onChange={(e) => updatePayload({ title: e.target.value })}
            placeholder="e.g. Department Salary & Project Summary"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-brand-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Topic
          </label>
          <input
            type="text"
            value={payload.topic || ""}
            onChange={(e) => updatePayload({ topic: e.target.value })}
            placeholder="e.g. Multi-Table JOIN & FK"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Difficulty
          </label>
          <select
            value={payload.difficulty || "Medium"}
            onChange={(e) => updatePayload({ difficulty: e.target.value })}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-brand-600 focus:outline-none"
          >
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
          Problem Description * (Specify target column names &amp; ordering rules)
        </label>
        <textarea
          rows={4}
          required
          value={payload.description || ""}
          onChange={(e) => updatePayload({ description: e.target.value })}
          placeholder="Describe the tables, required output column aliases, rounding, NULL rules, and ORDER BY requirement..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Hint (Optional)
          </label>
          <textarea
            rows={2}
            value={payload.hint || ""}
            onChange={(e) => updatePayload({ hint: e.target.value })}
            placeholder="e.g. Use LEFT JOIN and COUNT(DISTINCT ...)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-brand-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Constraints &amp; Rules (One per line)
          </label>
          <textarea
            rows={2}
            value={constraintsText}
            onChange={(e) =>
              updatePayload({
                constraints: e.target.value.split("\n"),
              })
            }
            placeholder={"employees.dept_id references departments(dept_id)\nOrder by dept_name ASC"}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs focus:border-brand-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Schema DDL + Queries */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-sky-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
              PostgreSQL Schema (Multiple Tables, PK / FK / CHECK Constraints)
            </span>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-xs font-semibold text-sky-900">
            <input
              type="checkbox"
              checked={Boolean(payload.order_sensitive)}
              onChange={(e) => updatePayload({ order_sensitive: e.target.checked })}
              className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
            Row Order Sensitive (ORDER BY must match)
          </label>
        </div>

        {!activeDbKey && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Schema DDL * (CREATE TABLE statements with PRIMARY KEY, REFERENCES / FOREIGN KEY, UNIQUE, CHECK)
            </label>
            <textarea
              rows={8}
              required
              spellCheck={false}
              value={payload.schema_sql || ""}
              onChange={(e) => updatePayload({ schema_sql: e.target.value })}
              placeholder={`CREATE TABLE parent_tbl (\n    id INT PRIMARY KEY,\n    name VARCHAR(60) NOT NULL UNIQUE\n);\n\nCREATE TABLE child_tbl (\n    id INT PRIMARY KEY,\n    parent_id INT NOT NULL REFERENCES parent_tbl(id) ON DELETE CASCADE\n);`}
              className="w-full rounded-lg border border-slate-300 bg-slate-50/50 p-2.5 font-mono text-xs text-slate-800 focus:border-brand-600 focus:outline-none"
            />
          </div>
        )}

        {selectedPredefinedDb && (
          <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs text-sky-900">
            <span className="font-semibold">Available tables in {selectedPredefinedDb.name}:</span>{" "}
            <span className="font-mono font-semibold">
              {(selectedPredefinedDb.table_names || []).join(", ")}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Student Starter Query
              </label>
              <button
                type="button"
                onClick={() =>
                  updatePayload({
                    starter_code: formatSql(payload.starter_code || ""),
                  })
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900"
              >
                <Wand2 className="h-3 w-3" /> Format
              </button>
            </div>
            <textarea
              rows={6}
              spellCheck={false}
              value={payload.starter_code || ""}
              onChange={(e) => updatePayload({ starter_code: e.target.value })}
              placeholder="-- Write your PostgreSQL query below\n"
              className="w-full rounded-lg border border-slate-300 bg-sky-50/40 p-2.5 font-mono text-xs text-slate-800 focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Correct Reference SQL Query * (Used to match Student Output)
              </label>
              <button
                type="button"
                onClick={() =>
                  updatePayload({
                    solution: formatSql(payload.solution || ""),
                  })
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900"
              >
                <Wand2 className="h-3 w-3" /> Format
              </button>
            </div>
            <textarea
              rows={6}
              required
              spellCheck={false}
              value={payload.solution || ""}
              onChange={(e) => updatePayload({ solution: e.target.value })}
              placeholder="SELECT ... FROM ... JOIN ... ORDER BY ...;"
              className="w-full rounded-lg border border-slate-300 bg-emerald-50/30 p-2.5 font-mono text-xs text-slate-800 focus:border-brand-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-500">
            Optional Verification SELECT Query (Only needed for INSERT / UPDATE / DELETE questions)
          </label>
          <input
            type="text"
            spellCheck={false}
            value={payload.verification_query || ""}
            onChange={(e) => updatePayload({ verification_query: e.target.value })}
            placeholder="Optional e.g. SELECT * FROM employees ORDER BY emp_id ASC;"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs focus:border-brand-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Example Testcases */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Example Testcases &amp; ER Diagrams (Shown in Problem Description)
          </span>
          <button
            type="button"
            onClick={addExample}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add Example
          </button>
        </div>

        <div className="space-y-2.5">
          {examples.map((ex, idx) => (
            <div
              key={idx}
              className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  placeholder="Input summary (e.g. departments=[...], employees=[...])"
                  value={ex.input || ""}
                  onChange={(e) => {
                    const next = examples.map((item, i) =>
                      i === idx ? { ...item, input: e.target.value } : item
                    );
                    updatePayload({ example_testcases: next });
                  }}
                  className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-brand-600 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Expected output rows"
                  value={ex.output || ""}
                  onChange={(e) => {
                    const next = examples.map((item, i) =>
                      i === idx ? { ...item, output: e.target.value } : item
                    );
                    updatePayload({ example_testcases: next });
                  }}
                  className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-brand-600 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Explanation"
                  value={ex.explanation || ""}
                  onChange={(e) => {
                    const next = examples.map((item, i) =>
                      i === idx ? { ...item, explanation: e.target.value } : item
                    );
                    updatePayload({ example_testcases: next });
                  }}
                  className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-brand-600 focus:outline-none"
                />
                <div className="flex items-center justify-end sm:col-span-1">
                  {examples.length > 0 && (
                    <button
                      type="button"
                      aria-label="Remove SQL example"
                      onClick={() =>
                        updatePayload({
                          example_testcases: examples.filter((_, i) => i !== idx),
                        })
                      }
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2">
                <input
                  type="text"
                  placeholder="Optional ER / table diagram image URL (https://...) or upload image"
                  value={ex.image || ""}
                  onChange={(e) => {
                    const next = examples.map((item, i) =>
                      i === idx ? { ...item, image: e.target.value } : item
                    );
                    updatePayload({ example_testcases: next });
                  }}
                  className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-brand-600 focus:outline-none sm:w-auto sm:min-w-[200px]"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-50">
                  <ImagePlus className="h-3.5 w-3.5" />
                  Upload Diagram
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      try {
                        const dataUrl = await readExampleImageFile(file);
                        const next = examples.map((item, i) =>
                          i === idx ? { ...item, image: dataUrl } : item
                        );
                        updatePayload({ example_testcases: next });
                        addToast("Diagram image attached.", "success");
                      } catch (err) {
                        addToast(err.message || "Could not load image.", "error");
                      }
                    }}
                  />
                </label>
                {ex.image && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = examples.map((item, i) =>
                        i === idx ? { ...item, image: "" } : item
                      );
                      updatePayload({ example_testcases: next });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <X className="h-3 w-3" /> Remove
                  </button>
                )}
              </div>

              {ex.image && (
                <div className="rounded-lg border border-sky-200 bg-white p-2">
                  <img
                    src={ex.image}
                    alt={`SQL Example ${idx + 1}`}
                    className="max-h-36 max-w-full rounded object-contain"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Multi-Table Seed Datasets */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              {activeDbKey
                ? "Predefined Realistic Dataset & Live Reference Verification"
                : "Dataset Seed Inputs (Multi-Table INSERT Statements — Expected Auto-Matched from Reference Query)"}
            </span>
            <p className="text-[11px] text-slate-500">
              {activeDbKey
                ? "Student queries and your Reference SQL both run automatically against all 6 predefined tables in PGlite. You may leave the seed SQL blank."
                : "Insert parent table rows before FK child table rows. Both Sample and Hidden outputs are computed live in PGlite from your Reference Query."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!pgReady || testingRef}
              onClick={handleTestReferenceInBrowser}
            >
              {testingRef ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5 text-sky-600" />
              )}
              {testingRef ? "Running PGlite..." : "Verify Reference Query (PGlite)"}
            </Button>
            <button
              type="button"
              onClick={() => addDatasetCase(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100"
            >
              <Plus className="h-3.5 w-3.5" /> Add Sample Dataset
            </button>
            <button
              type="button"
              onClick={() => addDatasetCase(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <Plus className="h-3.5 w-3.5" /> Add Hidden Dataset
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {testCases.map((tc, idx) => (
            <div
              key={idx}
              className={`rounded-xl border p-3 ${
                tc.is_sample ? "border-sky-200 bg-sky-50/30" : "border-slate-200 bg-slate-50/70"
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={tc.is_sample ? "info" : "neutral"}>
                    {tc.is_sample ? "Sample Dataset" : "Hidden Dataset"}
                  </Badge>
                  <input
                    type="text"
                    value={tc.label || ""}
                    onChange={(e) => {
                      const next = testCases.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item
                      );
                      updatePayload({ input_testcases: next });
                    }}
                    placeholder={`Dataset ${idx + 1}`}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold"
                  />
                  <label className="inline-flex items-center gap-1 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={Boolean(tc.is_sample)}
                      onChange={(e) => {
                        const next = testCases.map((item, i) =>
                          i === idx ? { ...item, is_sample: e.target.checked } : item
                        );
                        updatePayload({ input_testcases: next });
                      }}
                    />
                    Visible in Run Sample
                  </label>
                </div>

                {testCases.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove SQL dataset"
                    onClick={() =>
                      updatePayload({
                        input_testcases: testCases.filter((_, i) => i !== idx),
                      })
                    }
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <textarea
                rows={tc.use_predefined_seed && !tc.seed_sql ? 2 : 4}
                spellCheck={false}
                value={tc.seed_sql || ""}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  const next = testCases.map((item, i) =>
                    i === idx
                      ? {
                          ...item,
                          seed_sql: nextVal,
                          use_predefined_seed: Boolean(activeDbKey) && !nextVal.trim(),
                        }
                      : item
                  );
                  updatePayload({ input_testcases: next });
                }}
                placeholder={
                  activeDbKey
                    ? "Leave blank to automatically seed all 6 predefined tables, or enter custom INSERT SQL to override."
                    : `INSERT INTO departments (dept_id, dept_name, budget) VALUES (1, 'Engineering', 500000);\nINSERT INTO employees (emp_id, emp_name, salary, dept_id) VALUES (101, 'Alice', 110000, 1);`
                }
                className="w-full rounded-lg border border-slate-300 bg-white p-2 font-mono text-xs text-slate-800 focus:border-brand-600 focus:outline-none"
              />
            </div>
          ))}
        </div>

        {/* Live PGlite Reference Verification Output */}
        {refVerifyResult && (
          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">
                PGlite Live Reference Output Preview ({refVerifyResult.totalDurationMs} ms)
              </span>
              <Badge variant={refVerifyResult.overallStatus === "Runtime Error" ? "danger" : "success"}>
                {refVerifyResult.overallStatus}
              </Badge>
            </div>
            {(refVerifyResult.testResults || []).map((r, i) => (
              <div key={i} className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-semibold text-slate-800">{r.label}</span>
                  {r.passed ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {(r.actual?.rows || []).length} rows
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                      <XCircle className="h-3.5 w-3.5" /> {r.reason}
                    </span>
                  )}
                </div>
                {r.actual?.fields?.length > 0 && (
                  <div className="overflow-x-auto rounded border border-slate-200">
                    <table className="w-full text-left font-mono text-[11px]">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          {r.actual.fields.map((f, fi) => (
                            <th key={fi} className="border-b border-slate-200 px-2 py-1">
                              {f.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(r.actual.rows || []).slice(0, 8).map((row, ri) => (
                          <tr key={ri} className="border-b border-slate-100 last:border-0">
                            {row.map((cell, ci) => (
                              <td key={ci} className="px-2 py-1 text-slate-800">
                                {cell === null ? "NULL" : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
