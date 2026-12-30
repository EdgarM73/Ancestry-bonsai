package de.mw29.bonsai;

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import java.util.List;
import java.util.Map;

/**
 * Eine Anfrage an den Server des Abgleichs. Sie läuft über Android, weil der WebView fremde Adressen nur mit einer
 * Erlaubnis des Servers liest. Anders als die HTTP-Funktion von Capacitor liefert sie den Inhalt immer unverändert.
 */
final class WebRequest {

    private final HttpURLConnection connection;
    private final byte[] body;
    private final int limit;
    private volatile boolean cancelled;

    WebRequest(PluginCall call) throws IOException {
        limit = call.getInt("limit", 0);
        String data = call.getString("data");
        body = data == null ? null : Base64.decode(data, Base64.NO_WRAP);
        connection = (HttpURLConnection) new URL(call.getString("url", "")).openConnection();
        int timeout = call.getInt("timeout", 20_000);
        connection.setConnectTimeout(timeout);
        connection.setReadTimeout(timeout);
        // Der Zugang des Geräts darf nicht an eine andere Adresse gelangen.
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setRequestMethod(call.getString("method", "GET"));
        JSObject headers = call.getObject("headers", new JSObject());
        for (Iterator<String> names = headers.keys(); names.hasNext(); ) {
            String name = names.next();
            connection.setRequestProperty(name, headers.getString(name));
        }
        // Sonst entpackt Android die Antwort selbst, und ihre Größe wäre vorher nicht bekannt.
        connection.setRequestProperty("Accept-Encoding", "identity");
    }

    JSObject run() throws IOException {
        try {
            if (body != null) {
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/octet-stream");
                connection.setFixedLengthStreamingMode(body.length);
                try (OutputStream output = connection.getOutputStream()) {
                    if (cancelled) throw new IOException("Abgebrochen");
                    output.write(body);
                }
            }
            int status = connection.getResponseCode();
            JSObject headers = new JSObject();
            for (Map.Entry<String, List<String>> header : connection.getHeaderFields().entrySet()) {
                // Unter „null“ steht die Statuszeile.
                if (header.getKey() != null) headers.put(header.getKey(), String.join(", ", header.getValue()));
            }
            JSObject result = new JSObject().put("status", status).put("headers", headers);
            byte[] content = read(status < 400 ? connection.getInputStream() : connection.getErrorStream());
            if (cancelled) throw new IOException("Abgebrochen");
            if (content == null) return result.put("tooLarge", true);
            return result.put("data", Base64.encodeToString(content, Base64.NO_WRAP));
        } finally {
            connection.disconnect();
        }
    }

    void cancel() {
        cancelled = true;
        connection.disconnect();
    }

    /** Liefert null, wenn der Inhalt größer als erlaubt ist. */
    private byte[] read(InputStream stream) throws IOException {
        if (stream == null) return new byte[0];
        long announced = connection.getContentLengthLong();
        if (announced > limit) return null;
        try (InputStream input = stream) {
            ByteArrayOutputStream content = new ByteArrayOutputStream(Math.max(1024, (int) announced));
            byte[] part = new byte[64 * 1024];
            for (int count; (count = input.read(part)) != -1; ) {
                if (content.size() + count > limit) return null;
                content.write(part, 0, count);
            }
            return content.toByteArray();
        }
    }
}
