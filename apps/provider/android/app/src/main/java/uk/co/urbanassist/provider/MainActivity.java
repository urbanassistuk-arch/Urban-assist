package uk.co.urbanassist.provider;

import android.os.Bundle;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

/**
 * Urban Assist Pro — Native Android Entrypoint Activity.
 *
 * Enforces synchronous HTTP cookie persistence and third-party cookie acceptance
 * across activity lifecycle transitions to guarantee Supabase session integrity.
 */
public class MainActivity extends BridgeActivity {

    private static final String TAG = "MainActivity";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            WebView webView = this.bridge != null ? this.bridge.getWebView() : null;
            if (webView != null) {
                // Enable resilient cookie storage and third-party cookies for Supabase
                CookieManager cookieManager = CookieManager.getInstance();
                cookieManager.setAcceptCookie(true);
                cookieManager.setAcceptThirdPartyCookies(webView, true);

                // Configure modern DOM storage and caching
                WebSettings settings = webView.getSettings();
                if (settings != null) {
                    settings.setDomStorageEnabled(true);
                    settings.setDatabaseEnabled(true);
                    settings.setAllowFileAccess(false);
                    settings.setAllowContentAccess(true);
                }
                Log.d(TAG, "WebView cookie resilience and DOM storage successfully configured");
            }
        } catch (Throwable t) {
            Log.w(TAG, "Defensive warning: WebView cookie initialization encountered an exception", t);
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

    /**
     * Synchronously commits WebView RAM cookies to SQLite flash storage.
     * Wrapped in defensive try-catch to guarantee lifecycle callbacks never crash.
     */
    private void flushCookies() {
        try {
            CookieManager.getInstance().flush();
            Log.d(TAG, "Synchronous CookieManager.flush() completed");
        } catch (Throwable t) {
            Log.w(TAG, "Defensive warning: CookieManager.flush() failed", t);
        }
    }
}
