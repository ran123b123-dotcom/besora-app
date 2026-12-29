#!/usr/bin/env python3
"""Settings the generated native projects need, applied after `npx cap sync`.
    python3 native/setup-native.py ios|android
Safe to run more than once.

Environment (Codemagic):
  APP_VERSION          e.g. 1.3           (default 1.3)
  BUILD_NUMBER         set by Codemagic   (default 1)
  ADMOB_APP_ID_IOS     ca-app-pub-...~... (default: Google's public test app id)
  ADMOB_APP_ID_ANDROID ca-app-pub-...~... (default: Google's public test app id)
  BESORA_ADS           "1" to add the AdMob/tracking keys (default off: 1.3 ships without ads,
                       without the AdMob plugin and without NSUserTrackingUsageDescription)
The AdMob SDK closes the app at launch without an app id, so with ads on a test id is always written."""
import os, re, sys, plistlib

ROOT = os.getcwd()
VERSION = os.environ.get("APP_VERSION", "1.3")
BUILD = os.environ.get("BUILD_NUMBER", "1")
ADS = os.environ.get("BESORA_ADS") == "1"
TEST_IOS = "ca-app-pub-3940256099942544~1458002511"
TEST_ANDROID = "ca-app-pub-3940256099942544~3347511713"


def ios():
    path = os.path.join(ROOT, "ios", "App", "App", "Info.plist")
    with open(path, "rb") as f:
        p = plistlib.load(f)
    ad_keys = ("GADApplicationIdentifier", "NSUserTrackingUsageDescription", "GADIsAdManagerApp", "SKAdNetworkItems")
    if ADS:
        p["GADApplicationIdentifier"] = os.environ.get("ADMOB_APP_ID_IOS") or TEST_IOS
        p["NSUserTrackingUsageDescription"] = (
            "BESORA shows a few ads in the free version. Allowing tracking makes them more relevant. "
            "Your name, sign, chat and goals are never shared.")
        nets = p.get("SKAdNetworkItems", [])
        if not any(n.get("SKAdNetworkIdentifier") == "cstr6suwn9.skadnetwork" for n in nets):
            nets.append({"SKAdNetworkIdentifier": "cstr6suwn9.skadnetwork"})
        p["SKAdNetworkItems"] = nets
        p["GADIsAdManagerApp"] = True
    else:
        for k in ad_keys:
            p.pop(k, None)
    p["ITSAppUsesNonExemptEncryption"] = False
    p["CFBundleShortVersionString"] = "$(MARKETING_VERSION)"
    p["CFBundleVersion"] = "$(CURRENT_PROJECT_VERSION)"
    with open(path, "wb") as f:
        plistlib.dump(p, f)
    pbx = os.path.join(ROOT, "ios", "App", "App.xcodeproj", "project.pbxproj")
    s = open(pbx, encoding="utf-8").read()
    s = re.sub(r"MARKETING_VERSION = [^;]+;", "MARKETING_VERSION = %s;" % VERSION, s)
    s = re.sub(r"CURRENT_PROJECT_VERSION = [^;]+;", "CURRENT_PROJECT_VERSION = %s;" % BUILD, s)
    # iPhone only, as in 1.0
    s = s.replace('TARGETED_DEVICE_FAMILY = "1,2";', "TARGETED_DEVICE_FAMILY = 1;")
    open(pbx, "w", encoding="utf-8").write(s)
    print("iOS: version %s (%s), ads %s" % (VERSION, BUILD, "on" if ADS else "off"))


def android():
    mf = os.path.join(ROOT, "android", "app", "src", "main", "AndroidManifest.xml")
    m = open(mf, encoding="utf-8").read()
    app_id = os.environ.get("ADMOB_APP_ID_ANDROID") or TEST_ANDROID
    if not ADS:
        m = re.sub(r'\s*<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID"[^>]*/>', "", m)
    tag = '<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="%s"/>' % app_id
    if not ADS:
        pass
    elif "com.google.android.gms.ads.APPLICATION_ID" in m:
        m = re.sub(r'<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID"[^>]*/>', tag, m)
    else:
        m = m.replace("</application>", "    " + tag + "\n    </application>", 1)
    open(mf, "w", encoding="utf-8").write(m)
    vg = os.path.join(ROOT, "android", "variables.gradle")
    v = open(vg, encoding="utf-8").read()
    v = re.sub(r"minSdkVersion = \d+", "minSdkVersion = 24", v)
    v = re.sub(r"targetSdkVersion = \d+", "targetSdkVersion = 36", v)
    v = re.sub(r"compileSdkVersion = \d+", "compileSdkVersion = 36", v)
    open(vg, "w", encoding="utf-8").write(v)
    gp = os.path.join(ROOT, "android", "gradle.properties")
    gps = open(gp, encoding="utf-8").read()
    if "suppressUnsupportedCompileSdk" not in gps:
        open(gp, "a", encoding="utf-8").write("\nandroid.suppressUnsupportedCompileSdk=36\n")
    gr = os.path.join(ROOT, "android", "app", "build.gradle")
    g = open(gr, encoding="utf-8").read()
    # Release signing from Codemagic's android_signing (CM_KEYSTORE_*); without it the build stays unsigned.
    if "besoraRelease" not in g:
        g = g.replace("    buildTypes {", """    signingConfigs {
        besoraRelease {
            if (System.getenv("CM_KEYSTORE_PATH")) {
                storeFile file(System.getenv("CM_KEYSTORE_PATH"))
                storePassword System.getenv("CM_KEYSTORE_PASSWORD")
                keyAlias System.getenv("CM_KEY_ALIAS")
                keyPassword System.getenv("CM_KEY_PASSWORD")
            }
        }
    }
    buildTypes {""", 1)
        g = re.sub(r"(release \{\s*\n)", r"\1            signingConfig signingConfigs.besoraRelease\n", g, count=1)
    g = re.sub(r"versionCode \d+", "versionCode %s" % BUILD, g)
    g = re.sub(r'versionName "[^"]*"', 'versionName "%s"' % VERSION, g)
    open(gr, "w", encoding="utf-8").write(g)
    print("Android: version %s (%s), AdMob app id set" % (VERSION, BUILD))


if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else ""
    if which == "ios":
        ios()
    elif which == "android":
        android()
    else:
        sys.exit("usage: setup-native.py ios|android")
