import {
  AlertCircle,
  BookMarked,
  BookOpenCheck,
  CheckSquare,
  ChevronDownSquare,
  Code2,
  FileCode2,
  GitBranch,
  Heading,
  HelpCircle,
  Image as ImageIcon,
  Lightbulb,
  Pilcrow,
  Sigma,
  Table2,
  Video,
} from "lucide-react";

export const BLOCK_GROUPS = [
  {
    group: "Core Content",
    items: [
      { type: "heading", label: "Heading", description: "H1, H2, or H3 section title", icon: Heading },
      { type: "paragraph", label: "Paragraph", description: "Rich formatted text with bold, italic, code & lists", icon: Pilcrow },
      { type: "definition", label: "Definition", description: "Highlighted key concept definition card", icon: BookMarked },
      { type: "callout", label: "Callout", description: "Note, warning, important, or tip banner", icon: AlertCircle },
      { type: "references", label: "References", description: "External docs, articles, and further reading", icon: BookOpenCheck },
    ],
  },
  {
    group: "Technical & Visual",
    items: [
      { type: "code", label: "Code", description: "Syntax-highlighted multi-language snippet", icon: Code2 },
      { type: "table", label: "Table", description: "Dynamic rows and columns grid", icon: Table2 },
      { type: "diagram", label: "Diagram", description: "Flowchart and architecture node builder", icon: GitBranch },
      { type: "formula", label: "Formula", description: "Mathematical expressions and notation", icon: Sigma },
      { type: "image", label: "Image", description: "Upload image or URL with caption & alt text", icon: ImageIcon },
      { type: "video", label: "Video", description: "Video embed URL and lesson description", icon: Video },
    ],
  },
  {
    group: "Interactive & Practice",
    items: [
      { type: "example", label: "Example", description: "Worked input, output, and explanation", icon: Lightbulb },
      { type: "accordion", label: "Accordion", description: "Collapsible Q&A or deep-dive sections", icon: ChevronDownSquare },
      { type: "interview_qa", label: "Interview Q&A", description: "Question, difficulty tag, and reveal answer", icon: HelpCircle },
      { type: "quiz", label: "Quiz", description: "MCQ, multiple select, or true/false check", icon: CheckSquare },
      { type: "practice_task", label: "Practice Task", description: "Problem, constraints, and test cases", icon: FileCode2 },
    ],
  },
];

export const BLOCK_META_MAP = Object.fromEntries(
  BLOCK_GROUPS.flatMap((g) => g.items.map((item) => [item.type, item]))
);

export function makeBlockId(prefix = "blk") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultBlock(type) {
  const id = makeBlockId(type);
  switch (type) {
    case "heading":
      return { id, type, data: { level: "h2", text: "" } };
    case "paragraph":
      return { id, type, data: { text: "" } };
    case "definition":
      return { id, type, data: { term: "", definition: "", key_point: "" } };
    case "image":
      return { id, type, data: { src: "", caption: "", alt: "" } };
    case "code":
      return { id, type, data: { language: "java", filename: "", code: "" } };
    case "table":
      return {
        id,
        type,
        data: {
          title: "",
          headers: ["Column 1", "Column 2"],
          rows: [
            ["", ""],
            ["", ""],
          ],
        },
      };
    case "accordion":
      return {
        id,
        type,
        data: {
          title: "",
          items: [{ question: "", answer: "" }],
        },
      };
    case "example":
      return { id, type, data: { title: "Example", input: "", output: "", explanation: "" } };
    case "interview_qa":
      return { id, type, data: { question: "", answer: "", difficulty: "Medium" } };
    case "quiz":
      return {
        id,
        type,
        data: {
          quiz_type: "mcq", // "mcq" | "multiple_select" | "true_false"
          question: "",
          options: ["", "", "", ""],
          correct_option_index: 0,
          correct_option_indices: [0],
          correct_answer: true,
          explanation: "",
          bank_item_id: null,
        },
      };
    case "diagram":
      return {
        id,
        type,
        data: {
          diagram_type: "flowchart", // "flowchart" | "architecture"
          direction: "LR", // "LR" | "TB"
          title: "Flowchart / Architecture",
          nodes: [
            { id: "n1", label: "Start / Client", shape: "start_end" },
            { id: "n2", label: "Process / API", shape: "process" },
            { id: "n3", label: "Database", shape: "database" },
          ],
          edges: [
            { from: "n1", to: "n2", label: "Request" },
            { from: "n2", to: "n3", label: "Query" },
          ],
        },
      };
    case "callout":
      return { id, type, data: { variant: "note", title: "Note", text: "" } };
    case "video":
      return { id, type, data: { url: "", title: "", description: "", duration: "" } };
    case "formula":
      return { id, type, data: { title: "", expression: "T(n) = O(n log n)", description: "" } };
    case "practice_task":
      return {
        id,
        type,
        data: {
          title: "",
          difficulty: "Medium",
          problem: "",
          constraints: [""],
          test_cases: [{ input: "", output: "", is_sample: true }],
          starter_code: "",
          bank_item_id: null,
          question_type: null,
        },
      };
    case "references":
      return {
        id,
        type,
        data: {
          title: "References & Further Reading",
          items: [{ title: "", url: "", source: "", note: "" }],
        },
      };
    default:
      return { id, type: "paragraph", data: { text: "" } };
  }
}

export function normalizeVideoEmbedUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return { kind: "none", embedUrl: "" };

  // YouTube watch / short / embed
  const ytWatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/);
  if (ytWatch) {
    return { kind: "iframe", embedUrl: `https://www.youtube.com/embed/${ytWatch[1]}` };
  }
  if (url.includes("youtube.com/embed/")) {
    return { kind: "iframe", embedUrl: url };
  }
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch) {
    return { kind: "iframe", embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
  }
  const gdriveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (gdriveMatch) {
    return { kind: "iframe", embedUrl: `https://drive.google.com/file/d/${gdriveMatch[1]}/preview` };
  }
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) {
    return { kind: "video", embedUrl: url };
  }
  return { kind: "link", embedUrl: url };
}
