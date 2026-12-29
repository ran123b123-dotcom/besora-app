package com.ran.besora;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bridge between the web app and the home-screen widget (same JSON as iOS). */
@CapacitorPlugin(name = "BesoraWidget")
public class BesoraWidgetPlugin extends Plugin {
    static final String PREFS = "besora_widget";
    static final String KEY = "besora.widget";

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data");
        if (data == null || data.length() > 64000) { call.reject("missing data"); return; }
        prefs(getContext()).edit().putString(KEY, data).apply();
        BesoraWidgetProvider.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void read(PluginCall call) {
        JSObject r = new JSObject();
        String data = prefs(getContext()).getString(KEY, null);
        if (data != null) r.put("data", data);
        call.resolve(r);
    }
}
