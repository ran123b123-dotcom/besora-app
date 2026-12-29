import UIKit
import Capacitor

/// Registers the app's own (local) plugins. Main.storyboard points at this class.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(BesoraWidgetPlugin())
    }
}
