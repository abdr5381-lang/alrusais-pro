package com.alrusais.pro;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.core.location.LocationManagerCompat;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;

public class MainActivity extends AppCompatActivity {

    private static final int REQ_PERMS = 100;
    private static final int REQ_CAM = 101;
    private static final int REQ_LOC = 102;
    private boolean pendingNativeLoc = false;
    private Location bestLoc = null;
    private boolean locRunning = false;
    private static final String CHANNEL_ID = "alrusais_alerts";
    private static final String START_URL = "https://appassets.androidplatform.net/assets/www/index.html";

    private WebView webView;
    private PermissionRequest pendingWebPermission;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        createNotificationChannel();

        // يخدم ملفات التطبيق من مصدر آمن (https) حتى تعمل الكاميرا الحية والـ GPS داخل الواجهة
        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView = new WebView(this);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.addJavascriptInterface(new Bridge(), "Android");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("appassets.androidplatform.net".equals(uri.getHost())) return false;
                openExternal(uri);
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (hasPerm(Manifest.permission.CAMERA)) {
                        grantVideo(request);
                    } else {
                        if (pendingWebPermission != null) pendingWebPermission.deny();
                        pendingWebPermission = request;
                        ActivityCompat.requestPermissions(MainActivity.this,
                                new String[]{Manifest.permission.CAMERA}, REQ_CAM);
                    }
                });
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (hasPerm(Manifest.permission.ACCESS_FINE_LOCATION)) {
                    callback.invoke(origin, true, true);
                } else {
                    pendingGeoOrigin = origin;
                    pendingGeoCallback = callback;
                    ActivityCompat.requestPermissions(MainActivity.this,
                            new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                                    Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_PERMS);
                }
            }
        });

        requestAllPermissions();
        webView.loadUrl(START_URL);
    }

    // ===== الصلاحيات: تُطلب كلها عند أول تشغيل =====
    private void requestAllPermissions() {
        List<String> need = new ArrayList<>();
        String[] perms = {
                Manifest.permission.CAMERA,
                Manifest.permission.RECORD_AUDIO,
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
        };
        for (String p : perms) if (!hasPerm(p)) need.add(p);
        if (Build.VERSION.SDK_INT >= 33 && !hasPerm(Manifest.permission.POST_NOTIFICATIONS)) {
            need.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (Build.VERSION.SDK_INT <= 28 && !hasPerm(Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
            need.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
        }
        if (!need.isEmpty()) {
            ActivityCompat.requestPermissions(this, need.toArray(new String[0]), REQ_PERMS);
        }
    }

    // ===== تحديد الموقع من نظام أندرويد مباشرة (أدق وأضمن من موقع المتصفح) =====
    private void sendFix(Location l, String err) {
        final String js = l != null
                ? "window.onNativeFix&&window.onNativeFix(" + l.getLatitude() + "," + l.getLongitude() + "," + (l.hasAccuracy() ? l.getAccuracy() : 999) + ",null)"
                : "window.onNativeFix&&window.onNativeFix(null,null,null,'" + err + "')";
        runOnUiThread(() -> webView.evaluateJavascript(js, null));
    }

    @SuppressLint("MissingPermission")
    private void startNativeLocation() {
        final LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) { sendFix(null, "none"); return; }
        if (!LocationManagerCompat.isLocationEnabled(lm)) { sendFix(null, "off"); return; }
        if (locRunning) return;
        locRunning = true;
        bestLoc = null;
        final long t0 = System.currentTimeMillis();
        final Handler h = new Handler(Looper.getMainLooper());
        final LocationListener[] holder = new LocationListener[1];
        final Runnable finish = new Runnable() {
            @Override public void run() {
                if (!locRunning) return;
                locRunning = false;
                try { lm.removeUpdates(holder[0]); } catch (Exception ignored) {}
                h.removeCallbacksAndMessages(null);
                if (bestLoc != null) sendFix(bestLoc, null);
                else {
                    Location last = null;
                    for (String pr : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, "fused"}) {
                        try {
                            Location x = lm.getLastKnownLocation(pr);
                            if (x != null && System.currentTimeMillis() - x.getTime() < 120000 && (last == null || x.getAccuracy() < last.getAccuracy())) last = x;
                        } catch (Exception ignored) {}
                    }
                    if (last != null) sendFix(last, null); else sendFix(null, "timeout");
                }
            }
        };
        holder[0] = new LocationListener() {
            @Override public void onLocationChanged(@NonNull Location l) {
                if (bestLoc == null || l.getAccuracy() <= bestLoc.getAccuracy()) bestLoc = l;
                long el = System.currentTimeMillis() - t0;
                // نكتفي بدقة 10 م أو أقل، أو أفضل قراءة بعد 8 ثوانٍ
                if (bestLoc.getAccuracy() <= 10 || (el > 8000 && bestLoc.getAccuracy() <= 30)) finish.run();
            }
            @Override public void onProviderEnabled(@NonNull String provider) {}
            @Override public void onProviderDisabled(@NonNull String provider) {}
            @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
        };
        boolean any = false;
        for (String pr : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
            try {
                if (lm.isProviderEnabled(pr)) { lm.requestLocationUpdates(pr, 500, 0, holder[0], Looper.getMainLooper()); any = true; }
            } catch (Exception ignored) {}
        }
        if (!any) { locRunning = false; sendFix(null, "off"); return; }
        h.postDelayed(finish, 25000);
    }

    private void grantVideo(PermissionRequest request) {
        List<String> ok = new ArrayList<>();
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) ok.add(r);
            else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && hasPerm(Manifest.permission.RECORD_AUDIO)) ok.add(r);
        }
        if (ok.isEmpty()) request.deny(); else request.grant(ok.toArray(new String[0]));
    }

    private boolean hasPerm(String p) {
        return ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (pendingWebPermission != null) {
            if (hasPerm(Manifest.permission.CAMERA)) { grantVideo(pendingWebPermission); pendingWebPermission = null; }
            else if (requestCode == REQ_CAM || grantResults.length > 0) { pendingWebPermission.deny(); pendingWebPermission = null; }
            else {
                // طلب أُلغي بسبب طلب آخر متزامن — نعيد طلب الكاميرا
                ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.CAMERA}, REQ_CAM);
            }
        }
        if (requestCode == REQ_LOC && pendingNativeLoc) {
            pendingNativeLoc = false;
            if (hasPerm(Manifest.permission.ACCESS_FINE_LOCATION) || hasPerm(Manifest.permission.ACCESS_COARSE_LOCATION)) startNativeLocation();
            else sendFix(null, "perm");
        }
        if (pendingGeoCallback != null) {
            pendingGeoCallback.invoke(pendingGeoOrigin, hasPerm(Manifest.permission.ACCESS_FINE_LOCATION), true);
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
        }
    }

    private void createNotificationChannel() {
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "تنبيهات الرصيص",
                NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("انتهاء العقود، تأخر المطابقة، اكتمال الصيانة");
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(ch);
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "لا يوجد تطبيق لفتح الرابط", Toast.LENGTH_SHORT).show();
        }
    }

    private void js(final String code) {
        runOnUiThread(() -> webView.evaluateJavascript(code, null));
    }

    @Override
    public void onBackPressed() {
        webView.evaluateJavascript("window.appBack ? appBack() : false", value -> {
            if (!"true".equals(value)) MainActivity.super.onBackPressed();
        });
    }

    // ===== الجسر بين الواجهة ونظام أندرويد =====
    private class Bridge {

        /** منع تصوير الشاشة (SECURE_FLAG) — يُفعَّل داخل الخزنة */
        @JavascriptInterface
        public void setSecure(final boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            });
        }

        /** معرّف الجهاز الثابت (أندرويد 10+ لا يسمح بقراءة IMEI للتطبيقات العادية) */
        @SuppressLint("HardwareIds")
        @JavascriptInterface
        public String deviceId() {
            return Settings.Secure.getString(getContentResolver(), Settings.Secure.ANDROID_ID);
        }

        @JavascriptInterface
        public boolean biometricAvailable() {
            int r = BiometricManager.from(MainActivity.this).canAuthenticate(
                    BiometricManager.Authenticators.BIOMETRIC_STRONG
                            | BiometricManager.Authenticators.BIOMETRIC_WEAK);
            return r == BiometricManager.BIOMETRIC_SUCCESS;
        }

        /** قفل البصمة — النتيجة تُرسل إلى onBiometricResult(true/false, msg) */
        @JavascriptInterface
        public void authenticate(final String title) {
            runOnUiThread(() -> {
                Executor ex = ContextCompat.getMainExecutor(MainActivity.this);
                BiometricPrompt prompt = new BiometricPrompt(MainActivity.this, ex,
                        new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                                js("onBiometricResult(true,'')");
                            }

                            @Override
                            public void onAuthenticationError(int code, @NonNull CharSequence err) {
                                js("onBiometricResult(false," + quote(err.toString()) + ")");
                            }
                        });
                BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                        .setTitle(title)
                        .setSubtitle("خزنة الجرد والأصول")
                        .setNegativeButtonText("إلغاء")
                        .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG
                                | BiometricManager.Authenticators.BIOMETRIC_WEAK)
                        .build();
                prompt.authenticate(info);
            });
        }

        @JavascriptInterface
        public void notify(String title, String body) {
            if (Build.VERSION.SDK_INT >= 33 && !hasPerm(Manifest.permission.POST_NOTIFICATIONS)) return;
            NotificationCompat.Builder b = new NotificationCompat.Builder(MainActivity.this, CHANNEL_ID)
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_HIGH);
            try {
                NotificationManagerCompat.from(MainActivity.this)
                        .notify((int) (System.currentTimeMillis() % 100000), b.build());
            } catch (SecurityException ignored) { }
        }

        /** مشاركة نص عبر واتساب (أو أي تطبيق إن لم يوجد واتساب) */
        @JavascriptInterface
        public void shareWhatsApp(String text) {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, text);
            i.setPackage("com.whatsapp");
            try {
                startActivity(i);
            } catch (ActivityNotFoundException e) {
                i.setPackage(null);
                startActivity(Intent.createChooser(i, "مشاركة"));
            }
        }

        /** حفظ ملف (Excel/CSV/صورة) ومشاركته — المحتوى بصيغة base64 */
        @JavascriptInterface
        public void saveFile(String name, String base64, String mime) {
            try {
                File dir = new File(getCacheDir(), "exports");
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, name);
                try (FileOutputStream out = new FileOutputStream(f)) {
                    out.write(Base64.decode(base64, Base64.DEFAULT));
                }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, uri);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(i, "حفظ / مشاركة " + name));
            } catch (Exception e) {
                js("toast(" + quote("تعذر حفظ الملف: " + e.getMessage()) + ")");
            }
        }

        /** طباعة الصفحة الحالية أو حفظها PDF */
        @JavascriptInterface
        public void printPdf(final String jobName) {
            runOnUiThread(() -> {
                PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(jobName);
                pm.print(jobName, adapter, new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            });
        }

        @JavascriptInterface
        public void getLocation() {
            runOnUiThread(() -> {
                if (hasPerm(Manifest.permission.ACCESS_FINE_LOCATION) || hasPerm(Manifest.permission.ACCESS_COARSE_LOCATION)) startNativeLocation();
                else {
                    pendingNativeLoc = true;
                    ActivityCompat.requestPermissions(MainActivity.this, new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOC);
                }
            });
        }

        @JavascriptInterface
        public void openLocationSettings() {
            try { startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)); } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void openSettings() {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getPackageName(), null));
            startActivity(i);
        }
    }

    private static String quote(String s) {
        return "'" + s.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ") + "'";
    }
}
