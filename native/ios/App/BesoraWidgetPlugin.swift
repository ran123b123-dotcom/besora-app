import Foundation
import Capacitor
import WidgetKit

/// Bridge between the web app and the home-screen widget.
/// The app writes one JSON string into the shared App Group; the widget reads it,
/// and may write it back after a goal is ticked on the home screen.
@objc(BesoraWidgetPlugin)
public class BesoraWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BesoraWidgetPlugin"
    public let jsName = "BesoraWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)
    ]

    static let group = "group.com.ran.besora"
    static let key = "besora.widget"

    private var store: UserDefaults? { UserDefaults(suiteName: BesoraWidgetPlugin.group) }

    @objc func update(_ call: CAPPluginCall) {
        guard let data = call.getString("data"), data.utf8.count < 64_000 else {
            call.reject("missing data")
            return
        }
        guard let store = store else {
            call.reject("app group unavailable")
            return
        }
        store.set(data, forKey: BesoraWidgetPlugin.key)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func read(_ call: CAPPluginCall) {
        if let data = store?.string(forKey: BesoraWidgetPlugin.key) {
            call.resolve(["data": data])
        } else {
            call.resolve()
        }
    }
}
