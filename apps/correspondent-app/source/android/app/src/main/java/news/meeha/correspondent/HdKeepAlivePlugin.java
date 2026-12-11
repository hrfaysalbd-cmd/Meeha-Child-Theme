package news.meeha.correspondent;

import android.content.Intent;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * r39 (site r58) — the screens tell Android "an HD file is going up" (see
 * HdUploadService). start / update / stop; all answer at once.
 */
@CapacitorPlugin(name = "HdKeepAlive")
public class HdKeepAlivePlugin extends Plugin {

    private void send(String action, PluginCall call) {
        Intent i = new Intent(getContext(), HdUploadService.class);
        i.setAction(action);
        if (call.hasOption("title")) i.putExtra("title", call.getString("title"));
        if (call.hasOption("text")) i.putExtra("text", call.getString("text"));
        if (call.hasOption("percent")) i.putExtra("percent", call.getInt("percent", -1));
        try {
            if (HdUploadService.ACTION_STOP.equals(action)) {
                if (HdUploadService.isRunning()) getContext().startService(i);
            } else if (HdUploadService.isRunning()) {
                getContext().startService(i);
            } else {
                ContextCompat.startForegroundService(getContext(), i);
            }
            JSObject r = new JSObject();
            r.put("running", !HdUploadService.ACTION_STOP.equals(action));
            call.resolve(r);
        } catch (Exception e) {
            // e.g. Android 12+ refuses to start it while the app is in the background
            JSObject r = new JSObject();
            r.put("running", false);
            r.put("error", e.getClass().getSimpleName());
            call.resolve(r);
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        send(HdUploadService.ACTION_START, call);
    }

    @PluginMethod
    public void update(PluginCall call) {
        send(HdUploadService.ACTION_UPDATE, call);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        send(HdUploadService.ACTION_STOP, call);
    }

    @PluginMethod
    public void state(PluginCall call) {
        JSObject r = new JSObject();
        r.put("running", HdUploadService.isRunning());
        call.resolve(r);
    }
}
