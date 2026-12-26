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
        String[] parts = line == null ? new String[0] : line.trim().split("\\s+");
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
        String[] parts = line == null ? new String[0] : line.trim().split("\\s+");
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
        String[] parts = line == null ? new String[0] : line.trim().split("\\s+");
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
        if (val == null) return '\0';
        if (val instanceof Character) return (Character) val;
        if (val instanceof Number) return (char) ((Number) val).intValue();
        String s = String.valueOf(val);
        return s.isEmpty() ? '\0' : s.charAt(0);
    }

    public static String toJsonString(String s) {
        if (s == null) return "null";
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '\\': sb.append("\\\\"); break;
                case '"': sb.append("\\\""); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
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
                if (c == '\\' && pos < s.length()) {
                    char esc = s.charAt(pos++);
                    switch (esc) {
                        case '"': sb.append('"'); break;
                        case '\\': sb.append('\\'); break;
                        case '/': sb.append('/'); break;
                        case 'b': sb.append('\b'); break;
                        case 'f': sb.append('\f'); break;
                        case 'n': sb.append('\n'); break;
                        case 'r': sb.append('\r'); break;
                        case 't': sb.append('\t'); break;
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
