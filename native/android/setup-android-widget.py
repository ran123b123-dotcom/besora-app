#!/usr/bin/env python3
"""Adds the BESORA home-screen widget to the Capacitor Android project.
Run from the project root after `npx cap sync android`:
    python3 native/android/setup-android-widget.py
Safe to run more than once."""
import os, re, shutil, sys

ROOT = os.getcwd()
SRC = os.path.join(ROOT, "native", "android")
APP = os.path.join(ROOT, "android", "app", "src", "main")
PKG = os.path.join(APP, "java", "com", "ran", "besora")
if not os.path.isdir(PKG):
    sys.exit("android/app/src/main/java/com/ran/besora not found. Run `npx cap add android` / `npx cap sync android` first.")

for f in os.listdir(os.path.join(SRC, "java")):
    shutil.copy(os.path.join(SRC, "java", f), os.path.join(PKG, f))
for d, _, files in os.walk(os.path.join(SRC, "res")):
    rel = os.path.relpath(d, os.path.join(SRC, "res"))
    os.makedirs(os.path.join(APP, "res", rel), exist_ok=True)
    for f in files:
        shutil.copy(os.path.join(d, f), os.path.join(APP, "res", rel, f))

# MainActivity registers the local plugin before the bridge starts
ma = os.path.join(PKG, "MainActivity.java")
s = open(ma, encoding="utf-8").read()
if "BesoraWidgetPlugin" not in s:
    if re.search(r"class MainActivity extends BridgeActivity\s*\{\s*\}", s):
        s = re.sub(r"class MainActivity extends BridgeActivity\s*\{\s*\}",
                   "class MainActivity extends BridgeActivity {\n"
                   "    @Override\n"
                   "    public void onCreate(android.os.Bundle savedInstanceState) {\n"
                   "        registerPlugin(BesoraWidgetPlugin.class);\n"
                   "        super.onCreate(savedInstanceState);\n"
                   "    }\n"
                   "}", s)
    elif "super.onCreate(" in s:
        s = s.replace("super.onCreate(", "registerPlugin(BesoraWidgetPlugin.class);\n        super.onCreate(", 1)
    else:
        sys.exit("MainActivity.java has an unexpected shape; add registerPlugin(BesoraWidgetPlugin.class) before super.onCreate by hand.")
    open(ma, "w", encoding="utf-8").write(s)

# the widget receiver in the manifest
mf = os.path.join(APP, "AndroidManifest.xml")
m = open(mf, encoding="utf-8").read()
if "BesoraWidgetProvider" not in m:
    receiver = """
        <receiver
            android:name=".BesoraWidgetProvider"
            android:label="@string/app_name"
            android:exported="false">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="android.intent.action.DATE_CHANGED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/besora_widget_info" />
        </receiver>
    </application>"""
    m = m.replace("</application>", receiver, 1)
    open(mf, "w", encoding="utf-8").write(m)

print("OK: Android widget added (BesoraWidgetProvider + BesoraWidgetPlugin).")
