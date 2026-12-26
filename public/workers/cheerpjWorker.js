/* eslint-disable no-restricted-globals */
/**
 * Dedicated Web Worker hosting CheerpJ 5.0 (OpenJDK 17 WebAssembly runtime).
 *
 * High-speed execution & memory design:
 * - Precompiles __SummaRunner, __SummaCodec, and DSA node helpers (ListNode/TreeNode/Node) once at boot.
 * - Compiles user Java sources strictly in RAM via javax.tools.JavaCompiler -> byte[] (zero virtual disk churn).
 * - Supports compile-only, single-turn compile-and-execute, and zero-compile bytecode bundle execution.
 * - Maintains an LRU cache of compiled bytecode bundles per worker for 0ms repeat/custom/sharded runs.
 */

const CHEERPJ_LOADER_URL = "https://cjrtnc.leaningtech.com/5.0/loader.js";
const RUNNER_JAR_APP_PATH = "/app/workers/summa_runner.jar";
const STDIN_PATH = "/str/__summa_stdin.txt";
const BUNDLE_PATH = "/str/__summa_bundle.txt";

const DSA_NODE_FILES = [
  {
    filename: "ListNode.java",
    content: `public class ListNode {
    public int val;
    public ListNode next;
    public ListNode() {}
    public ListNode(int val) { this.val = val; }
    public ListNode(int val, ListNode next) { this.val = val; this.next = next; }
}
`,
  },
  {
    filename: "TreeNode.java",
    content: `public class TreeNode {
    public int val;
    public TreeNode left;
    public TreeNode right;
    public TreeNode() {}
    public TreeNode(int val) { this.val = val; }
    public TreeNode(int val, TreeNode left, TreeNode right) {
        this.val = val;
        this.left = left;
        this.right = right;
    }
}
`,
  },
  {
    filename: "Node.java",
    content: `import java.util.*;

public class Node {
    public int val;
    public List<Node> neighbors;
    public Node() {
        val = 0;
        neighbors = new ArrayList<Node>();
    }
    public Node(int _val) {
        val = _val;
        neighbors = new ArrayList<Node>();
    }
    public Node(int _val, ArrayList<Node> _neighbors) {
        val = _val;
        neighbors = _neighbors;
    }
}
`,
  },
];

const SUMMA_CODEC_JAVA = `
import java.io.*;
import java.lang.reflect.Array;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.Function;

public class __SummaCodec {
    public static String readLineRequired(BufferedReader br) throws IOException {
        String line = br.readLine();
        return line == null ? "" : line.trim();
    }

    public static String decodeB64(String b64) {
        if (b64 == null || b64.isEmpty()) return "";
        return new String(Base64.getDecoder().decode(b64), StandardCharsets.UTF_8);
    }

    public static int[] readIntArray(BufferedReader br) throws IOException {
        int len = Integer.parseInt(readLineRequired(br));
        String line = br.readLine();
        if (len == 0) return new int[0];
        String[] parts = line == null ? new String[0] : line.trim().split("\\\\s+");
        int[] arr = new int[len];
        for (int i = 0; i < len && i < parts.length; i++) {
            if (!parts[i].isEmpty()) arr[i] = Integer.parseInt(parts[i]);
        }
        return arr;
    }

    public static long[] readLongArray(BufferedReader br) throws IOException {
        int len = Integer.parseInt(readLineRequired(br));
        String line = br.readLine();
        if (len == 0) return new long[0];
        String[] parts = line == null ? new String[0] : line.trim().split("\\\\s+");
        long[] arr = new long[len];
        for (int i = 0; i < len && i < parts.length; i++) {
            if (!parts[i].isEmpty()) arr[i] = Long.parseLong(parts[i]);
        }
        return arr;
    }

    public static double[] readDoubleArray(BufferedReader br) throws IOException {
        int len = Integer.parseInt(readLineRequired(br));
        String line = br.readLine();
        if (len == 0) return new double[0];
        String[] parts = line == null ? new String[0] : line.trim().split("\\\\s+");
        double[] arr = new double[len];
        for (int i = 0; i < len && i < parts.length; i++) {
            if (!parts[i].isEmpty()) arr[i] = Double.parseDouble(parts[i]);
        }
        return arr;
    }

    public static String[] readStringArray(BufferedReader br) throws IOException {
        int len = Integer.parseInt(readLineRequired(br));
        String[] arr = new String[len];
        for (int i = 0; i < len; i++) {
            arr[i] = decodeB64(readLineRequired(br));
        }
        return arr;
    }

    public static int[][] readIntMatrix(BufferedReader br) throws IOException {
        int rows = Integer.parseInt(readLineRequired(br));
        int[][] matrix = new int[rows][];
        for (int r = 0; r < rows; r++) {
            matrix[r] = readIntArray(br);
        }
        return matrix;
    }

    public static Object readJsonValue(BufferedReader br) throws IOException {
        String rawJson = decodeB64(readLineRequired(br));
        if (rawJson == null || rawJson.trim().isEmpty()) return null;
        return new MiniJsonParser(rawJson).parseValue();
    }

    public static int __toInt(Object val) {
        if (val == null) return 0;
        if (val instanceof Number) return ((Number) val).intValue();
        return Integer.parseInt(String.valueOf(val));
    }

    public static long __toLong(Object val) {
        if (val == null) return 0L;
        if (val instanceof Number) return ((Number) val).longValue();
        return Long.parseLong(String.valueOf(val));
    }

    public static double __toDouble(Object val) {
        if (val == null) return 0.0;
        if (val instanceof Number) return ((Number) val).doubleValue();
        return Double.parseDouble(String.valueOf(val));
    }

    public static float __toFloat(Object val) {
        if (val == null) return 0.0f;
        if (val instanceof Number) return ((Number) val).floatValue();
        return Float.parseFloat(String.valueOf(val));
    }

    public static short __toShort(Object val) {
        if (val == null) return (short) 0;
        if (val instanceof Number) return ((Number) val).shortValue();
        return Short.parseShort(String.valueOf(val));
    }

    public static byte __toByte(Object val) {
        if (val == null) return (byte) 0;
        if (val instanceof Number) return ((Number) val).byteValue();
        return Byte.parseByte(String.valueOf(val));
    }

    public static boolean __toBool(Object val) {
        if (val == null) return false;
        if (val instanceof Boolean) return (Boolean) val;
        return Boolean.parseBoolean(String.valueOf(val));
    }

    public static char __toChar(Object val) {
        if (val == null) return '\\0';
        if (val instanceof Character) return (Character) val;
        if (val instanceof Number) return (char) ((Number) val).intValue();
        String s = String.valueOf(val);
        return s.isEmpty() ? '\\0' : s.charAt(0);
    }

    public static String toJsonString(String s) {
        if (s == null) return "null";
        StringBuilder sb = new StringBuilder("\\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '\\\\': sb.append("\\\\\\\\"); break;
                case '"': sb.append("\\\\\\""); break;
                case '\\n': sb.append("\\\\n"); break;
                case '\\r': sb.append("\\\\r"); break;
                case '\\t': sb.append("\\\\t"); break;
                default: sb.append(c);
            }
        }
        sb.append('"');
        return sb.toString();
    }

    public static String toJsonIntArray(int[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(arr[i]);
        }
        return sb.append("]").toString();
    }

    public static String toJsonLongArray(long[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(arr[i]);
        }
        return sb.append("]").toString();
    }

    public static String toJsonDoubleArray(double[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(arr[i]);
        }
        return sb.append("]").toString();
    }

    public static String toJsonStringArray(String[] arr) {
        if (arr == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < arr.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(toJsonString(arr[i]));
        }
        return sb.append("]").toString();
    }

    public static String toJsonIntMatrix(int[][] matrix) {
        if (matrix == null) return "null";
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < matrix.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(toJsonIntArray(matrix[i]));
        }
        return sb.append("]").toString();
    }

    public static String toJsonSortedIntSet(Set<Integer> set) {
        if (set == null) return "null";
        List<Integer> sorted = new ArrayList<>(set);
        sorted.sort(Comparator.nullsFirst(Integer::compareTo));
        return toJsonAny(sorted);
    }

    public static String toJsonSortedStringSet(Set<String> set) {
        if (set == null) return "null";
        List<String> sorted = new ArrayList<>(set);
        sorted.sort(Comparator.nullsFirst(String::compareTo));
        return toJsonAny(sorted);
    }

    public static String toJsonAny(Object obj) {
        return toJsonAny(obj, null);
    }

    public static String toJsonAny(Object obj, Function<Object, String> customNodeSerializer) {
        if (obj == null) return "null";
        if (obj instanceof Boolean || obj instanceof Number) return String.valueOf(obj);
        if (obj instanceof Character) return toJsonString(String.valueOf(obj));
        if (obj instanceof String) return toJsonString((String) obj);
        if (customNodeSerializer != null) {
            String custom = customNodeSerializer.apply(obj);
            if (custom != null) return custom;
        }
        if (obj.getClass().isArray()) {
            int len = Array.getLength(obj);
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < len; i++) {
                if (i > 0) sb.append(",");
                sb.append(toJsonAny(Array.get(obj, i), customNodeSerializer));
            }
            return sb.append("]").toString();
        }
        if (obj instanceof Collection) {
            StringBuilder sb = new StringBuilder("[");
            boolean first = true;
            for (Object item : (Collection<?>) obj) {
                if (!first) sb.append(",");
                sb.append(toJsonAny(item, customNodeSerializer));
                first = false;
            }
            return sb.append("]").toString();
        }
        if (obj instanceof Map) {
            Map<?, ?> rawMap = (Map<?, ?>) obj;
            List<Map.Entry<?, ?>> entries = new ArrayList<>(rawMap.entrySet());
            entries.sort((a, b) -> {
                Object ka = a.getKey();
                Object kb = b.getKey();
                if (ka instanceof Integer && kb instanceof Integer) {
                    return Integer.compare((Integer) ka, (Integer) kb);
                }
                return String.valueOf(ka).compareTo(String.valueOf(kb));
            });
            StringBuilder sb = new StringBuilder("{");
            boolean first = true;
            for (Map.Entry<?, ?> e : entries) {
                if (!first) sb.append(",");
                sb.append(toJsonString(String.valueOf(e.getKey()))).append(":").append(toJsonAny(e.getValue(), customNodeSerializer));
                first = false;
            }
            return sb.append("}").toString();
        }
        return toJsonString(String.valueOf(obj));
    }

    public static final class MiniJsonParser {
        private final String s;
        private int pos = 0;

        public MiniJsonParser(String s) {
            this.s = s;
        }

        private void skipWs() {
            while (pos < s.length() && Character.isWhitespace(s.charAt(pos))) pos++;
        }

        public Object parseValue() {
            skipWs();
            if (pos >= s.length()) return null;
            char c = s.charAt(pos);
            if (c == '{') return parseObject();
            if (c == '[') return parseArray();
            if (c == '"') return parseString();
            if (c == 't' && s.startsWith("true", pos)) { pos += 4; return Boolean.TRUE; }
            if (c == 'f' && s.startsWith("false", pos)) { pos += 5; return Boolean.FALSE; }
            if (c == 'n' && s.startsWith("null", pos)) { pos += 4; return null; }
            return parseNumber();
        }

        private List<Object> parseArray() {
            List<Object> list = new ArrayList<>();
            pos++;
            skipWs();
            if (pos < s.length() && s.charAt(pos) == ']') { pos++; return list; }
            while (pos < s.length()) {
                list.add(parseValue());
                skipWs();
                if (pos < s.length() && s.charAt(pos) == ',') { pos++; continue; }
                if (pos < s.length() && s.charAt(pos) == ']') { pos++; break; }
                break;
            }
            return list;
        }

        private Map<String, Object> parseObject() {
            Map<String, Object> map = new LinkedHashMap<>();
            pos++;
            skipWs();
            if (pos < s.length() && s.charAt(pos) == '}') { pos++; return map; }
            while (pos < s.length()) {
                skipWs();
                String key = parseString();
                skipWs();
                if (pos < s.length() && s.charAt(pos) == ':') pos++;
                Object val = parseValue();
                map.put(key, val);
                skipWs();
                if (pos < s.length() && s.charAt(pos) == ',') { pos++; continue; }
                if (pos < s.length() && s.charAt(pos) == '}') { pos++; break; }
                break;
            }
            return map;
        }

        private String parseString() {
            StringBuilder sb = new StringBuilder();
            if (pos < s.length() && s.charAt(pos) == '"') pos++;
            while (pos < s.length()) {
                char c = s.charAt(pos++);
                if (c == '"') break;
                if (c == '\\\\' && pos < s.length()) {
                    char esc = s.charAt(pos++);
                    switch (esc) {
                        case '"': sb.append('"'); break;
                        case '\\\\': sb.append('\\\\'); break;
                        case '/': sb.append('/'); break;
                        case 'b': sb.append('\\b'); break;
                        case 'f': sb.append('\\f'); break;
                        case 'n': sb.append('\\n'); break;
                        case 'r': sb.append('\\r'); break;
                        case 't': sb.append('\\t'); break;
                        case 'u':
                            if (pos + 4 <= s.length()) {
                                sb.append((char) Integer.parseInt(s.substring(pos, pos + 4), 16));
                                pos += 4;
                            }
                            break;
                        default: sb.append(esc);
                    }
                } else {
                    sb.append(c);
                }
            }
            return sb.toString();
        }

        private Number parseNumber() {
            int start = pos;
            if (pos < s.length() && s.charAt(pos) == '-') pos++;
            while (pos < s.length() && Character.isDigit(s.charAt(pos))) pos++;
            boolean isFloat = false;
            if (pos < s.length() && s.charAt(pos) == '.') {
                isFloat = true;
                pos++;
                while (pos < s.length() && Character.isDigit(s.charAt(pos))) pos++;
            }
            if (pos < s.length() && (s.charAt(pos) == 'e' || s.charAt(pos) == 'E')) {
                isFloat = true;
                pos++;
                if (pos < s.length() && (s.charAt(pos) == '+' || s.charAt(pos) == '-')) pos++;
                while (pos < s.length() && Character.isDigit(s.charAt(pos))) pos++;
            }
            String numStr = s.substring(start, pos);
            if (isFloat) return Double.parseDouble(numStr);
            return Long.parseLong(numStr);
        }
    }
}
`;

const SUMMA_RUNNER_JAVA = `
import java.io.*;
import java.lang.reflect.*;
import java.net.URI;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import javax.tools.*;

public class __SummaRunner {
    private static final String EVT_PREFIX = "__SUMMA_EVT__:";
    private static final JavaCompiler SYSTEM_COMPILER = ToolProvider.getSystemJavaCompiler();

    private static void emit(PrintStream rawOut, String tag, byte[] bytes, int off, int len) {
        if (len <= 0) return;
        byte[] slice = new byte[len];
        System.arraycopy(bytes, off, slice, 0, len);
        String b64 = Base64.getEncoder().encodeToString(slice);
        synchronized (rawOut) {
            rawOut.print(EVT_PREFIX + tag + ":" + b64 + "\\n");
            rawOut.flush();
        }
    }

    private static void emitString(PrintStream rawOut, String tag, String text) {
        if (text == null) text = "";
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        String b64 = Base64.getEncoder().encodeToString(bytes);
        synchronized (rawOut) {
            rawOut.print(EVT_PREFIX + tag + ":" + b64 + "\\n");
            rawOut.flush();
        }
    }

    private static class TaggedOutputStream extends OutputStream {
        private final PrintStream rawOut;
        private final String tag;
        private final ByteArrayOutputStream buf = new ByteArrayOutputStream(512);

        TaggedOutputStream(PrintStream rawOut, String tag) {
            this.rawOut = rawOut;
            this.tag = tag;
        }

        @Override
        public synchronized void write(int b) {
            buf.write(b);
            if (b == '\\n' || buf.size() >= 512) {
                flushBuffer();
            }
        }

        @Override
        public synchronized void write(byte[] b, int off, int len) {
            if (b == null) throw new NullPointerException();
            if (off < 0 || len < 0 || off + len > b.length) throw new IndexOutOfBoundsException();
            buf.write(b, off, len);
            boolean hasNewline = false;
            for (int i = off; i < off + len; i++) {
                if (b[i] == '\\n') {
                    hasNewline = true;
                    break;
                }
            }
            if (hasNewline || buf.size() >= 512) {
                flushBuffer();
            }
        }

        @Override
        public synchronized void flush() {
            flushBuffer();
        }

        private void flushBuffer() {
            if (buf.size() > 0) {
                byte[] data = buf.toByteArray();
                buf.reset();
                emit(rawOut, tag, data, 0, data.length);
            }
        }
    }

    private static final class MemSource extends SimpleJavaFileObject {
        private final String code;
        private final String cleanName;
        MemSource(String name, String code) {
            super(URI.create("mem:///" + name.replaceFirst("^/+", "")), Kind.SOURCE);
            this.cleanName = name.replaceFirst("^/+", "");
            this.code = code;
        }
        @Override
        public String getName() {
            return cleanName;
        }
        @Override
        public CharSequence getCharContent(boolean ignoreEncodingErrors) {
            return code;
        }
    }

    private static final class MemClassOutput extends SimpleJavaFileObject {
        private final String className;
        private final Map<String, byte[]> store;
        MemClassOutput(String className, Kind kind, Map<String, byte[]> store) {
            super(URI.create("mem:///out/" + className.replace('.', '/') + kind.extension), kind);
            this.className = className;
            this.store = store;
        }
        @Override
        public OutputStream openOutputStream() {
            return new ByteArrayOutputStream() {
                @Override
                public void close() throws IOException {
                    super.close();
                    store.put(className, toByteArray());
                }
            };
        }
    }

    private static final class MemFileManager extends ForwardingJavaFileManager<StandardJavaFileManager> {
        private final Map<String, byte[]> store;
        MemFileManager(StandardJavaFileManager fileManager, Map<String, byte[]> store) {
            super(fileManager);
            this.store = store;
        }
        @Override
        public JavaFileObject getJavaFileForOutput(Location location, String className, JavaFileObject.Kind kind, FileObject sibling) {
            return new MemClassOutput(className, kind, store);
        }
    }

    private static final class MemClassLoader extends ClassLoader {
        private final Map<String, byte[]> store;
        MemClassLoader(Map<String, byte[]> store, ClassLoader parent) {
            super(parent);
            this.store = store;
        }
        @Override
        protected Class<?> findClass(String name) throws ClassNotFoundException {
            byte[] bytes = store.get(name);
            if (bytes != null) {
                return defineClass(name, bytes, 0, bytes.length);
            }
            throw new ClassNotFoundException(name);
        }
    }

    private static URL[] parseClasspathUrls(String cp) throws Exception {
        if (cp == null || cp.trim().isEmpty() || "-".equals(cp.trim())) return new URL[0];
        String[] parts = cp.split(File.pathSeparator);
        List<URL> urls = new ArrayList<>();
        for (String p : parts) {
            String trimmed = p.trim();
            if (!trimmed.isEmpty()) {
                urls.add(new File(trimmed).toURI().toURL());
            }
        }
        return urls.toArray(new URL[0]);
    }

    private static void invokeMainFromClassLoader(
        PrintStream rawOut,
        PrintStream rawErr,
        InputStream rawIn,
        ClassLoader loader,
        String mainClassName,
        String stdinFile
    ) {
        TaggedOutputStream outCapture = new TaggedOutputStream(rawOut, "OUT");
        TaggedOutputStream errCapture = new TaggedOutputStream(rawOut, "ERR");
        PrintStream capturedOut = new PrintStream(outCapture, true, StandardCharsets.UTF_8);
        PrintStream capturedErr = new PrintStream(errCapture, true, StandardCharsets.UTF_8);

        FileInputStream fileIn = null;
        try {
            File fIn = new File(stdinFile);
            if (fIn.exists()) {
                fileIn = new FileInputStream(fIn);
                System.setIn(fileIn);
            } else {
                System.setIn(new ByteArrayInputStream(new byte[0]));
            }
            System.setOut(capturedOut);
            System.setErr(capturedErr);

            Class<?> cls;
            try {
                cls = Class.forName(mainClassName, true, loader);
            } catch (ClassNotFoundException e) {
                emitString(rawOut, "STATUS", "MISSING_MAIN_CLASS");
                emitString(rawOut, "EXCTYPE", "ClassNotFoundException: Class '" + mainClassName + "' was not found.");
                emitString(rawOut, "EXC", "Expected public class " + mainClassName + " with public static void main(String[] args).");
                return;
            }

            Method mainMethod;
            try {
                mainMethod = cls.getMethod("main", String[].class);
            } catch (NoSuchMethodException e) {
                emitString(rawOut, "STATUS", "MISSING_MAIN_METHOD");
                emitString(rawOut, "EXCTYPE", "NoSuchMethodException: public static void main(String[] args) not found in " + mainClassName);
                emitString(rawOut, "EXC", "Define public static void main(String[] args) inside class " + mainClassName + ".");
                return;
            }

            if (!Modifier.isStatic(mainMethod.getModifiers())) {
                emitString(rawOut, "STATUS", "MISSING_MAIN_METHOD");
                emitString(rawOut, "EXCTYPE", "IllegalStateException: main(String[] args) must be static.");
                emitString(rawOut, "EXC", "Declare main as: public static void main(String[] args)");
                return;
            }

            mainMethod.setAccessible(true);
            try {
                mainMethod.invoke(null, (Object) new String[0]);
                capturedOut.flush();
                capturedErr.flush();
                emitString(rawOut, "STATUS", "OK");
            } catch (InvocationTargetException ite) {
                capturedOut.flush();
                capturedErr.flush();
                Throwable cause = ite.getCause() != null ? ite.getCause() : ite;
                StringWriter sw = new StringWriter();
                cause.printStackTrace(new PrintWriter(sw));
                emitString(rawOut, "STATUS", "RUNTIME_ERROR");
                emitString(rawOut, "EXCTYPE", cause.getClass().getName() + (cause.getMessage() != null ? ": " + cause.getMessage() : ""));
                emitString(rawOut, "EXC", sw.toString());
            }
        } catch (Throwable t) {
            capturedOut.flush();
            capturedErr.flush();
            StringWriter sw = new StringWriter();
            t.printStackTrace(new PrintWriter(sw));
            emitString(rawOut, "STATUS", "RUNTIME_ERROR");
            emitString(rawOut, "EXCTYPE", t.getClass().getName() + (t.getMessage() != null ? ": " + t.getMessage() : ""));
            emitString(rawOut, "EXC", sw.toString());
        } finally {
            try { capturedOut.flush(); } catch (Throwable ignored) {}
            try { capturedErr.flush(); } catch (Throwable ignored) {}
            System.setOut(rawOut);
            System.setErr(rawErr);
            System.setIn(rawIn);
            if (fileIn != null) {
                try { fileIn.close(); } catch (Throwable ignored) {}
            }
        }
    }

    private static Map<String, byte[]> compileInMemory(
        PrintStream rawOut,
        String classpath,
        List<String> sourcePaths
    ) throws Exception {
        if (SYSTEM_COMPILER == null) {
            return null;
        }
        List<JavaFileObject> compilationUnits = new ArrayList<>(sourcePaths.size());
        for (String path : sourcePaths) {
            byte[] bytes = Files.readAllBytes(Paths.get(path));
            String src = new String(bytes, StandardCharsets.UTF_8);
            String shortName = path.startsWith("/str/") ? path.substring(5) : path;
            compilationUnits.add(new MemSource(shortName, src));
        }

        Map<String, byte[]> memStore = new ConcurrentHashMap<>();
        StringBuilder diagBuf = new StringBuilder();
        DiagnosticListener<JavaFileObject> diagListener = diagnostic -> {
            String file = diagnostic.getSource() != null ? diagnostic.getSource().getName() : "Solution.java";
            file = file.replaceFirst("^mem:///+", "").replaceFirst("^/+", "");
            long line = diagnostic.getLineNumber();
            String kind = diagnostic.getKind().name().toLowerCase(Locale.ROOT);
            if ("other".equals(kind) || "note".equals(kind)) kind = "note";
            else if ("mandatory_warning".equals(kind)) kind = "warning";
            String msg = diagnostic.getMessage(Locale.ROOT);
            if (line > 0) {
                diagBuf.append(file).append(":").append(line).append(": ").append(kind).append(": ").append(msg).append("\\n");
            } else {
                diagBuf.append(kind).append(": ").append(msg).append("\\n");
            }
        };

        List<String> options = new ArrayList<>();
        options.add("-proc:none");
        options.add("-implicit:none");
        options.add("-nowarn");
        options.add("-g:none");
        options.add("-encoding");
        options.add("UTF-8");
        if (classpath != null && !classpath.trim().isEmpty() && !"-".equals(classpath.trim())) {
            options.add("-cp");
            options.add(classpath);
        }

        try (StandardJavaFileManager stdFm = SYSTEM_COMPILER.getStandardFileManager(diagListener, Locale.ROOT, StandardCharsets.UTF_8);
             MemFileManager memFm = new MemFileManager(stdFm, memStore)) {
            JavaCompiler.CompilationTask task = SYSTEM_COMPILER.getTask(
                null,
                memFm,
                diagListener,
                options,
                null,
                compilationUnits
            );
            boolean ok = Boolean.TRUE.equals(task.call());
            if (!ok) {
                emitString(rawOut, "STATUS", "COMPILE_ERROR");
                emitString(rawOut, "COMPILEERR", diagBuf.toString());
                return Collections.emptyMap();
            }
        }
        return memStore;
    }

    private static void emitBundle(PrintStream rawOut, Map<String, byte[]> store) {
        if (store == null || store.isEmpty()) return;
        StringBuilder packed = new StringBuilder();
        for (Map.Entry<String, byte[]> entry : store.entrySet()) {
            if (packed.length() > 0) packed.append("|");
            packed.append(entry.getKey()).append(":").append(Base64.getEncoder().encodeToString(entry.getValue()));
        }
        emitString(rawOut, "BUNDLE", packed.toString());
    }

    public static void main(String[] args) throws Exception {
        PrintStream rawOut = System.out;
        PrintStream rawErr = System.err;
        InputStream rawIn = System.in;

        if (args.length == 0) {
            emitString(rawOut, "STATUS", "RUNNER_INVALID_ARGS");
            return;
        }

        String action = args[0];

        if ("compile_exec".equals(action)) {
            if (args.length < 6) {
                emitString(rawOut, "STATUS", "RUNNER_INVALID_ARGS");
                return;
            }
            String mode = args[1]; // "run" | "compile_only"
            String classpath = args[2];
            String mainClassName = args[3];
            String stdinFile = args[4];
            List<String> srcPaths = new ArrayList<>();
            for (int i = 5; i < args.length; i++) {
                srcPaths.add(args[i]);
            }

            Map<String, byte[]> compiled = compileInMemory(rawOut, classpath, srcPaths);
            if (compiled == null) {
                emitString(rawOut, "STATUS", "NO_SYSTEM_COMPILER");
                return;
            }
            if (compiled.isEmpty()) {
                return; // COMPILE_ERROR already emitted
            }

            emitBundle(rawOut, compiled);
            if ("compile_only".equals(mode)) {
                emitString(rawOut, "STATUS", "OK");
                return;
            }

            URL[] cpUrls = parseClasspathUrls(classpath);
            try (URLClassLoader parentLoader = new URLClassLoader(cpUrls, __SummaRunner.class.getClassLoader())) {
                MemClassLoader memLoader = new MemClassLoader(compiled, parentLoader);
                invokeMainFromClassLoader(rawOut, rawErr, rawIn, memLoader, mainClassName, stdinFile);
            }
            return;
        }

        if ("exec_bundle".equals(action)) {
            if (args.length < 5) {
                emitString(rawOut, "STATUS", "RUNNER_INVALID_ARGS");
                return;
            }
            String classpath = args[1];
            String bundleFile = args[2];
            String mainClassName = args[3];
            String stdinFile = args[4];

            byte[] raw = Files.readAllBytes(Paths.get(bundleFile));
            String packed = new String(raw, StandardCharsets.UTF_8).trim();
            Map<String, byte[]> store = new HashMap<>();
            if (!packed.isEmpty()) {
                for (String item : packed.split("\\\\|")) {
                    int idx = item.indexOf(':');
                    if (idx > 0) {
                        String clsName = item.substring(0, idx);
                        byte[] clsBytes = Base64.getDecoder().decode(item.substring(idx + 1));
                        store.put(clsName, clsBytes);
                    }
                }
            }
            URL[] cpUrls = parseClasspathUrls(classpath);
            try (URLClassLoader parentLoader = new URLClassLoader(cpUrls, __SummaRunner.class.getClassLoader())) {
                MemClassLoader memLoader = new MemClassLoader(store, parentLoader);
                invokeMainFromClassLoader(rawOut, rawErr, rawIn, memLoader, mainClassName, stdinFile);
            }
            return;
        }

        // Legacy directory-based execution fallback: args = [classesDir, mainClassName, stdinFile, (optional) extraCp]
        if (args.length < 3) {
            emitString(rawOut, "STATUS", "RUNNER_INVALID_ARGS");
            return;
        }
        String classesDir = args[0];
        String mainClassName = args[1];
        String stdinFile = args[2];
        String extraCp = args.length >= 4 ? args[3] : "";
        String combinedCp = (extraCp != null && !extraCp.isEmpty()) ? (classesDir + File.pathSeparator + extraCp) : classesDir;
        URL[] urls = parseClasspathUrls(combinedCp);
        try (URLClassLoader loader = new URLClassLoader(urls, __SummaRunner.class.getClassLoader())) {
            invokeMainFromClassLoader(rawOut, rawErr, rawIn, loader, mainClassName, stdinFile);
        }
    }
}
`;

let initialized = false;
let initPromise = null;
let runnerLib = null;
let activeJob = null;
let writtenStrFiles = [];
let runnerDir = `/files/r_${Date.now()}`;
let dsaHelpersDir = `/files/d_${Date.now()}`;
let currentClassesDir = `/files/b_${Date.now()}_0`;
let currentUseDsaHelpers = true;
let buildSeq = 0;

// In-worker bundle cache: buildHash -> { bundle, useDsaHelpers }
// Plus knownHashes for zero-copy builds living directly inside Java heap BUNDLE_CACHE.
const workerBundleCache = new Map();
const workerKnownHashes = new Set();
const MAX_WORKER_CACHE = 16;

function rememberWorkerBuild(hash, entry) {
  if (!hash) return;
  if (workerBundleCache.has(hash)) {
    workerBundleCache.delete(hash);
  }
  workerBundleCache.set(hash, entry);
  if (workerBundleCache.size > MAX_WORKER_CACHE) {
    const oldestKey = workerBundleCache.keys().next().value;
    workerBundleCache.delete(oldestKey);
  }
}

const nativeConsoleLog = console.log.bind(console);
const nativeConsoleError = console.error.bind(console);
const utf8Decoder = new TextDecoder("utf-8");

function decodeBase64Utf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return utf8Decoder.decode(bytes);
}

function handleConsoleLine(line, isErrorStream) {
  if (!activeJob) {
    return;
  }

  if (line.startsWith("__SUMMA_EVT__:")) {
    const firstColon = line.indexOf(":", 14);
    if (firstColon !== -1) {
      const tag = line.slice(14, firstColon);
      const b64 = line.slice(firstColon + 1).trim();
      let decoded = "";
      try {
        decoded = decodeBase64Utf8(b64);
      } catch (_err) {
        decoded = b64;
      }

      if (tag === "OUT") {
        activeJob.stdout += decoded;
        self.postMessage({
          type: "stream",
          jobId: activeJob.jobId,
          stream: "stdout",
          chunk: decoded,
        });
        return;
      }
      if (tag === "ERR") {
        activeJob.stderr += decoded;
        self.postMessage({
          type: "stream",
          jobId: activeJob.jobId,
          stream: "stderr",
          chunk: decoded,
        });
        return;
      }
      if (tag === "STATUS") {
        activeJob.runnerStatus = decoded.trim();
        return;
      }
      if (tag === "EXCTYPE") {
        activeJob.exceptionSummary = decoded.trim();
        return;
      }
      if (tag === "EXC") {
        activeJob.exceptionStack = decoded;
        return;
      }
      if (tag === "COMPILEERR") {
        activeJob.compileErrors = decoded;
        return;
      }
      if (tag === "BUNDLE") {
        activeJob.bundle = decoded;
        return;
      }
    }
  }

  if (isErrorStream) {
    activeJob.rawErrors.push(line);
  } else {
    activeJob.rawLogs.push(line);
  }
}

function appendConsoleChunk(text, isErrorStream) {
  if (!activeJob) return;
  const key = isErrorStream ? "errLineBuffer" : "logLineBuffer";
  activeJob[key] += text;
  let nlIdx = activeJob[key].indexOf("\n");
  while (nlIdx !== -1) {
    const line = activeJob[key].slice(0, nlIdx).replace(/\r$/, "");
    activeJob[key] = activeJob[key].slice(nlIdx + 1);
    handleConsoleLine(line, isErrorStream);
    nlIdx = activeJob[key].indexOf("\n");
  }
}

function flushConsoleBuffers() {
  if (!activeJob) return;
  if (activeJob.logLineBuffer.length > 0) {
    handleConsoleLine(activeJob.logLineBuffer.replace(/\r$/, ""), false);
    activeJob.logLineBuffer = "";
  }
  if (activeJob.errLineBuffer.length > 0) {
    handleConsoleLine(activeJob.errLineBuffer.replace(/\r$/, ""), true);
    activeJob.errLineBuffer = "";
  }
}

console.log = function (...args) {
  const text = args.map((a) => (typeof a === "string" ? a : String(a))).join(" ");
  if (activeJob) {
    appendConsoleChunk(text, false);
  }
  if (!text.includes("__SUMMA_EVT__:")) {
    nativeConsoleLog(...args);
  }
};

console.error = function (...args) {
  const text = args.map((a) => (typeof a === "string" ? a : String(a))).join(" ");
  if (activeJob) {
    appendConsoleChunk(text + "\n", true);
  }
  nativeConsoleError(...args);
};

function createDirAsync(path) {
  return new Promise((resolve) => {
    if (typeof self.cheerpOSCreateDir !== "function") {
      resolve(false);
      return;
    }
    try {
      const fileRef = {};
      self.cheerpOSCreateDir(path, fileRef, 0o777, () => {
        resolve(fileRef.exists === 5);
      });
    } catch (_err) {
      resolve(false);
    }
  });
}

function beginJob(jobId) {
  activeJob = {
    jobId,
    stdout: "",
    stderr: "",
    runnerStatus: "",
    exceptionSummary: "",
    exceptionStack: "",
    compileErrors: "",
    bundle: "",
    rawLogs: [],
    rawErrors: [],
    logLineBuffer: "",
    errLineBuffer: "",
  };
}

function finishJob() {
  flushConsoleBuffers();
  const finished = activeJob;
  activeJob = null;
  return finished;
}

function getEffectiveClasspath() {
  return runnerDir;
}

function writeSourceFilesToStr(files) {
  for (const prevPath of writtenStrFiles) {
    if (typeof self.cheerpOSRemoveStringFile === "function") {
      self.cheerpOSRemoveStringFile(prevPath);
    }
  }
  writtenStrFiles = [];

  const sourcePaths = [];
  for (const file of files) {
    const cleanName = file.filename.replace(/^\/+/, "");
    const vfsPath = `/str/${cleanName}`;
    self.cheerpOSAddStringFile(vfsPath, file.content);
    writtenStrFiles.push(vfsPath);
    sourcePaths.push(vfsPath);
  }
  return sourcePaths;
}

async function ensureInitialized() {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    self.postMessage({
      type: "init-progress",
      stage: "loading-loader",
      progress: 10,
      message: "Loading CheerpJ 5.0 runtime loader...",
    });

    try {
      importScripts(CHEERPJ_LOADER_URL);
    } catch (err) {
      throw new Error("importScripts(" + CHEERPJ_LOADER_URL + ") failed: " + (err?.message || err));
    }

    self.postMessage({
      type: "init-progress",
      stage: "initializing-jvm",
      progress: 30,
      message: "Initializing Java 17 OpenJDK WebAssembly runtime...",
    });

    await self.cheerpjInit({
      version: 17,
      status: "none",
      preloadProgress: (loaded, total) => {
        const pct = total > 0 ? Math.min(80, 30 + Math.round((loaded / total) * 50)) : 55;
        self.postMessage({
          type: "init-progress",
          stage: "downloading-jdk",
          progress: pct,
          loaded,
          total,
          message:
            total > 0
              ? `Loading OpenJDK 17 runtime (${Math.round((loaded / total) * 100)}%)...`
              : "Loading OpenJDK 17 modules...",
        });
      },
    });

    // Fast boot path: load precompiled Java 17 summa_runner.jar via Library Mode
    // (skips cold runtime javac on boot and keeps JavaCompiler + file manager warm in RAM).
    self.postMessage({
      type: "init-progress",
      stage: "loading-runner",
      progress: 84,
      message: "Loading precompiled Java 17 compiler engine...",
    });

    let loadedViaJar = false;
    try {
      if (typeof self.cheerpjRunLibrary === "function") {
        const lib = await self.cheerpjRunLibrary(RUNNER_JAR_APP_PATH);
        const RunnerCls = lib ? await lib.__SummaRunner : null;
        if (RunnerCls && typeof RunnerCls.runPacked === "function") {
          runnerLib = RunnerCls;
          runnerDir = RUNNER_JAR_APP_PATH;
          loadedViaJar = true;
        }
      }
    } catch (jarErr) {
      nativeConsoleError("Precompiled summa_runner.jar load failed, falling back to javac:", jarErr);
      runnerLib = null;
    }

    if (!loadedViaJar) {
      const nonce = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      runnerDir = `/files/r_${nonce}`;
      await createDirAsync(runnerDir);

      self.postMessage({
        type: "init-progress",
        stage: "warming-javac",
        progress: 88,
        message: "Preparing Java 17 codec & in-memory compiler...",
      });

      self.cheerpOSAddStringFile("/str/__SummaRunner.java", SUMMA_RUNNER_JAVA);
      self.cheerpOSAddStringFile("/str/__SummaCodec.java", SUMMA_CODEC_JAVA);

      beginJob("__init_runner__");
      let compileExit = 1;
      try {
        compileExit = await self.cheerpjRunMain(
          "com.sun.tools.javac.Main",
          "",
          "-proc:none",
          "-implicit:none",
          "-nowarn",
          "-g:none",
          "-encoding",
          "UTF-8",
          "-d",
          runnerDir,
          "/str/__SummaCodec.java",
          "/str/__SummaRunner.java"
        );
      } finally {
        const job = finishJob();
        if (compileExit !== 0) {
          const diag = [...job.rawLogs, ...job.rawErrors].join("\n");
          throw new Error(`Failed to initialize Java 17 runner (${compileExit}): ${diag}`);
        }
      }
    }

    initialized = true;
    self.postMessage({
      type: "init-progress",
      stage: "ready",
      progress: 100,
      message: "Java 17 OpenJDK runtime ready.",
    });
  })().catch((err) => {
    initPromise = null;
    initialized = false;
    throw err;
  });

  return initPromise;
}

async function runDiskFallbackCompile(jobId, sourcePaths, useDsaHelpers) {
  currentClassesDir = `/files/b_${Date.now()}_${++buildSeq}`;
  await createDirAsync(currentClassesDir);
  currentUseDsaHelpers = useDsaHelpers;
  const cp = getEffectiveClasspath(useDsaHelpers);

  beginJob(jobId);
  let exitCode = 1;
  try {
    exitCode = await self.cheerpjRunMain(
      "com.sun.tools.javac.Main",
      "",
      "-proc:none",
      "-implicit:none",
      "-nowarn",
      "-g:none",
      "-cp",
      cp,
      "-encoding",
      "UTF-8",
      "-d",
      currentClassesDir,
      ...sourcePaths
    );
  } catch (err) {
    const job = finishJob();
    return {
      success: false,
      exitCode: -1,
      rawOutput: err?.message || String(err),
      rawLogs: job.rawLogs,
      rawErrors: job.rawErrors,
    };
  }
  const job = finishJob();
  const rawOutput = [...job.rawLogs, ...job.rawErrors].filter(Boolean).join("\n");
  return {
    success: exitCode === 0,
    exitCode,
    rawOutput,
    rawLogs: job.rawLogs,
    rawErrors: job.rawErrors,
  };
}

async function invokeRunnerPacked(action, mode, buildHash, cp, mainClass, stdinFile, bundleFile, sourcePaths, emitBundleFlag) {
  if (runnerLib && typeof runnerLib.runPacked === "function") {
    const res = await runnerLib.runPacked(
      action,
      mode || "run",
      buildHash || "",
      cp || runnerDir,
      mainClass || "Main",
      stdinFile || STDIN_PATH,
      bundleFile || BUNDLE_PATH,
      Array.isArray(sourcePaths) ? sourcePaths.join("\n") : "",
      emitBundleFlag ? "1" : "0"
    );
    return res === "COMPILE_ERROR" || res === "ERROR" ? 1 : 0;
  }

  if (action === "exec_bundle") {
    return self.cheerpjRunMain(
      "__SummaRunner",
      runnerDir,
      "exec_bundle",
      cp,
      bundleFile,
      mainClass,
      stdinFile
    );
  }
  return self.cheerpjRunMain(
    "__SummaRunner",
    runnerDir,
    "compile_exec",
    mode || "run",
    cp,
    mainClass,
    stdinFile,
    ...(Array.isArray(sourcePaths) ? sourcePaths : [])
  );
}

async function handleWarmCompiler(msg) {
  const { jobId } = msg;
  await ensureInitialized();
  const startedAt = performance.now();
  let status = "SKIP";
  if (runnerLib && typeof runnerLib.warmCompiler === "function") {
    beginJob(jobId);
    try {
      status = await runnerLib.warmCompiler(runnerDir);
    } catch (err) {
      status = `ERR:${err?.message || err}`;
    } finally {
      finishJob();
    }
  }
  self.postMessage({
    type: "warm-result",
    jobId,
    status,
    durationMs: Math.round(performance.now() - startedAt),
  });
}

async function handleCompile(msg) {
  const { jobId, files, buildHash = "", useDsaHelpers = true } = msg;
  await ensureInitialized();

  const startedAt = performance.now();
  const cached = buildHash ? workerBundleCache.get(buildHash) : null;
  if (cached && cached.useDsaHelpers === Boolean(useDsaHelpers)) {
    currentUseDsaHelpers = Boolean(useDsaHelpers);
    self.postMessage({
      type: "compile-result",
      jobId,
      success: true,
      cached: true,
      bundle: cached.bundle,
      useDsaHelpers: Boolean(useDsaHelpers),
      exitCode: 0,
      rawOutput: "",
      rawLogs: [],
      rawErrors: [],
      durationMs: Math.round(performance.now() - startedAt),
    });
    return;
  }

  const sourcePaths = writeSourceFilesToStr(files);
  const cp = getEffectiveClasspath(Boolean(useDsaHelpers));

  beginJob(jobId);
  let jvmExit = 0;
  try {
    jvmExit = await invokeRunnerPacked(
      "compile_exec",
      "compile_only",
      buildHash,
      cp,
      "Main",
      STDIN_PATH,
      BUNDLE_PATH,
      sourcePaths,
      true
    );
  } catch (err) {
    const job = finishJob();
    self.postMessage({
      type: "compile-result",
      jobId,
      success: false,
      exitCode: -1,
      rawOutput: err?.message || String(err),
      rawLogs: job.rawLogs,
      rawErrors: job.rawErrors,
      durationMs: Math.round(performance.now() - startedAt),
    });
    return;
  }

  const job = finishJob();
  if (job.runnerStatus === "NO_SYSTEM_COMPILER") {
    const diskRes = await runDiskFallbackCompile(jobId, sourcePaths, Boolean(useDsaHelpers));
    self.postMessage({
      type: "compile-result",
      jobId,
      ...diskRes,
      bundle: "",
      useDsaHelpers: Boolean(useDsaHelpers),
      durationMs: Math.round(performance.now() - startedAt),
    });
    return;
  }

  const success = job.runnerStatus === "OK" && jvmExit === 0;
  if (success && buildHash) {
    workerKnownHashes.add(buildHash);
    if (job.bundle) {
      rememberWorkerBuild(buildHash, { bundle: job.bundle, useDsaHelpers: Boolean(useDsaHelpers) });
    }
  }
  const rawOutput =
    job.compileErrors || [...job.rawLogs, ...job.rawErrors].filter(Boolean).join("\n");

  self.postMessage({
    type: "compile-result",
    jobId,
    success,
    exitCode: success ? 0 : 1,
    bundle: job.bundle || "",
    useDsaHelpers: Boolean(useDsaHelpers),
    rawOutput,
    rawLogs: job.rawLogs,
    rawErrors: job.rawErrors,
    durationMs: Math.round(performance.now() - startedAt),
  });
}

async function handleExecuteBundle(msg) {
  const { jobId, bundle, buildHash = "", useDsaHelpers = true, mainClass = "Main", stdin = "" } = msg;
  await ensureInitialized();

  const startedAt = performance.now();
  self.cheerpOSAddStringFile(STDIN_PATH, stdin ?? "");
  // Only write the bundle file if not already known in this JVM's heap cache.
  if (!buildHash || !workerKnownHashes.has(buildHash) || !runnerLib) {
    self.cheerpOSAddStringFile(BUNDLE_PATH, bundle ?? "");
  }
  const cp = getEffectiveClasspath(Boolean(useDsaHelpers));

  beginJob(jobId);
  let jvmExitCode = 0;
  try {
    jvmExitCode = await invokeRunnerPacked(
      "exec_bundle",
      "run",
      buildHash,
      cp,
      mainClass,
      STDIN_PATH,
      BUNDLE_PATH,
      [],
      false
    );
  } catch (err) {
    const job = finishJob();
    self.postMessage({
      type: "execute-result",
      jobId,
      success: false,
      exitCode: -1,
      runnerStatus: "JVM_ERROR",
      stdout: job.stdout,
      stderr: job.stderr,
      exceptionSummary: err?.message || String(err),
      exceptionStack: err?.stack || "",
      rawConsole: [...job.rawLogs, ...job.rawErrors].join("\n"),
      durationMs: Math.round(performance.now() - startedAt),
    });
    return;
  }

  const job = finishJob();
  const runnerStatus = job.runnerStatus || (jvmExitCode === 0 ? "OK" : "RUNTIME_ERROR");
  const success = runnerStatus === "OK" && jvmExitCode === 0;
  if (success && buildHash && runnerLib) {
    workerKnownHashes.add(buildHash);
  }

  self.postMessage({
    type: "execute-result",
    jobId,
    success,
    exitCode: jvmExitCode,
    runnerStatus,
    stdout: job.stdout,
    stderr: job.stderr,
    exceptionSummary: job.exceptionSummary,
    exceptionStack: job.exceptionStack,
    rawConsole: [...job.rawLogs, ...job.rawErrors].join("\n"),
    durationMs: Math.round(performance.now() - startedAt),
  });
}

async function handleCompileAndExecute(msg) {
  const {
    jobId,
    files,
    buildHash = "",
    useDsaHelpers = true,
    mainClass = "Main",
    stdin = "",
  } = msg;
  await ensureInitialized();

  const startedAt = performance.now();
  const cached = buildHash ? workerBundleCache.get(buildHash) : null;
  const knownInJavaHeap = Boolean(buildHash && runnerLib && workerKnownHashes.has(buildHash));

  if (knownInJavaHeap || (cached && cached.useDsaHelpers === Boolean(useDsaHelpers) && cached.bundle)) {
    // 0ms compile path -> execute directly from warm Java heap or cached bundle
    self.cheerpOSAddStringFile(STDIN_PATH, stdin ?? "");
    if (!knownInJavaHeap && cached?.bundle) {
      self.cheerpOSAddStringFile(BUNDLE_PATH, cached.bundle);
    }
    const cp = getEffectiveClasspath(Boolean(useDsaHelpers));

    beginJob(jobId);
    let jvmExitCode = 0;
    try {
      jvmExitCode = await invokeRunnerPacked(
        "exec_bundle",
        "run",
        buildHash,
        cp,
        mainClass,
        STDIN_PATH,
        BUNDLE_PATH,
        [],
        false
      );
    } catch (err) {
      const job = finishJob();
      self.postMessage({
        type: "compile-execute-result",
        jobId,
        compileSuccess: true,
        cachedCompile: true,
        bundle: cached?.bundle || "",
        useDsaHelpers: Boolean(useDsaHelpers),
        compileTimeMs: 0,
        rawOutput: "",
        success: false,
        exitCode: -1,
        runnerStatus: "JVM_ERROR",
        stdout: job.stdout,
        stderr: job.stderr,
        exceptionSummary: err?.message || String(err),
        exceptionStack: err?.stack || "",
        durationMs: Math.round(performance.now() - startedAt),
      });
      return;
    }

    const job = finishJob();
    const runnerStatus = job.runnerStatus || (jvmExitCode === 0 ? "OK" : "RUNTIME_ERROR");
    const execSuccess = runnerStatus === "OK" && jvmExitCode === 0;
    self.postMessage({
      type: "compile-execute-result",
      jobId,
      compileSuccess: true,
      cachedCompile: true,
      bundle: cached?.bundle || "",
      useDsaHelpers: Boolean(useDsaHelpers),
      compileTimeMs: 0,
      rawOutput: "",
      success: execSuccess,
      exitCode: jvmExitCode,
      runnerStatus,
      stdout: job.stdout,
      stderr: job.stderr,
      exceptionSummary: job.exceptionSummary,
      exceptionStack: job.exceptionStack,
      durationMs: Math.round(performance.now() - startedAt),
    });
    return;
  }

  const sourcePaths = writeSourceFilesToStr(files);
  self.cheerpOSAddStringFile(STDIN_PATH, stdin ?? "");
  const cp = getEffectiveClasspath(Boolean(useDsaHelpers));

  beginJob(jobId);
  let jvmExitCode = 0;
  try {
    // In Library Mode, keep compiled bytecode inside Java heap (no giant Base64 bundle over stdout).
    jvmExitCode = await invokeRunnerPacked(
      "compile_exec",
      "run",
      buildHash,
      cp,
      mainClass,
      STDIN_PATH,
      BUNDLE_PATH,
      sourcePaths,
      !runnerLib
    );
  } catch (err) {
    const job = finishJob();
    self.postMessage({
      type: "compile-execute-result",
      jobId,
      compileSuccess: false,
      cachedCompile: false,
      bundle: "",
      useDsaHelpers: Boolean(useDsaHelpers),
      compileTimeMs: Math.round(performance.now() - startedAt),
      rawOutput: err?.message || String(err),
      success: false,
      exitCode: -1,
      runnerStatus: "JVM_ERROR",
      stdout: job.stdout,
      stderr: job.stderr,
      exceptionSummary: err?.message || String(err),
      exceptionStack: err?.stack || "",
      durationMs: Math.round(performance.now() - startedAt),
    });
    return;
  }

  const job = finishJob();
  const totalMs = Math.round(performance.now() - startedAt);

  if (job.runnerStatus === "NO_SYSTEM_COMPILER") {
    const compRes = await runDiskFallbackCompile(jobId, sourcePaths, Boolean(useDsaHelpers));
    if (!compRes.success) {
      self.postMessage({
        type: "compile-execute-result",
        jobId,
        compileSuccess: false,
        cachedCompile: false,
        bundle: "",
        useDsaHelpers: Boolean(useDsaHelpers),
        compileTimeMs: Math.round(performance.now() - startedAt),
        rawOutput: compRes.rawOutput,
        success: false,
        exitCode: compRes.exitCode,
        runnerStatus: "COMPILE_ERROR",
        stdout: "",
        stderr: "",
        exceptionSummary: "",
        exceptionStack: "",
        durationMs: Math.round(performance.now() - startedAt),
      });
      return;
    }
    const execMsg = await runDiskExecuteInternal(jobId, mainClass, stdin);
    self.postMessage({
      type: "compile-execute-result",
      jobId,
      compileSuccess: true,
      cachedCompile: false,
      bundle: "",
      useDsaHelpers: Boolean(useDsaHelpers),
      compileTimeMs: totalMs,
      rawOutput: "",
      ...execMsg,
      durationMs: Math.round(performance.now() - startedAt),
    });
    return;
  }

  if (job.runnerStatus === "COMPILE_ERROR") {
    const rawOutput =
      job.compileErrors || [...job.rawLogs, ...job.rawErrors].filter(Boolean).join("\n");
    self.postMessage({
      type: "compile-execute-result",
      jobId,
      compileSuccess: false,
      cachedCompile: false,
      bundle: "",
      useDsaHelpers: Boolean(useDsaHelpers),
      compileTimeMs: totalMs,
      rawOutput,
      success: false,
      exitCode: 1,
      runnerStatus: "COMPILE_ERROR",
      stdout: "",
      stderr: "",
      exceptionSummary: "",
      exceptionStack: "",
      durationMs: totalMs,
    });
    return;
  }

  if (buildHash) {
    workerKnownHashes.add(buildHash);
    if (job.bundle) {
      rememberWorkerBuild(buildHash, { bundle: job.bundle, useDsaHelpers: Boolean(useDsaHelpers) });
    }
  }
  const runnerStatus = job.runnerStatus || (jvmExitCode === 0 ? "OK" : "RUNTIME_ERROR");
  const execSuccess = runnerStatus === "OK" && jvmExitCode === 0;

  self.postMessage({
    type: "compile-execute-result",
    jobId,
    compileSuccess: true,
    cachedCompile: false,
    bundle: job.bundle || "",
    useDsaHelpers: Boolean(useDsaHelpers),
    compileTimeMs: totalMs,
    rawOutput: "",
    success: execSuccess,
    exitCode: jvmExitCode,
    runnerStatus,
    stdout: job.stdout,
    stderr: job.stderr,
    exceptionSummary: job.exceptionSummary,
    exceptionStack: job.exceptionStack,
    durationMs: totalMs,
  });
}

async function runDiskExecuteInternal(jobId, mainClass = "Main", stdin = "") {
  self.cheerpOSAddStringFile(STDIN_PATH, stdin ?? "");
  const cp = getEffectiveClasspath(currentUseDsaHelpers);
  beginJob(jobId);
  let jvmExitCode = 0;
  try {
    jvmExitCode = await self.cheerpjRunMain(
      "__SummaRunner",
      runnerDir,
      currentClassesDir,
      mainClass,
      STDIN_PATH,
      cp
    );
  } catch (err) {
    const job = finishJob();
    return {
      success: false,
      exitCode: -1,
      runnerStatus: "JVM_ERROR",
      stdout: job.stdout,
      stderr: job.stderr,
      exceptionSummary: err?.message || String(err),
      exceptionStack: err?.stack || "",
      rawConsole: [...job.rawLogs, ...job.rawErrors].join("\n"),
    };
  }
  const job = finishJob();
  const runnerStatus = job.runnerStatus || (jvmExitCode === 0 ? "OK" : "RUNTIME_ERROR");
  return {
    success: runnerStatus === "OK" && jvmExitCode === 0,
    exitCode: jvmExitCode,
    runnerStatus,
    stdout: job.stdout,
    stderr: job.stderr,
    exceptionSummary: job.exceptionSummary,
    exceptionStack: job.exceptionStack,
    rawConsole: [...job.rawLogs, ...job.rawErrors].join("\n"),
  };
}

async function handleExecute(msg) {
  const { jobId, bundle = "", useDsaHelpers = true, mainClass = "Main", stdin = "" } = msg;
  if (bundle) {
    return handleExecuteBundle({ jobId, bundle, useDsaHelpers, mainClass, stdin });
  }
  await ensureInitialized();
  const startedAt = performance.now();
  const res = await runDiskExecuteInternal(jobId, mainClass, stdin);
  self.postMessage({
    type: "execute-result",
    jobId,
    ...res,
    durationMs: Math.round(performance.now() - startedAt),
  });
}

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg || !msg.type) return;

  try {
    if (msg.type === "init") {
      await ensureInitialized();
      self.postMessage({ type: "init-success", jobId: msg.jobId });
    } else if (msg.type === "warm-compiler") {
      await handleWarmCompiler(msg);
    } else if (msg.type === "compile") {
      await handleCompile(msg);
    } else if (msg.type === "execute") {
      await handleExecute(msg);
    } else if (msg.type === "execute-bundle") {
      await handleExecuteBundle(msg);
    } else if (msg.type === "compile-and-execute") {
      await handleCompileAndExecute(msg);
    }
  } catch (err) {
    if (msg.type === "init") {
      self.postMessage({
        type: "init-error",
        jobId: msg.jobId,
        error: err?.message || String(err),
      });
    } else {
      self.postMessage({
        type: "worker-error",
        jobId: msg.jobId,
        error: err?.message || String(err),
      });
    }
  }
};
