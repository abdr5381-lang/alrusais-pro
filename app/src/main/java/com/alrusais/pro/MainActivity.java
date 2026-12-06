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
import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationCallback;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationResult;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.SystemClock;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import org.json.JSONObject;
import android.os.Handler;
import android.os.Looper;
import androidx.core.location.LocationManagerCompat;
import android.os.Build;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import java.util.Locale;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import android.content.res.Configuration;
import android.graphics.Color;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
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
import android.webkit.ValueCallback;
import android.provider.MediaStore;
import android.content.ClipData;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.text.TextUtils;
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
import java.io.FileInputStream;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;

public class MainActivity extends AppCompatActivity {

    private static final int REQ_PERMS = 100;
    private static final int REQ_CAM = 101;
    private static final int REQ_FILECAM = 107;
    private static final int REQ_LOC = 102;
    private boolean pendingNativeLoc = false;
    private Location bestLoc = null;
    private boolean locRunning = false;
    private Runnable fusedStop = null;
    private boolean anyMock = false;

    // ===== رفع الملفات من الواجهة: كاميرا مباشرة أو الاستوديو (صور وفيديو، اختيار متعدد) =====
    private ValueCallback<Uri[]> fileCb = null;
    private Uri camUri = null;
    private WebChromeClient.FileChooserParams pendingChooser = null;
    private final ActivityResultLauncher<Intent> fileLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), result -> {
                if (fileCb == null) return;
                Uri[] out = null;
                Intent d = result.getData();
                if (result.getResultCode() == RESULT_OK) {
                    if (d != null && d.getClipData() != null) {
                        ClipData cd = d.getClipData(); out = new Uri[cd.getItemCount()];
                        for (int i = 0; i < cd.getItemCount(); i++) out[i] = cd.getItemAt(i).getUri();
                    } else if (d != null && d.getData() != null) out = new Uri[]{d.getData()};
                    else if (camUri != null) out = new Uri[]{camUri};
                }
                fileCb.onReceiveValue(out); fileCb = null; camUri = null;
            });
    private Intent camIntent(boolean video) {
        try {
            Intent it = new Intent(video ? MediaStore.ACTION_VIDEO_CAPTURE : MediaStore.ACTION_IMAGE_CAPTURE);
            File dir = new File(getCacheDir(), "captures"); //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            File f = new File(dir, "cap_" + System.currentTimeMillis() + (video ? ".mp4" : ".jpg"));
            camUri = FileProvider.getUriForFile(this, getPackageName() + ".files", f);
            it.putExtra(MediaStore.EXTRA_OUTPUT, camUri);
            if (video) { it.putExtra(MediaStore.EXTRA_DURATION_LIMIT, 30); it.putExtra(MediaStore.EXTRA_VIDEO_QUALITY, 0); }
            it.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            return it;
        } catch (Exception e) { return null; }
    }
    private void openChooser(WebChromeClient.FileChooserParams p) {
        String acc = TextUtils.join(",", p.getAcceptTypes() == null ? new String[0] : p.getAcceptTypes()).toLowerCase();
        boolean img = acc.isEmpty() || acc.contains("image"), vid = acc.contains("video");
        boolean multi = p.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        try {
            if (p.isCaptureEnabled() && hasPerm(Manifest.permission.CAMERA)) {
                Intent c = camIntent(vid && !img);
                if (c != null) { fileLauncher.launch(c); return; }
            }
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
            pick.addCategory(Intent.CATEGORY_OPENABLE);
            if (img && vid) { pick.setType("*/*"); pick.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"}); }
            else pick.setType(vid ? "video/*" : img ? "image/*" : "*/*");
            if (multi) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            Intent ch = Intent.createChooser(pick, "اختر صورة أو فيديو");
            List<Intent> extra = new ArrayList<>();
            if (hasPerm(Manifest.permission.CAMERA)) { Intent c = camIntent(false); if (c != null) extra.add(c); }
            if (!extra.isEmpty()) ch.putExtra(Intent.EXTRA_INITIAL_INTENTS, extra.toArray(new Intent[0]));
            fileLauncher.launch(ch);
        } catch (Exception e) {
            if (fileCb != null) { fileCb.onReceiveValue(null); fileCb = null; }
            Toast.makeText(this, "تعذّر فتح الكاميرا أو الاستوديو", Toast.LENGTH_SHORT).show();
        }
    }

    // شاشة كشف الحيوية — النتيجة تُرسل للواجهة
    private final ActivityResultLauncher<Intent> livenessLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), result -> {
                Intent d = result.getData();
                if (result.getResultCode() == RESULT_OK && d != null && d.getStringExtra(LivenessActivity.EXTRA_FILE) != null) {
                    try {
                        File f = new File(d.getStringExtra(LivenessActivity.EXTRA_FILE));
                        ByteArrayOutputStream bo = new ByteArrayOutputStream();
                        try (FileInputStream in = new FileInputStream(f)) { byte[] buf = new byte[16384]; int n; while ((n = in.read(buf)) > 0) bo.write(buf, 0, n); }
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                        String b64 = Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
                        String info = d.getStringExtra(LivenessActivity.EXTRA_INFO);
                        if (info == null) info = "{}";
                        MainActivity.this.webView.evaluateJavascript("window.onLiveness&&window.onLiveness(true,'data:image/jpeg;base64," + b64 + "'," + info + ",null)", null);
                    } catch (Exception e) {
                        MainActivity.this.webView.evaluateJavascript("window.onLiveness&&window.onLiveness(false,null,null,'read')", null);
                    }
                } else {
                    String err = d != null && d.getStringExtra(LivenessActivity.EXTRA_ERROR) != null ? d.getStringExtra(LivenessActivity.EXTRA_ERROR) : "cancel";
                    MainActivity.this.webView.evaluateJavascript("window.onLiveness&&window.onLiveness(false,null,null,'" + err.replaceAll("[^a-z]", "") + "')", null);
                }
            });

    private static boolean isMockLoc(Location l) {
        if (l == null) return false;
        if (Build.VERSION.SDK_INT >= 31) return l.isMock();
        //noinspection deprecation
        return l.isFromMockProvider();
    }

    // ===== مؤشرات أمان الجهاز =====
    private JSONObject securityJson() {
        JSONObject o = new JSONObject();
        try {
            boolean root = false;
            for (String p : new String[]{"/system/bin/su", "/system/xbin/su", "/sbin/su", "/system/su", "/su/bin/su", "/data/local/xbin/su", "/data/local/bin/su", "/system/sd/xbin/su", "/system/app/Superuser.apk", "/data/adb/magisk", "/system/bin/.ext/su"}) {
                if (new File(p).exists()) { root = true; break; }
            }
            String tags = Build.TAGS;
            boolean testKeys = tags != null && tags.contains("test-keys");
            String fp = Build.FINGERPRINT == null ? "" : Build.FINGERPRINT.toLowerCase();
            String model = Build.MODEL == null ? "" : Build.MODEL.toLowerCase();
            String hw = Build.HARDWARE == null ? "" : Build.HARDWARE.toLowerCase();
            boolean emu = fp.startsWith("generic") || fp.contains("emulator") || fp.contains("sdk_gphone") || model.contains("emulator") || model.contains("android sdk built for")
                    || hw.contains("goldfish") || hw.contains("ranchu") || hw.contains("vbox") || "google_sdk".equals(Build.PRODUCT);
            int dev = Settings.Global.getInt(getContentResolver(), Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0);
            int adb = Settings.Global.getInt(getContentResolver(), Settings.Global.ADB_ENABLED, 0);
            boolean vpn = false;
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null) {
                Network n = cm.getActiveNetwork();
                NetworkCapabilities caps = n != null ? cm.getNetworkCapabilities(n) : null;
                if (caps != null) vpn = caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN);
            }
            String bssid = null, ssid = null;
            try {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                //noinspection deprecation
                WifiInfo wi = wm != null ? wm.getConnectionInfo() : null;
                if (wi != null) {
                    bssid = wi.getBSSID();
                    ssid = wi.getSSID();
                    if ("02:00:00:00:00:00".equals(bssid)) bssid = null;
                    if (ssid != null) ssid = ssid.replace("\"", "");
                    if ("<unknown ssid>".equals(ssid)) ssid = null;
                }
            } catch (Exception ignored) { }
            int boot = Settings.Global.getInt(getContentResolver(), Settings.Global.BOOT_COUNT, -1);
            o.put("root", root || testKeys);
            o.put("emu", emu);
            o.put("dev", dev == 1);
            o.put("adb", adb == 1);
            o.put("vpn", vpn);
            o.put("mock", anyMock);
            o.put("bssid", bssid == null ? JSONObject.NULL : bssid.toLowerCase());
            o.put("ssid", ssid == null ? JSONObject.NULL : ssid);
            o.put("boot", boot);
            o.put("uptime", SystemClock.elapsedRealtime());
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("model", Build.MANUFACTURER + " " + Build.MODEL);
            o.put("app", BuildConfig.VERSION_NAME);
        } catch (Exception ignored) { }
        return o;
    }
    private static final String CHANNEL_ID = "alrusais_alerts";
    private static final String START_URL = "https://appassets.androidplatform.net/assets/www/index.html";

    private WebView webView;
    // محرك النطق العربي (لشرح بوابة المستأجر بالصوت)
    private TextToSpeech tts; private boolean ttsReady = false; private String ttsPending = null; private float ttsRate = 0.95f; private String ttsState = "init";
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
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                if (!hasPerm(Manifest.permission.CAMERA)) {
                    // نطلب الكاميرا أولاً ثم نفتح (وإن رُفضت يفتح الاستوديو فقط)
                    pendingChooser = params;
                    ActivityCompat.requestPermissions(MainActivity.this, new String[]{Manifest.permission.CAMERA}, REQ_FILECAM);
                } else openChooser(params);
                return true;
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
                ? "window.onNativeFix&&window.onNativeFix(" + l.getLatitude() + "," + l.getLongitude() + "," + (l.hasAccuracy() ? l.getAccuracy() : 999) + ",null," + (anyMock || isMockLoc(l)) + ")"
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
        anyMock = false;
        final long t0 = System.currentTimeMillis();
        final Handler h = new Handler(Looper.getMainLooper());
        final LocationListener[] holder = new LocationListener[1];
        final Runnable finish = new Runnable() {
            @Override public void run() {
                if (!locRunning) return;
                locRunning = false;
                try { lm.removeUpdates(holder[0]); } catch (Exception ignored) {}
                if (fusedStop != null) { fusedStop.run(); fusedStop = null; }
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
        final Runnable[] check = new Runnable[1];
        check[0] = () -> {
            if (!locRunning || bestLoc == null) return;
            long el = System.currentTimeMillis() - t0;
            float a = bestLoc.getAccuracy();
            // سريع: دقة 12 م فوراً، أو 20 م بعد 3 ثوانٍ، أو 35 م بعد 7 ثوانٍ
            if (a <= 12 || (el > 3000 && a <= 20) || (el > 7000 && a <= 35)) finish.run();
        };
        final java.util.function.Consumer<Location> take = l -> {
            if (l == null || !locRunning) return;
            if (isMockLoc(l)) anyMock = true;
            if (SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos() > 10_000_000_000L) return; // قراءة قديمة
            if (bestLoc == null || l.getAccuracy() <= bestLoc.getAccuracy()) bestLoc = l;
            check[0].run();
        };
        holder[0] = new LocationListener() {
            @Override public void onLocationChanged(@NonNull Location l) { take.accept(l); }
            @Override public void onProviderEnabled(@NonNull String provider) {}
            @Override public void onProviderDisabled(@NonNull String provider) {}
            @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
        };
        boolean any = false;
        // خدمات جوجل للموقع (Fused): تدمج GPS والواي فاي والأبراج — أسرع وأدق داخل المباني
        try {
            final FusedLocationProviderClient fc = LocationServices.getFusedLocationProviderClient(this);
            final LocationCallback cb = new LocationCallback() {
                @Override public void onLocationResult(@NonNull LocationResult r) { for (Location l : r.getLocations()) take.accept(l); }
            };
            fc.requestLocationUpdates(new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 500).setMinUpdateIntervalMillis(200).setWaitForAccurateLocation(false).build(), cb, Looper.getMainLooper());
            fusedStop = () -> { try { fc.removeLocationUpdates(cb); } catch (Exception ignored) {} };
            any = true;
        } catch (Throwable ignored) { fusedStop = null; }
        for (String pr : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
            try {
                if (lm.isProviderEnabled(pr)) { lm.requestLocationUpdates(pr, 300, 0, holder[0], Looper.getMainLooper()); any = true; }
            } catch (Exception ignored) {}
        }
        if (!any) { locRunning = false; sendFix(null, "off"); return; }
        // إعادة فحص كل ثانية حتى لو لم تصل قراءة جديدة (لتطبيق مهلة 3 و7 ثوانٍ)
        for (int i = 1; i <= 20; i++) h.postDelayed(check[0], i * 1000L);
        h.postDelayed(finish, 20000);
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
        if (requestCode == REQ_FILECAM && pendingChooser != null) { WebChromeClient.FileChooserParams pc = pendingChooser; pendingChooser = null; openChooser(pc); return; }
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
    /** تغيّر الوضع الليلي في الجوال — يُبلَّغ للواجهة لتطبيق «المظهر التلقائي» */
    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (webView != null) webView.evaluateJavascript("window.onSystemTheme&&window.onSystemTheme()", null);
    }

    private void ttsInit() {
        if (tts != null) return;
        tts = new TextToSpeech(this, status -> runOnUiThread(() -> {
            if (status != TextToSpeech.SUCCESS) { ttsState = "error"; js("window.onTtsDone&&window.onTtsDone()"); return; }
            Locale ar = new Locale("ar", "SA");
            int r = tts.setLanguage(ar);
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) { r = tts.setLanguage(new Locale("ar")); }
            ttsState = (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) ? "missing" : "ok";
            // تفضيل صوت عربي رجالي إن وُجد
            try {
                Voice best = null;
                for (Voice v : tts.getVoices()) {
                    if (v.getLocale() == null || !"ar".equals(v.getLocale().getLanguage()) || v.isNetworkConnectionRequired() && best != null) continue;
                    String n = v.getName().toLowerCase(Locale.ROOT);
                    if (n.contains("male") && !n.contains("female")) { best = v; break; }
                    if (best == null || n.contains("ard") || n.contains("arc")) best = v;
                }
                if (best != null) tts.setVoice(best);
            } catch (Exception ignored) { }
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { runOnUiThread(() -> js("window.onTtsDone&&window.onTtsDone()")); }
                @Override public void onError(String id) { runOnUiThread(() -> js("window.onTtsDone&&window.onTtsDone()")); }
            });
            ttsReady = true;
            if (ttsPending != null) { String t = ttsPending; ttsPending = null; ttsSay(t); }
        }));
    }
    private void ttsSay(String text) {
        tts.setSpeechRate(ttsRate);
        Bundle b = new Bundle();
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, b, "rs_" + System.currentTimeMillis());
    }
    @Override
    protected void onDestroy() { if (tts != null) { tts.stop(); tts.shutdown(); } super.onDestroy(); }

    private class Bridge {

        /** تشفير مفتاح التخزين المحلي بمفتاح من مخزن أندرويد الآمن (Keystore) — لا يغادر الجهاز */
        private SecretKey ksKey() throws Exception {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
            if (ks.containsAlias("rs_local")) return ((KeyStore.SecretKeyEntry) ks.getEntry("rs_local", null)).getSecretKey();
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            g.init(new KeyGenParameterSpec.Builder("rs_local", KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
            return g.generateKey();
        }
        @JavascriptInterface
        public String seal(String b64) {
            try {
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, ksKey());
                byte[] iv = c.getIV(), ct = c.doFinal(Base64.decode(b64, Base64.NO_WRAP)), out = new byte[iv.length + ct.length];
                System.arraycopy(iv, 0, out, 0, iv.length); System.arraycopy(ct, 0, out, iv.length, ct.length);
                return Base64.encodeToString(out, Base64.NO_WRAP);
            } catch (Exception e) { return ""; }
        }
        @JavascriptInterface
        public String unseal(String b64) {
            try {
                byte[] in = Base64.decode(b64, Base64.NO_WRAP);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, ksKey(), new GCMParameterSpec(128, in, 0, 12));
                return Base64.encodeToString(c.doFinal(in, 12, in.length - 12), Base64.NO_WRAP);
            } catch (Exception e) { return ""; }
        }

        /** نطق نص عربي بمحرك الجوال — يُبلَّغ الواجهة عند الانتهاء عبر onTtsDone */
        @JavascriptInterface
        public void ttsSpeak(final String text, final float rate) {
            runOnUiThread(() -> {
                ttsRate = rate > 0 ? rate : 0.95f;
                if (tts == null) { ttsPending = text; ttsInit(); return; }
                if (!ttsReady) { ttsPending = text; return; }
                ttsSay(text);
            });
        }
        @JavascriptInterface
        public void ttsStop() { runOnUiThread(() -> { ttsPending = null; if (tts != null) tts.stop(); }); }
        @JavascriptInterface
        public String ttsStatus() { if (tts == null) runOnUiThread(MainActivity.this::ttsInit); return ttsState; }
        @JavascriptInterface
        public void ttsSettings() {
            runOnUiThread(() -> { try { startActivity(new Intent("com.android.settings.TTS_SETTINGS")); } catch (Exception e) { try { startActivity(new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA)); } catch (Exception ignored) { } } });
        }

        /** هل الجوال في الوضع الليلي؟ (لخيار المظهر التلقائي) */
        @JavascriptInterface
        public boolean nightMode() {
            return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        }

        /** لون شريط الحالة والتنقل حسب المظهر (داكن / فاتح) */
        @JavascriptInterface
        public void setBars(final String color, final boolean light) {
            runOnUiThread(() -> {
                try {
                    int c = Color.parseColor(color);
                    getWindow().setStatusBarColor(c); getWindow().setNavigationBarColor(c);
                    WindowInsetsControllerCompat w = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
                    w.setAppearanceLightStatusBars(light); w.setAppearanceLightNavigationBars(light);
                } catch (Exception ignored) { }
            });
        }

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
        public String securityInfo() { return securityJson().toString(); }

        @JavascriptInterface
        public void liveness() {
            runOnUiThread(() -> livenessLauncher.launch(new Intent(MainActivity.this, LivenessActivity.class)));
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
