package com.ran.besora;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StrikethroughSpan;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Home-screen widget: today's message or the goals list, switched by a button on the widget. */
public class BesoraWidgetProvider extends AppWidgetProvider {
    static final String ACTION_MODE = "com.ran.besora.widget.MODE";
    static final String ACTION_GOAL = "com.ran.besora.widget.GOAL";
    static final String ACTION_MIDNIGHT = "com.ran.besora.widget.MIDNIGHT";
    static final String MODE_KEY = "besora.widget.mode";
    static final int[] ROWS = {R.id.bw_g0, R.id.bw_g1, R.id.bw_g2, R.id.bw_g3};
    static final int[] CHECKS = {R.id.bw_c0, R.id.bw_c1, R.id.bw_c2, R.id.bw_c3};
    static final int[] TEXTS = {R.id.bw_t0, R.id.bw_t1, R.id.bw_t2, R.id.bw_t3};

    static String day(Date d) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(d);
    }

    static JSONObject load(Context c) {
        try {
            String s = BesoraWidgetPlugin.prefs(c).getString(BesoraWidgetPlugin.KEY, null);
            return s == null ? null : new JSONObject(s);
        } catch (Exception e) { return null; }
    }

    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, BesoraWidgetProvider.class));
        for (int id : ids) draw(c, m, id);
        scheduleMidnight(c);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id);
        scheduleMidnight(c);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        String a = i.getAction();
        if (ACTION_MODE.equals(a)) {
            SharedPreferences p = BesoraWidgetPlugin.prefs(c);
            String mode = "goals".equals(p.getString(MODE_KEY, "line")) ? "line" : "goals";
            p.edit().putString(MODE_KEY, mode).apply();
            refreshAll(c);
        } else if (ACTION_GOAL.equals(a)) {
            toggleGoal(c, i.getStringExtra("id"));
            refreshAll(c);
        } else if (ACTION_MIDNIGHT.equals(a) || Intent.ACTION_DATE_CHANGED.equals(a)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a)) {
            refreshAll(c);
        }
    }

    static void toggleGoal(Context c, String id) {
        JSONObject p = load(c);
        if (p == null || id == null) return;
        try {
            String today = day(new Date());
            boolean sameDay = today.equals(p.optString("goalsDay"));
            JSONArray g = p.optJSONArray("goals");
            if (g == null) return;
            for (int n = 0; n < g.length(); n++) {
                JSONObject o = g.getJSONObject(n);
                boolean done = sameDay && o.optBoolean("done");
                if (id.equals(o.optString("id"))) done = !done;
                o.put("done", done);
            }
            p.put("goalsDay", today);
            p.put("rev", (double) System.currentTimeMillis());
            BesoraWidgetPlugin.prefs(c).edit().putString(BesoraWidgetPlugin.KEY, p.toString()).apply();
        } catch (Exception ignored) { }
    }

    static PendingIntent broadcast(Context c, String action, int code, String id) {
        Intent i = new Intent(c, BesoraWidgetProvider.class).setAction(action);
        if (id != null) i.putExtra("id", id);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void draw(Context c, AppWidgetManager m, int widgetId) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.besora_widget);
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (open != null) {
            v.setOnClickPendingIntent(R.id.bw_root, PendingIntent.getActivity(c, 0, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        v.setOnClickPendingIntent(R.id.bw_mode, broadcast(c, ACTION_MODE, 1, null));

        JSONObject p = load(c);
        if (p == null) {
            v.setTextViewText(R.id.bw_title, "✦ BESORA");
            v.setViewVisibility(R.id.bw_mode, View.GONE);
            v.setViewVisibility(R.id.bw_goals, View.GONE);
            v.setTextViewText(R.id.bw_line, "");
            m.updateAppWidget(widgetId, v);
            return;
        }
        JSONObject L = p.optJSONObject("labels");
        if (L == null) L = new JSONObject();
        boolean rtl = "rtl".equals(p.optString("dir"));
        v.setInt(R.id.bw_root, "setLayoutDirection", rtl ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        boolean goalsMode = "goals".equals(BesoraWidgetPlugin.prefs(c).getString(MODE_KEY, "line"));
        String today = day(new Date());

        if (!goalsMode) {
            v.setTextViewText(R.id.bw_title, p.optString("glyph") + " " + p.optString("sign") + " · " + L.optString("today"));
            v.setTextViewText(R.id.bw_mode, "⇄ " + L.optString("toGoals"));
            String line = "";
            JSONArray lines = p.optJSONArray("lines");
            if (lines != null) {
                for (int n = 0; n < lines.length(); n++) {
                    JSONObject o = lines.optJSONObject(n);
                    if (o == null) continue;
                    line = o.optString("t");
                    if (today.equals(o.optString("d"))) break;
                }
            }
            v.setTextViewText(R.id.bw_line, line);
            v.setViewVisibility(R.id.bw_line, View.VISIBLE);
            v.setViewVisibility(R.id.bw_goals, View.GONE);
        } else {
            v.setTextViewText(R.id.bw_title, L.optString("goals"));
            v.setTextViewText(R.id.bw_mode, "⇄ " + L.optString("toLine"));
            v.setViewVisibility(R.id.bw_line, View.GONE);
            v.setViewVisibility(R.id.bw_goals, View.VISIBLE);
            JSONArray g = p.optJSONArray("goals");
            int total = g == null ? 0 : g.length(), done = 0;
            boolean sameDay = today.equals(p.optString("goalsDay"));
            for (int n = 0; n < total; n++) {
                JSONObject o = g.optJSONObject(n);
                if (o != null && sameDay && o.optBoolean("done")) done++;
            }
            for (int r = 0; r < ROWS.length; r++) {
                JSONObject o = r < total ? g.optJSONObject(r) : null;
                if (o == null) { v.setViewVisibility(ROWS[r], View.GONE); continue; }
                boolean d = sameDay && o.optBoolean("done");
                v.setViewVisibility(ROWS[r], View.VISIBLE);
                SpannableString t = new SpannableString(o.optString("t"));
                if (d) t.setSpan(new StrikethroughSpan(), 0, t.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                v.setTextViewText(TEXTS[r], t);
                v.setTextColor(TEXTS[r], d ? 0xFFD9BFCB : 0xFFFFF7EF);
                v.setImageViewResource(CHECKS[r], d ? R.drawable.bw_check_on : R.drawable.bw_check_off);
                v.setOnClickPendingIntent(ROWS[r], broadcast(c, ACTION_GOAL, 100 + r, o.optString("id")));
            }
            String foot = total == 0 ? L.optString("empty")
                    : L.optString("of").replace("{d}", String.valueOf(done)).replace("{n}", String.valueOf(total))
                      + (total > ROWS.length ? "  " + L.optString("more").replace("{n}", String.valueOf(total - ROWS.length)) : "");
            v.setTextViewText(R.id.bw_foot, foot);
        }
        m.updateAppWidget(widgetId, v);
    }

    /** Wake shortly after midnight so the line and the checkmarks roll over without opening the app. */
    static void scheduleMidnight(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Calendar next = Calendar.getInstance();
        next.add(Calendar.DAY_OF_YEAR, 1);
        next.set(Calendar.HOUR_OF_DAY, 0);
        next.set(Calendar.MINUTE, 1);
        next.set(Calendar.SECOND, 0);
        am.set(AlarmManager.RTC, next.getTimeInMillis(), broadcast(c, ACTION_MIDNIGHT, 2, null));
    }
}
