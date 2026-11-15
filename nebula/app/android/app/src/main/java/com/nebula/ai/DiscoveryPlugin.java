package com.nebula.ai;

import android.graphics.Color;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Finds the NEBULA bridge on the local Wi-Fi using a UDP broadcast, so the user
 * never has to type an IP address. The bridge answers with its HTTP port; the
 * packet source address is the host.
 */
@CapacitorPlugin(name = "NebulaDiscovery")
public class DiscoveryPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void discover(PluginCall call) {
        final int port = call.getInt("port", 8898);
        final int timeout = call.getInt("timeout", 2500);

        executor.execute(() -> {
            DatagramSocket socket = null;
            try {
                socket = new DatagramSocket();
                socket.setBroadcast(true);

                byte[] probe = "NEBULA_DISCOVER".getBytes("UTF-8");
                for (InetAddress address : targets()) {
                    try {
                        socket.send(new DatagramPacket(probe, probe.length, address, port));
                    } catch (IOException ignored) { /* try the next target */ }
                }

                long deadline = System.currentTimeMillis() + timeout;
                byte[] buffer = new byte[2048];

                while (System.currentTimeMillis() < deadline) {
                    int remaining = (int) Math.max(1, deadline - System.currentTimeMillis());
                    socket.setSoTimeout(remaining);
                    DatagramPacket reply = new DatagramPacket(buffer, buffer.length);
                    try {
                        socket.receive(reply);
                    } catch (SocketTimeoutException te) {
                        break;
                    }
                    String text = new String(reply.getData(), 0, reply.getLength(), "UTF-8");
                    if (!text.contains("Nebula")) continue;

                    int httpPort = 8899;
                    String name = "";
                    try {
                        JSONObject json = new JSONObject(text);
                        httpPort = json.optInt("port", 8899);
                        name = json.optString("name", "");
                    } catch (Exception ignored) { /* keep defaults */ }

                    String host = reply.getAddress().getHostAddress();
                    JSObject result = new JSObject();
                    result.put("host", host);
                    result.put("port", httpPort);
                    result.put("url", "http://" + host + ":" + httpPort);
                    result.put("name", name);
                    getActivity().runOnUiThread(() -> call.resolve(result));
                    return;
                }
                getActivity().runOnUiThread(() -> call.reject("bridge not found"));
            } catch (Exception e) {
                String message = e.getMessage() == null ? "discovery failed" : e.getMessage();
                getActivity().runOnUiThread(() -> call.reject(message));
            } finally {
                if (socket != null) socket.close();
            }
        });
    }

    /** Matches the Android system bars to the app's light/dark theme. */
    @PluginMethod
    public void setTheme(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            window.setStatusBarColor(Color.parseColor(dark ? "#212121" : "#FFFFFF"));
            window.setNavigationBarColor(Color.parseColor(dark ? "#212121" : "#FFFFFF"));
            int flags = window.getDecorView().getSystemUiVisibility();
            if (dark) {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            } else {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            window.getDecorView().setSystemUiVisibility(flags);
        });
        call.resolve();
    }

    /** Returns the real status/navigation bar insets in CSS pixels. */
    @PluginMethod
    public void insets(PluginCall call) {
        JSObject out = new JSObject();
        try {
            WindowInsets insets = getActivity().getWindow().getDecorView().getRootWindowInsets();
            float density = getActivity().getResources().getDisplayMetrics().density;
            if (insets != null && density > 0) {
                out.put("top", insets.getSystemWindowInsetTop() / density);
                out.put("bottom", insets.getSystemWindowInsetBottom() / density);
            }
        } catch (Exception ignored) { /* ignore */ }
        call.resolve(out);
    }

    private List<InetAddress> targets() {
        List<InetAddress> list = new ArrayList<>();
        try { list.add(InetAddress.getByName("255.255.255.255")); } catch (Exception ignored) { /* ignore */ }
        try { list.add(InetAddress.getByName("10.0.2.2")); } catch (Exception ignored) { /* emulator host */ }
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    if (ia.getBroadcast() != null) list.add(ia.getBroadcast());
                }
            }
        } catch (Exception ignored) { /* ignore */ }
        return list;
    }
}
