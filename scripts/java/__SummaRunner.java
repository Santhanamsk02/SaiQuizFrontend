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

/**
 * High-speed persistent Java 17 compilation & execution engine for CheerpJ 5.0.
 *
 * Key optimizations:
 * - Static warm JavaCompiler + reusable StandardJavaFileManager (avoids re-scanning JDK 17 jrt:/ on every run).
 * - In-heap bytecode LRU cache (zero redundant Base64 round-trips or VFS writes on repeated/custom/sharded runs).
 * - Cached URLClassLoader parent keyed by classpath.
 * - Supports both persistent Library Mode (runPacked / warmCompiler) and CLI fallback (main).
 */
public class __SummaRunner {
    private static final String EVT_PREFIX = "__SUMMA_EVT__:";
    private static final int MAX_CACHE_ENTRIES = 16;

    private static volatile JavaCompiler systemCompiler;
    private static StandardJavaFileManager sharedStdFileManager;
    private static final StringBuilder ACTIVE_DIAGS = new StringBuilder();
    private static final DiagnosticListener<JavaFileObject> SHARED_DIAG_LISTENER = diagnostic -> {
        String file = diagnostic.getSource() != null ? diagnostic.getSource().getName() : "Solution.java";
        file = file.replaceFirst("^mem:///+", "").replaceFirst("^/+", "");
        long line = diagnostic.getLineNumber();
        String kind = diagnostic.getKind().name().toLowerCase(Locale.ROOT);
        if ("other".equals(kind) || "note".equals(kind)) kind = "note";
        else if ("mandatory_warning".equals(kind)) kind = "warning";
        String msg = diagnostic.getMessage(Locale.ROOT);
        synchronized (ACTIVE_DIAGS) {
            if (line > 0) {
                ACTIVE_DIAGS.append(file).append(":").append(line).append(": ").append(kind).append(": ").append(msg).append("\n");
            } else {
                ACTIVE_DIAGS.append(kind).append(": ").append(msg).append("\n");
            }
        }
    };

    private static final Map<String, Map<String, byte[]>> BUNDLE_CACHE = Collections.synchronizedMap(
        new LinkedHashMap<String, Map<String, byte[]>>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, Map<String, byte[]>> eldest) {
                return size() > MAX_CACHE_ENTRIES;
            }
        }
    );
    private static final Map<String, URLClassLoader> PARENT_LOADER_CACHE = new ConcurrentHashMap<>();
    private static final List<String> BASE_COMPILE_OPTS = Arrays.asList(
        "-proc:none",
        "-implicit:none",
        "-nowarn",
        "-g:none",
        "-Xlint:none",
        "-encoding",
        "UTF-8"
    );

    private static synchronized JavaCompiler getCompiler() {
        if (systemCompiler == null) {
            systemCompiler = ToolProvider.getSystemJavaCompiler();
        }
        return systemCompiler;
    }

    private static synchronized StandardJavaFileManager getSharedFileManager(JavaCompiler compiler) {
        if (sharedStdFileManager == null) {
            sharedStdFileManager = compiler.getStandardFileManager(
                SHARED_DIAG_LISTENER,
                Locale.ROOT,
                StandardCharsets.UTF_8
            );
        }
        return sharedStdFileManager;
    }

    private static void emit(PrintStream rawOut, String tag, byte[] bytes, int off, int len) {
        if (len <= 0) return;
        byte[] slice = new byte[len];
        System.arraycopy(bytes, off, slice, 0, len);
        String b64 = Base64.getEncoder().encodeToString(slice);
        synchronized (rawOut) {
            rawOut.print(EVT_PREFIX + tag + ":" + b64 + "\n");
            rawOut.flush();
        }
    }

    private static void emitString(PrintStream rawOut, String tag, String text) {
        if (text == null) text = "";
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        String b64 = Base64.getEncoder().encodeToString(bytes);
        synchronized (rawOut) {
            rawOut.print(EVT_PREFIX + tag + ":" + b64 + "\n");
            rawOut.flush();
        }
    }

    private static class TaggedOutputStream extends OutputStream {
        private final PrintStream rawOut;
        private final String tag;
        private final ByteArrayOutputStream buf = new ByteArrayOutputStream(1024);

        TaggedOutputStream(PrintStream rawOut, String tag) {
            this.rawOut = rawOut;
            this.tag = tag;
        }

        @Override
        public synchronized void write(int b) {
            buf.write(b);
            if (b == '\n' || buf.size() >= 1024) {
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
                if (b[i] == '\n') {
                    hasNewline = true;
                    break;
                }
            }
            if (hasNewline || buf.size() >= 1024) {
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
        @Override
        public void close() {
            // Keep underlying StandardJavaFileManager alive and warm across compiles.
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

    private static ClassLoader getCachedParentLoader(String cp) throws Exception {
        String key = (cp == null || cp.trim().isEmpty() || "-".equals(cp.trim())) ? "__DEFAULT__" : cp.trim();
        URLClassLoader existing = PARENT_LOADER_CACHE.get(key);
        if (existing != null) return existing;

        if ("__DEFAULT__".equals(key)) {
            return __SummaRunner.class.getClassLoader();
        }
        String[] parts = key.split(File.pathSeparator);
        List<URL> urls = new ArrayList<>();
        for (String p : parts) {
            String trimmed = p.trim();
            if (!trimmed.isEmpty()) {
                urls.add(new File(trimmed).toURI().toURL());
            }
        }
        URLClassLoader created = new URLClassLoader(urls.toArray(new URL[0]), __SummaRunner.class.getClassLoader());
        PARENT_LOADER_CACHE.put(key, created);
        return created;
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
            if (stdinFile != null && !stdinFile.isEmpty()) {
                File fIn = new File(stdinFile);
                if (fIn.exists()) {
                    fileIn = new FileInputStream(fIn);
                    System.setIn(fileIn);
                } else {
                    System.setIn(new ByteArrayInputStream(new byte[0]));
                }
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

    private static synchronized Map<String, byte[]> compileUnitsInMemory(
        PrintStream rawOut,
        String classpath,
        List<JavaFileObject> compilationUnits
    ) throws Exception {
        JavaCompiler compiler = getCompiler();
        if (compiler == null) {
            return null;
        }
        StandardJavaFileManager stdFm = getSharedFileManager(compiler);
        Map<String, byte[]> memStore = new ConcurrentHashMap<>();
        synchronized (ACTIVE_DIAGS) {
            ACTIVE_DIAGS.setLength(0);
        }

        List<String> options = new ArrayList<>(BASE_COMPILE_OPTS.size() + 2);
        options.addAll(BASE_COMPILE_OPTS);
        if (classpath != null && !classpath.trim().isEmpty() && !"-".equals(classpath.trim())) {
            options.add("-cp");
            options.add(classpath);
        }

        MemFileManager memFm = new MemFileManager(stdFm, memStore);
        JavaCompiler.CompilationTask task = compiler.getTask(
            null,
            memFm,
            SHARED_DIAG_LISTENER,
            options,
            null,
            compilationUnits
        );
        boolean ok = Boolean.TRUE.equals(task.call());
        if (!ok) {
            String diags;
            synchronized (ACTIVE_DIAGS) {
                diags = ACTIVE_DIAGS.toString();
            }
            emitString(rawOut, "STATUS", "COMPILE_ERROR");
            emitString(rawOut, "COMPILEERR", diags);
            return Collections.emptyMap();
        }
        return memStore;
    }

    private static Map<String, byte[]> compileInMemory(
        PrintStream rawOut,
        String classpath,
        List<String> sourcePaths
    ) throws Exception {
        List<JavaFileObject> compilationUnits = new ArrayList<>(sourcePaths.size());
        for (String path : sourcePaths) {
            if (path == null || path.trim().isEmpty()) continue;
            byte[] bytes = Files.readAllBytes(Paths.get(path.trim()));
            String src = new String(bytes, StandardCharsets.UTF_8);
            String shortName = path.startsWith("/str/") ? path.substring(5) : path;
            compilationUnits.add(new MemSource(shortName, src));
        }
        return compileUnitsInMemory(rawOut, classpath, compilationUnits);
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

    private static Map<String, byte[]> decodeBundleFile(String bundleFile) throws IOException {
        byte[] raw = Files.readAllBytes(Paths.get(bundleFile));
        String packed = new String(raw, StandardCharsets.UTF_8).trim();
        Map<String, byte[]> store = new HashMap<>();
        if (!packed.isEmpty()) {
            for (String item : packed.split("\\|")) {
                int idx = item.indexOf(':');
                if (idx > 0) {
                    String clsName = item.substring(0, idx);
                    byte[] clsBytes = Base64.getDecoder().decode(item.substring(idx + 1));
                    store.put(clsName, clsBytes);
                }
            }
        }
        return store;
    }

    /**
     * Silently warms javac + StandardJavaFileManager + class tables in the background.
     * Returns "OK" or "NO_COMPILER".
     */
    public static String warmCompiler(String classpath) {
        try {
            JavaCompiler compiler = getCompiler();
            if (compiler == null) return "NO_COMPILER";
            List<JavaFileObject> dummy = Collections.singletonList(
                new MemSource("__Warmup.java", "class __Warmup { static int ok(int x){ return x; } }")
            );
            Map<String, byte[]> store = compileUnitsInMemory(System.out, classpath, dummy);
            return (store != null && !store.isEmpty()) ? "OK" : "ERR";
        } catch (Throwable t) {
            return "ERR:" + t.getMessage();
        }
    }

    /**
     * Persistent Library Mode entry point called directly from CheerpJ Web Worker.
     * Reuses warm javac, StandardJavaFileManager, URLClassLoader, and in-heap bytecode cache.
     */
    public static String runPacked(
        String action,
        String mode,
        String buildHash,
        String classpath,
        String mainClassName,
        String stdinFile,
        String bundleFile,
        String srcPathsNewline,
        String emitBundleFlag
    ) {
        PrintStream rawOut = System.out;
        PrintStream rawErr = System.err;
        InputStream rawIn = System.in;
        boolean shouldEmitBundle = "1".equals(emitBundleFlag);

        try {
            if ("compile_exec".equals(action)) {
                Map<String, byte[]> compiled = (buildHash != null && !buildHash.isEmpty())
                    ? BUNDLE_CACHE.get(buildHash)
                    : null;
                if (compiled == null) {
                    List<String> srcPaths = new ArrayList<>();
                    if (srcPathsNewline != null && !srcPathsNewline.isEmpty()) {
                        for (String p : srcPathsNewline.split("\n")) {
                            if (!p.trim().isEmpty()) srcPaths.add(p.trim());
                        }
                    }
                    compiled = compileInMemory(rawOut, classpath, srcPaths);
                    if (compiled == null) {
                        emitString(rawOut, "STATUS", "NO_SYSTEM_COMPILER");
                        return "NO_SYSTEM_COMPILER";
                    }
                    if (compiled.isEmpty()) {
                        return "COMPILE_ERROR";
                    }
                    if (buildHash != null && !buildHash.isEmpty()) {
                        BUNDLE_CACHE.put(buildHash, compiled);
                    }
                    if (shouldEmitBundle) {
                        emitBundle(rawOut, compiled);
                    }
                }

                if ("compile_only".equals(mode)) {
                    if (shouldEmitBundle) {
                        emitBundle(rawOut, compiled);
                    }
                    emitString(rawOut, "STATUS", "OK");
                    return "OK";
                }

                ClassLoader parent = getCachedParentLoader(classpath);
                MemClassLoader memLoader = new MemClassLoader(compiled, parent);
                invokeMainFromClassLoader(rawOut, rawErr, rawIn, memLoader, mainClassName, stdinFile);
                return "DONE";
            }

            if ("exec_bundle".equals(action)) {
                Map<String, byte[]> store = (buildHash != null && !buildHash.isEmpty())
                    ? BUNDLE_CACHE.get(buildHash)
                    : null;
                if (store == null) {
                    store = decodeBundleFile(bundleFile);
                    if (buildHash != null && !buildHash.isEmpty() && !store.isEmpty()) {
                        BUNDLE_CACHE.put(buildHash, store);
                    }
                }
                ClassLoader parent = getCachedParentLoader(classpath);
                MemClassLoader memLoader = new MemClassLoader(store, parent);
                invokeMainFromClassLoader(rawOut, rawErr, rawIn, memLoader, mainClassName, stdinFile);
                return "DONE";
            }

            emitString(rawOut, "STATUS", "RUNNER_INVALID_ARGS");
            return "RUNNER_INVALID_ARGS";
        } catch (Throwable t) {
            emitString(rawOut, "STATUS", "RUNTIME_ERROR");
            emitString(rawOut, "EXCTYPE", t.getClass().getName() + (t.getMessage() != null ? ": " + t.getMessage() : ""));
            StringWriter sw = new StringWriter();
            t.printStackTrace(new PrintWriter(sw));
            emitString(rawOut, "EXC", sw.toString());
            return "ERROR";
        }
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
            String mode = args[1];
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
                return;
            }

            emitBundle(rawOut, compiled);
            if ("compile_only".equals(mode)) {
                emitString(rawOut, "STATUS", "OK");
                return;
            }

            ClassLoader parent = getCachedParentLoader(classpath);
            MemClassLoader memLoader = new MemClassLoader(compiled, parent);
            invokeMainFromClassLoader(rawOut, rawErr, rawIn, memLoader, mainClassName, stdinFile);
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

            Map<String, byte[]> store = decodeBundleFile(bundleFile);
            ClassLoader parent = getCachedParentLoader(classpath);
            MemClassLoader memLoader = new MemClassLoader(store, parent);
            invokeMainFromClassLoader(rawOut, rawErr, rawIn, memLoader, mainClassName, stdinFile);
            return;
        }

        if (args.length < 3) {
            emitString(rawOut, "STATUS", "RUNNER_INVALID_ARGS");
            return;
        }
        String classesDir = args[0];
        String mainClassName = args[1];
        String stdinFile = args[2];
        String extraCp = args.length >= 4 ? args[3] : "";
        String combinedCp = (extraCp != null && !extraCp.isEmpty()) ? (classesDir + File.pathSeparator + extraCp) : classesDir;
        ClassLoader loader = getCachedParentLoader(combinedCp);
        invokeMainFromClassLoader(rawOut, rawErr, rawIn, loader, mainClassName, stdinFile);
    }
}
