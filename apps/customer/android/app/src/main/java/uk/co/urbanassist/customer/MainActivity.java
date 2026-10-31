package uk.co.urbanassist.customer;

import android.os.Bundle;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

/**
 * Urban Assist (customer) native entry activity.
 *
 * The shell loads the hosted Next.js origin, so the Supabase session lives in
 * WebView cookies. Android keeps new cookies in RAM and only persists them
 * periodically; flushing on every lifecycle exit stops a killed app from
 * losing a fresh login.
 */
public class MainActivity extends BridgeActivity {

    private static final String TAG = "MainActivity";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            WebView webView = this.bridge != null ? this.bridge.getWebView() : null;
            if (webView != null) {
                CookieManager cookieManager = CookieManager.getInstance();
                cookieManager.setAcceptCookie(true);
                // Stripe 3DS frames and Supabase auth redirects need third-party cookies.
                cookieManager.setAcceptThirdPartyCookies(webView, true);

                WebSettings settings = webView.getSettings();
                if (settings != null) {
                    settings.setDomStorageEnabled(true);
                    settings.setDatabaseEnabled(true);
                    settings.setAllowFileAccess(false);
                    settings.setAllowContentAccess(true);
                }
            }
        } catch (Throwable t) {
            Log.w(TAG, "WebView cookie initialisation failed", t);
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        flushCookies();
    }

    @Override
    public void onStop() {
        super.onStop();
        flushCookies();
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        flushCookies();
    }

    /** Commits in-memory WebView cookies to disk. Never throws from a lifecycle callback. */
    private void flushCookies() {
        try {
            CookieManager.getInstance().flush();
        } catch (Throwable t) {
            Log.w(TAG, "CookieManager.flush() failed", t);
        }
    }
}
