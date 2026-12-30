package de.mw29.bonsai;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.util.Base64;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PermissionState;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.GeneralSecurityException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Was die Oberfläche von Android braucht: Dateien weitergeben, eigene Sicherungen ablegen, Zurück-Taste und für den
 * Geräteabgleich Schlüsselspeicher und Netz.
 */
@CapacitorPlugin(
    name = "Bonsai",
    permissions = @Permission(alias = BonsaiPlugin.HOME_NETWORK, strings = { "android.permission.ACCESS_LOCAL_NETWORK" })
)
public class BonsaiPlugin extends Plugin {

    static final String HOME_NETWORK = "heimnetz";
    private static final String FILE_TYPE = "application/octet-stream";

    /** Eigene Threads: Capacitor führt alle Aufrufe auf einem aus, und ein stiller Server hielte dort auch das Speichern auf. */
    private final ExecutorService network = Executors.newCachedThreadPool();
    private final Map<String, WebRequest> requests = new ConcurrentHashMap<>();

    /** Eine Arbeit an Dateien; ihr Fehler geht an die Oberfläche. */
    private interface FileWork {
        void run() throws IOException;
    }

    private void attempt(PluginCall call, FileWork work) {
        try {
            work.run();
        } catch (IOException | RuntimeException error) {
            call.reject("Die Datei lässt sich nicht lesen oder schreiben. Ist auf dem Handy noch genug Platz frei?", error);
        }
    }

    @Override
    public void load() {
        getActivity()
            .getOnBackPressedDispatcher()
            .addCallback(
                getActivity(),
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        // Vor dem Laden der Oberfläche hört noch niemand zu.
                        if (hasListeners("back")) notifyListeners("back", new JSObject());
                        else getActivity().moveTaskToBack(true);
                    }
                }
            );
    }

    @PluginMethod
    public void leave(PluginCall call) {
        getActivity().runOnUiThread(() -> getActivity().moveTaskToBack(true));
        call.resolve();
    }

    /** Fragt nach dem Speicherort; „saved“ ist falsch, wenn die Auswahl abgebrochen wurde. */
    @PluginMethod
    public void saveFile(PluginCall call) {
        attempt(call, () -> {
            File file = writeOutput(call);
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(FILE_TYPE)
                .putExtra(Intent.EXTRA_TITLE, file.getName());
            startActivityForResult(call, intent, "locationChosen");
        });
    }

    @ActivityCallback
    private void locationChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri target = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        execute(() -> attempt(call, () -> {
            try (OutputStream output = getContext().getContentResolver().openOutputStream(target, "wt")) {
                if (output == null) throw new IOException("Der Speicherort nimmt keine Datei an.");
                Files.copy(outputFile(call).toPath(), output);
            } catch (IOException | RuntimeException error) {
                deleteIncomplete(target);
                throw error;
            }
            call.resolve(new JSObject().put("saved", true));
        }));
    }

    private void deleteIncomplete(Uri target) {
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), target);
        } catch (Exception ignored) {
            // Nicht jeder Speicherort erlaubt das Löschen; gemeldet wird der Fehler beim Schreiben.
        }
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        attempt(call, () -> {
            File file = writeOutput(call);
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent intent = new Intent(Intent.ACTION_SEND)
                .setType(FILE_TYPE)
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.setClipData(ClipData.newRawUri(file.getName(), uri));
            getActivity().startActivity(Intent.createChooser(intent, null));
            call.resolve();
        });
    }

    @PluginMethod
    public void listBackups(PluginCall call) {
        JSArray backups = new JSArray();
        File[] files = backupFolder().listFiles((folder, name) -> name.endsWith(".abk"));
        if (files != null) {
            for (File file : files) {
                backups.put(new JSObject().put("name", file.getName()).put("size", file.length()).put("savedAt", file.lastModified()));
            }
        }
        call.resolve(new JSObject().put("backups", backups));
    }

    @PluginMethod
    public void readBackup(PluginCall call) {
        attempt(call, () -> {
            byte[] content = Files.readAllBytes(backupFile(call).toPath());
            call.resolve(new JSObject().put("data", Base64.encodeToString(content, Base64.NO_WRAP)));
        });
    }

    /** Eine vorhandene Sicherung wird erst ersetzt, wenn die neue vollständig auf dem Gerät liegt. */
    @PluginMethod
    public void writeBackup(PluginCall call) {
        attempt(call, () -> {
            File target = backupFile(call);
            Files.createDirectories(backupFolder().toPath());
            File partial = new File(backupFolder(), "unfertig.tmp");
            try (FileOutputStream output = new FileOutputStream(partial)) {
                output.write(content(call));
                output.getFD().sync();
            }
            Files.move(partial.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            call.resolve();
        });
    }

    @PluginMethod
    public void deleteBackup(PluginCall call) {
        attempt(call, () -> {
            Files.deleteIfExists(backupFile(call).toPath());
            call.resolve();
        });
    }

    /** Capacitor legt aufgenommene Fotos hier ab und lässt sie liegen; sie enthalten noch den Standort. */
    @PluginMethod
    public void clearCaptured(PluginCall call) {
        attempt(call, () -> {
            File folder = getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES);
            File[] files = folder == null ? null : folder.listFiles();
            if (files != null) {
                for (File file : files) Files.deleteIfExists(file.toPath());
            }
            call.resolve();
        });
    }

    /** Der Name, den sein Besitzer dem Handy gegeben hat, sonst das Modell. */
    @PluginMethod
    public void deviceName(PluginCall call) {
        String name = null;
        try {
            name = Settings.Global.getString(getContext().getContentResolver(), Settings.Global.DEVICE_NAME);
        } catch (RuntimeException ignored) {
            // Ein Fehler hier würde die App beenden; das Modell genügt.
        }
        call.resolve(new JSObject().put("name", name == null || name.trim().isEmpty() ? Build.MODEL : name));
    }

    /** Eine Arbeit mit dem Schlüsselspeicher. */
    private interface KeyWork {
        String run(String text) throws GeneralSecurityException, IOException;
    }

    /** Ohne „text“ in der Antwort gibt es keinen brauchbaren Schlüssel; die App fragt dann nach dem Kennwort. */
    private void useKey(PluginCall call, KeyWork work) {
        JSObject result = new JSObject();
        try {
            result.put("text", work.run(call.getString("text", "")));
        } catch (GeneralSecurityException | IOException | RuntimeException error) {
            Logger.error("Der Schlüsselspeicher ist nicht benutzbar.", error);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void protect(PluginCall call) {
        useKey(call, KeyProtection::protect);
    }

    @PluginMethod
    public void reveal(PluginCall call) {
        useKey(call, KeyProtection::reveal);
    }

    /** Erst Android 17 kennt die Erlaubnis; vorher ist das Heimnetz immer erreichbar. */
    private boolean mayUseHomeNetwork() {
        return Build.VERSION.SDK_INT < 37 || getPermissionState(HOME_NETWORK) == PermissionState.GRANTED;
    }

    /** Fragt nach der Erlaubnis. Auch nach einem Nein geht es weiter: Ein Server außerhalb des Heimnetzes braucht sie nicht. */
    @PluginMethod
    public void allowHomeNetwork(PluginCall call) {
        if (mayUseHomeNetwork()) call.resolve();
        else requestPermissionForAlias(HOME_NETWORK, call, "homeNetworkAnswered");
    }

    @PermissionCallback
    private void homeNetworkAnswered(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void request(PluginCall call) {
        String id = call.getString("id", "");
        WebRequest request;
        try {
            request = new WebRequest(call);
        } catch (IOException | RuntimeException error) {
            call.reject("Die Anfrage ist ungültig.");
            return;
        }
        requests.put(id, request);
        network.execute(() -> {
            try {
                call.resolve(request.run());
            } catch (IOException | RuntimeException error) {
                if (mayUseHomeNetwork()) call.reject("Der Server antwortet nicht.");
                else call.resolve(new JSObject().put("blocked", true));
            } finally {
                requests.remove(id);
            }
        });
    }

    @PluginMethod
    public void cancelRequest(PluginCall call) {
        WebRequest request = requests.get(call.getString("id", ""));
        // Auch das Schließen kann auf das Netz warten.
        if (request != null) network.execute(request::cancel);
        // Ohne Erlaubnis lässt Android die Verbindung warten, bis die Zeit um ist.
        if (mayUseHomeNetwork()) call.resolve();
        else call.resolve(new JSObject().put("blocked", true));
    }

    @Override
    protected void handleOnDestroy() {
        network.shutdownNow();
    }

    /** Außerhalb des WebView-Speichers, in dem die Datenbank liegt; gelöscht wird beides erst mit der App. */
    private File backupFolder() {
        return new File(getContext().getFilesDir(), "sicherungen");
    }

    private File backupFile(PluginCall call) throws IOException {
        return new File(backupFolder(), fileName(call));
    }

    private File outputFile(PluginCall call) throws IOException {
        return new File(new File(getContext().getCacheDir(), "ausgabe"), fileName(call));
    }

    private static String fileName(PluginCall call) throws IOException {
        String name = call.getString("name", "");
        if (!name.matches("[A-Za-z0-9-]+\\.(abk|ged)")) throw new IOException("Unerwarteter Dateiname");
        return name;
    }

    private static byte[] content(PluginCall call) {
        return Base64.decode(call.getString("data", ""), Base64.DEFAULT);
    }

    /** Legt den Inhalt zur Weitergabe bereit und räumt den vorherigen weg. */
    private File writeOutput(PluginCall call) throws IOException {
        File file = outputFile(call);
        Files.createDirectories(file.getParentFile().toPath());
        File[] former = file.getParentFile().listFiles();
        if (former != null) for (File old : former) Files.delete(old.toPath());
        Files.write(file.toPath(), content(call));
        // Android merkt sich den Aufruf, solange die Auswahl offen ist; mit dem Inhalt darin stürzte die App ab.
        call.getData().remove("data");
        return file;
    }
}
