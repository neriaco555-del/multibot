package com.nebula.ai;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Real on-device downloads: fetches the image and saves it into
 * Pictures/NEBULA through MediaStore, so it appears in the phone gallery.
 */
@CapacitorPlugin(name = "NebulaMedia")
public class MediaPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void saveImage(PluginCall call) {
        String url = call.getString("url");
        String rawName = call.getString("filename", "nebula.jpg");
        if (url == null || url.isEmpty()) {
            call.reject("missing url");
            return;
        }
        final String filename = safeName(rawName);

        executor.execute(() -> {
            try {
                byte[] bytes = download(url);
                if (bytes == null || bytes.length < 1000) throw new Exception("empty image");
                String mime = mimeOf(filename);
                String location = save(bytes, filename, mime);
                JSObject out = new JSObject();
                out.put("saved", true);
                out.put("uri", location);
                out.put("filename", filename);
                getActivity().runOnUiThread(() -> call.resolve(out));
            } catch (Exception e) {
                String message = e.getMessage() == null ? "save failed" : e.getMessage();
                getActivity().runOnUiThread(() -> call.reject(message));
            }
        });
    }

    private String safeName(String name) {
        String base = String.valueOf(name == null ? "nebula.jpg" : name);
        base = base.substring(base.lastIndexOf('/') + 1).replaceAll("[^A-Za-z0-9._-]", "_");
        if (!base.matches("(?i).+\\.(jpg|jpeg|png|webp)$")) base += ".jpg";
        return base;
    }

    private String mimeOf(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".webp")) return "image/webp";
        return "image/jpeg";
    }

    private byte[] download(String urlStr) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setConnectTimeout(30000);
        conn.setReadTimeout(120000);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("User-Agent", "Nebula/1.0");
        try (InputStream in = conn.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) > 0) out.write(buffer, 0, read);
            return out.toByteArray();
        } finally {
            conn.disconnect();
        }
    }

    private String save(byte[] bytes, String filename, String mime) throws Exception {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.DISPLAY_NAME, filename);
            values.put(MediaStore.Images.Media.MIME_TYPE, mime);
            values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/NEBULA");
            values.put(MediaStore.Images.Media.IS_PENDING, 1);

            ContentResolver resolver = getContext().getContentResolver();
            Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new Exception("MediaStore insert failed");

            try (OutputStream os = resolver.openOutputStream(uri)) {
                if (os == null) throw new Exception("openOutputStream failed");
                os.write(bytes);
            }

            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            resolver.update(uri, values, null, null);
            return uri.toString();
        }

        File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "NEBULA");
        if (!dir.exists() && !dir.mkdirs()) throw new Exception("mkdirs failed");
        File file = new File(dir, filename);
        try (FileOutputStream fos = new FileOutputStream(file)) {
            fos.write(bytes);
        }
        MediaScannerConnection.scanFile(getContext(), new String[]{file.getAbsolutePath()}, new String[]{mime}, null);
        return file.getAbsolutePath();
    }
}
