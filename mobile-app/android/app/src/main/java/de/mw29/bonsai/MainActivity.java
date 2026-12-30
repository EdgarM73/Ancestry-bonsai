package de.mw29.bonsai;

import android.app.AlertDialog;
import android.os.Bundle;
import android.webkit.JsResult;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(BonsaiPlugin.class);
        super.onCreate(savedInstanceState);
        if (bridge != null) bridge.getWebView().setWebChromeClient(new GermanDialogs(bridge));
    }

    /** Capacitor beschriftet Rückfragen immer mit „OK“ und „Cancel“. */
    private static class GermanDialogs extends BridgeWebChromeClient {

        GermanDialogs(Bridge bridge) {
            super(bridge);
        }

        @Override
        public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
            new AlertDialog.Builder(view.getContext())
                .setMessage(message)
                .setPositiveButton("OK", (dialog, button) -> result.confirm())
                .setNegativeButton("Abbrechen", (dialog, button) -> result.cancel())
                .setOnCancelListener((dialog) -> result.cancel())
                .show();
            return true;
        }
    }
}
