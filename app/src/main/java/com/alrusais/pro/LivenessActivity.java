package com.alrusais.pro;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Size;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ExperimentalGetImage;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.face.Face;
import com.google.mlkit.vision.face.FaceDetection;
import com.google.mlkit.vision.face.FaceDetector;
import com.google.mlkit.vision.face.FaceDetectorOptions;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * كشف الحيوية: تحديات عشوائية (رمش / التفات / ابتسامة) على نفس الوجه المتتبَّع،
 * ثم التقاط السلفي والوجه مستقيم والعينان مفتوحتان. كل التحليل على الجهاز (ML Kit) دون إنترنت.
 */
public class LivenessActivity extends AppCompatActivity {
    public static final String EXTRA_FILE = "file";
    public static final String EXTRA_INFO = "info";
    public static final String EXTRA_ERROR = "error";

    private static final int REQ_CAM = 301;
    private static final long TIMEOUT_MS = 30000;

    private PreviewView previewView;
    private TextView instruction, progress;
    private FaceDetector detector;
    private ExecutorService analysisExec;
    private final Handler main = new Handler(Looper.getMainLooper());

    private final List<String> steps = new ArrayList<>();
    private int stepIdx = 0;
    private Integer trackingId = null;
    private boolean blinkClosed = false, turned = false, finished = false;
    private long holdSince = 0, startedAt = 0;
    private final JSONArray log = new JSONArray();
    private volatile boolean busy = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        buildUi();
        // تحديان عشوائيان من ثلاثة، ثم لقطة نهائية والوجه مستقيم
        List<String> pool = new ArrayList<>();
        Collections.addAll(pool, "blink", "turn", "smile");
        Collections.shuffle(pool, new SecureRandom());
        steps.add("center");
        steps.add(pool.get(0));
        steps.add(pool.get(1));
        steps.add("final");

        FaceDetectorOptions opts = new FaceDetectorOptions.Builder()
                .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
                .setClassificationMode(FaceDetectorOptions.CLASSIFICATION_MODE_ALL)
                .setMinFaceSize(0.25f)
                .enableTracking()
                .build();
        detector = FaceDetection.getClient(opts);
        analysisExec = Executors.newSingleThreadExecutor();

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) startCamera();
        else ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.CAMERA}, REQ_CAM);
        showStep();
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        previewView = new PreviewView(this);
        previewView.setImplementationMode(PreviewView.ImplementationMode.COMPATIBLE);
        root.addView(previewView, new FrameLayout.LayoutParams(-1, -1));

        // إطار بيضاوي إرشادي
        View oval = new View(this);
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setStroke(dp(3), Color.parseColor("#C9A45C"));
        g.setColor(Color.TRANSPARENT);
        oval.setBackground(g);
        FrameLayout.LayoutParams op = new FrameLayout.LayoutParams(dp(250), dp(330), Gravity.CENTER);
        root.addView(oval, op);

        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.VERTICAL);
        top.setPadding(dp(16), dp(36), dp(16), dp(16));
        top.setBackgroundColor(Color.parseColor("#B30B1730"));
        instruction = new TextView(this);
        instruction.setTextColor(Color.WHITE);
        instruction.setTextSize(22);
        instruction.setTypeface(Typeface.DEFAULT_BOLD);
        instruction.setGravity(Gravity.CENTER);
        progress = new TextView(this);
        progress.setTextColor(Color.parseColor("#C9A45C"));
        progress.setTextSize(14);
        progress.setGravity(Gravity.CENTER);
        progress.setPadding(0, dp(6), 0, 0);
        top.addView(instruction);
        top.addView(progress);
        root.addView(top, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));

        Button cancel = new Button(this);
        cancel.setText("إلغاء");
        cancel.setOnClickListener(v -> fail("cancel"));
        FrameLayout.LayoutParams cp = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        cp.bottomMargin = dp(40);
        root.addView(cancel, cp);
        setContentView(root);
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private void startCamera() {
        ListenableFuture<ProcessCameraProvider> f = ProcessCameraProvider.getInstance(this);
        f.addListener(() -> {
            try {
                ProcessCameraProvider provider = f.get();
                Preview preview = new Preview.Builder().build();
                preview.setSurfaceProvider(previewView.getSurfaceProvider());
                ImageAnalysis analysis = new ImageAnalysis.Builder()
                        .setTargetResolution(new Size(480, 640))
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .build();
                analysis.setAnalyzer(analysisExec, this::analyze);
                provider.unbindAll();
                provider.bindToLifecycle(this, CameraSelector.DEFAULT_FRONT_CAMERA, preview, analysis);
                startedAt = System.currentTimeMillis();
                main.postDelayed(() -> { if (!finished) fail("timeout"); }, TIMEOUT_MS);
            } catch (Exception e) {
                fail("camera");
            }
        }, ContextCompat.getMainExecutor(this));
    }

    @androidx.annotation.OptIn(markerClass = ExperimentalGetImage.class)
    private void analyze(@NonNull ImageProxy proxy) {
        if (finished || busy || proxy.getImage() == null) { proxy.close(); return; }
        busy = true;
        InputImage img = InputImage.fromMediaImage(proxy.getImage(), proxy.getImageInfo().getRotationDegrees());
        detector.process(img)
                .addOnSuccessListener(faces -> main.post(() -> onFaces(faces)))
                .addOnFailureListener(e -> { })
                .addOnCompleteListener(t -> { busy = false; proxy.close(); });
    }

    private void onFaces(List<Face> faces) {
        if (finished) return;
        if (faces.size() != 1) {
            progress.setText(faces.isEmpty() ? "لا يظهر وجه — ضع وجهك داخل الإطار" : "يجب أن يظهر وجه واحد فقط");
            if (faces.size() > 1 && stepIdx > 0) reset("أكثر من وجه");
            holdSince = 0;
            return;
        }
        Face face = faces.get(0);
        Integer tid = face.getTrackingId();
        if (trackingId == null) trackingId = tid;
        else if (tid != null && !tid.equals(trackingId)) { reset("تغيّر الوجه"); trackingId = tid; return; }

        float y = face.getHeadEulerAngleY(), z = face.getHeadEulerAngleZ();
        Float le = face.getLeftEyeOpenProbability(), re = face.getRightEyeOpenProbability(), sm = face.getSmilingProbability();
        float eyes = (le == null || re == null) ? -1 : Math.min(le, re);
        boolean centered = Math.abs(y) < 12 && Math.abs(z) < 15;
        String step = steps.get(stepIdx);
        long now = System.currentTimeMillis();

        switch (step) {
            case "center":
                if (centered && eyes > 0.5f) { if (holdSince == 0) holdSince = now; if (now - holdSince > 500) next(step); }
                else holdSince = 0;
                break;
            case "blink":
                if (eyes >= 0 && eyes < 0.2f) blinkClosed = true;
                if (blinkClosed && eyes > 0.6f) next(step);
                break;
            case "turn":
                if (Math.abs(y) > 25) turned = true;
                if (turned && centered) next(step);
                break;
            case "smile":
                if (sm != null && sm > 0.8f) next(step);
                break;
            case "final":
                if (centered && eyes > 0.6f && (sm == null || sm < 0.5f)) { if (holdSince == 0) holdSince = now; if (now - holdSince > 400) capture(face); }
                else holdSince = 0;
                break;
        }
    }

    private void next(String done) {
        try { log.put(new JSONObject().put("step", done).put("ms", System.currentTimeMillis() - startedAt)); } catch (Exception ignored) { }
        stepIdx++; holdSince = 0; blinkClosed = false; turned = false;
        showStep();
    }

    private void reset(String why) {
        stepIdx = 0; holdSince = 0; blinkClosed = false; turned = false;
        try { log.put(new JSONObject().put("reset", why)); } catch (Exception ignored) { }
        showStep();
    }

    private void showStep() {
        String s = steps.get(stepIdx);
        String t;
        switch (s) {
            case "center": t = "ضع وجهك داخل الإطار وانظر للكاميرا"; break;
            case "blink": t = "ارمش بعينيك 👁"; break;
            case "turn": t = "أدر رأسك يميناً أو يساراً ثم ارجع"; break;
            case "smile": t = "ابتسم 🙂"; break;
            default: t = "انظر للكاميرا مباشرة — جاري الالتقاط"; break;
        }
        instruction.setText(t);
        progress.setText("الخطوة " + (stepIdx + 1) + " من " + steps.size());
    }

    private void capture(Face face) {
        finished = true;
        Bitmap bmp = previewView.getBitmap();
        if (bmp == null) { fail("capture"); return; }
        try {
            float sc = Math.min(1f, 1280f / Math.max(bmp.getWidth(), bmp.getHeight()));
            Bitmap out = sc < 1f ? Bitmap.createScaledBitmap(bmp, Math.round(bmp.getWidth() * sc), Math.round(bmp.getHeight() * sc), true) : bmp;
            File f = new File(getCacheDir(), "liveness.jpg");
            try (FileOutputStream os = new FileOutputStream(f)) { out.compress(Bitmap.CompressFormat.JPEG, 78, os); }
            JSONObject info = new JSONObject();
            info.put("passed", true);
            info.put("challenges", new JSONArray(steps.subList(1, 3)));
            info.put("log", log);
            info.put("ms", System.currentTimeMillis() - startedAt);
            info.put("engine", "mlkit-face");
            Intent r = new Intent();
            r.putExtra(EXTRA_FILE, f.getAbsolutePath());
            r.putExtra(EXTRA_INFO, info.toString());
            setResult(RESULT_OK, r);
        } catch (Exception e) {
            fail("capture");
            return;
        }
        finish();
    }

    private void fail(String err) {
        finished = true;
        Intent r = new Intent();
        r.putExtra(EXTRA_ERROR, err);
        setResult(RESULT_CANCELED, r);
        finish();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAM) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) startCamera();
            else fail("perm");
        }
    }

    @Override
    public void onBackPressed() { fail("cancel"); }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        main.removeCallbacksAndMessages(null);
        if (detector != null) detector.close();
        if (analysisExec != null) analysisExec.shutdown();
    }
}
