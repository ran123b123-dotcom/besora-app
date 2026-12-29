import WidgetKit
import SwiftUI
import AppIntents

// MARK: - Shared data (written by the app through BesoraWidgetPlugin)

let appGroup = "group.com.ran.besora"
let dataKey = "besora.widget"
let modeKey = "besora.widget.mode"

struct WLine: Codable { var d: String; var t: String }
struct WGoal: Codable { var id: String; var t: String; var done: Bool }
struct WLabels: Codable {
    var goals: String; var toGoals: String; var toLine: String
    var today: String; var of: String; var more: String; var empty: String
}
struct WPayload: Codable {
    var v: Int
    var rev: Double
    var lang: String
    var dir: String
    var sign: String
    var glyph: String
    var lines: [WLine]
    var goalsDay: String
    var goals: [WGoal]
    var labels: WLabels
}

enum Store {
    static var ud: UserDefaults? { UserDefaults(suiteName: appGroup) }

    static func load() -> WPayload? {
        guard let s = ud?.string(forKey: dataKey), let d = s.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(WPayload.self, from: d)
    }

    static func save(_ p: WPayload) {
        guard let d = try? JSONEncoder().encode(p), let s = String(data: d, encoding: .utf8) else { return }
        ud?.set(s, forKey: dataKey)
    }

    static var mode: String { ud?.string(forKey: modeKey) == "goals" ? "goals" : "line" }

    static func dayString(_ date: Date) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = .current
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }

    /// A checkmark belongs to one day: on a new day the goals stay and the checks clear.
    static func goals(_ p: WPayload, on date: Date) -> [WGoal] {
        if p.goalsDay == dayString(date) { return p.goals }
        return p.goals.map { WGoal(id: $0.id, t: $0.t, done: false) }
    }

    static func line(_ p: WPayload, on date: Date) -> String {
        let day = dayString(date)
        return p.lines.first(where: { $0.d == day })?.t ?? p.lines.last?.t ?? ""
    }
}

// MARK: - Buttons (iOS 17 interactive widgets)

struct ToggleModeIntent: AppIntent {
    static var title: LocalizedStringResource = "BESORA"
    static var isDiscoverable: Bool = false

    func perform() async throws -> some IntentResult {
        Store.ud?.set(Store.mode == "goals" ? "line" : "goals", forKey: modeKey)
        return .result()
    }
}

struct ToggleGoalIntent: AppIntent {
    static var title: LocalizedStringResource = "BESORA"
    static var isDiscoverable: Bool = false

    @Parameter(title: "id") var goalId: String

    init() {}
    init(goalId: String) { self.goalId = goalId }

    func perform() async throws -> some IntentResult {
        guard var p = Store.load() else { return .result() }
        let now = Date()
        p.goals = Store.goals(p, on: now)
        p.goalsDay = Store.dayString(now)
        if let i = p.goals.firstIndex(where: { $0.id == goalId }) { p.goals[i].done.toggle() }
        p.rev = now.timeIntervalSince1970 * 1000
        Store.save(p)
        return .result()
    }
}

// MARK: - Timeline: a new entry every midnight, so the line changes without opening the app

struct Entry: TimelineEntry {
    let date: Date
    let payload: WPayload?
    let mode: String
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), payload: Store.load(), mode: "line") }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(Entry(date: Date(), payload: Store.load(), mode: Store.mode))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let p = Store.load(), mode = Store.mode, cal = Calendar.current
        var entries = [Entry(date: Date(), payload: p, mode: mode)]
        var day = cal.startOfDay(for: Date())
        for _ in 0..<7 {
            day = cal.date(byAdding: .day, value: 1, to: day)!
            entries.append(Entry(date: day, payload: p, mode: mode))
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

// MARK: - Look

extension Color {
    static let bPlum = Color(red: 0x2E / 255, green: 0x14 / 255, blue: 0x50 / 255)
    static let bWine = Color(red: 0x4A / 255, green: 0x10 / 255, blue: 0x2E / 255)
    static let bGold = Color(red: 0xE9 / 255, green: 0xC4 / 255, blue: 0x6A / 255)
    static let bCream = Color(red: 0xFF / 255, green: 0xF7 / 255, blue: 0xEF / 255)
    static let bMist = Color(red: 0xD9 / 255, green: 0xBF / 255, blue: 0xCB / 255)
    static let bDeep = Color(red: 0x2A / 255, green: 0x0A / 255, blue: 0x24 / 255)
}

func fill(_ s: String, _ vals: [String: Int]) -> String {
    var out = s
    for (k, v) in vals { out = out.replacingOccurrences(of: "{\(k)}", with: String(v)) }
    return out
}

struct ModeButton: View {
    let title: String
    var body: some View {
        Button(intent: ToggleModeIntent()) {
            Text("⇄ " + title)
                .font(.system(size: 12, weight: .semibold))
                .foregroundColor(.bGold)
                .padding(.horizontal, 9).padding(.vertical, 4)
                .background(Capsule().stroke(Color.bGold.opacity(0.55), lineWidth: 1))
        }
        .buttonStyle(.plain)
    }
}

struct GoalRow: View {
    let goal: WGoal
    var body: some View {
        Button(intent: ToggleGoalIntent(goalId: goal.id)) {
            HStack(spacing: 8) {
                ZStack {
                    Circle().stroke(Color.bGold, lineWidth: 1.6).frame(width: 18, height: 18)
                    if goal.done {
                        Circle().fill(Color.bGold).frame(width: 18, height: 18)
                        Image(systemName: "checkmark").font(.system(size: 9, weight: .black)).foregroundColor(.bDeep)
                    }
                }
                Text(goal.t)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundColor(goal.done ? .bMist : .bCream)
                    .strikethrough(goal.done, color: .bMist)
                    .lineLimit(1)
                Spacer(minLength: 0)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

struct BesoraWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: Entry

    var body: some View {
        Group {
            if let p = entry.payload {
                if entry.mode == "goals" { goalsView(p) } else { lineView(p) }
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    Text("✦ BESORA").font(.system(size: 13, weight: .semibold)).foregroundColor(.bGold)
                    Spacer(minLength: 0)
                }
            }
        }
        .environment(\.layoutDirection, entry.payload?.dir == "rtl" ? .rightToLeft : .leftToRight)
        .containerBackground(for: .widget) {
            LinearGradient(colors: [.bPlum, .bWine], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }

    func lineView(_ p: WPayload) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(p.glyph + " " + p.sign + (family == .systemSmall ? "" : " · " + p.labels.today))
                    .font(.system(size: 12, weight: .semibold)).foregroundColor(.bGold).lineLimit(1)
                Spacer(minLength: 4)
                if family != .systemSmall { ModeButton(title: p.labels.toGoals) }
            }
            Spacer(minLength: 0)
            Text(Store.line(p, on: entry.date))
                .font(.system(size: family == .systemSmall ? 16 : 19, weight: .semibold, design: .serif))
                .foregroundColor(.bCream)
                .minimumScaleFactor(0.6)
                .lineLimit(family == .systemSmall ? 5 : 4)
                .frame(maxWidth: .infinity, alignment: .leading)
            Spacer(minLength: 0)
            if family == .systemSmall { ModeButton(title: p.labels.toGoals) }
        }
    }

    func goalsView(_ p: WPayload) -> some View {
        let goals = Store.goals(p, on: entry.date)
        let max = family == .systemSmall ? 3 : 4
        let done = goals.filter { $0.done }.count
        return VStack(alignment: .leading, spacing: 7) {
            HStack {
                Text(p.labels.goals).font(.system(size: 12, weight: .semibold)).foregroundColor(.bGold).lineLimit(1)
                Spacer(minLength: 4)
                ModeButton(title: p.labels.toLine)
            }
            if goals.isEmpty {
                Spacer(minLength: 0)
                Text(p.labels.empty).font(.system(size: 13)).foregroundColor(.bMist).lineLimit(3)
                Spacer(minLength: 0)
            } else {
                ForEach(goals.prefix(max), id: \.id) { GoalRow(goal: $0) }
                Spacer(minLength: 0)
                HStack {
                    Text(fill(p.labels.of, ["d": done, "n": goals.count]) + " · " + p.labels.today)
                        .font(.system(size: 11)).foregroundColor(.bMist)
                    Spacer(minLength: 4)
                    if goals.count > max {
                        Text(fill(p.labels.more, ["n": goals.count - max])).font(.system(size: 11)).foregroundColor(.bMist)
                    }
                }
            }
        }
    }
}

// MARK: - Gallery name, in the phone's language

func galleryText() -> (String, String) {
    let lang = String((Locale.preferredLanguages.first ?? "en").prefix(2))
    switch lang {
    case "he", "iw": return ("BESORA", "המשפט של היום והיעדים שלך. מחליפים בלחיצה.")
    case "ru": return ("BESORA", "Послание дня и ваши цели. Переключение одним нажатием.")
    case "ar": return ("BESORA", "رسالة اليوم وأهدافك. التبديل بلمسة.")
    case "es": return ("BESORA", "El mensaje del día y tus metas. Cambia con un toque.")
    case "fr": return ("BESORA", "Le message du jour et tes objectifs. Change d'un geste.")
    default: return ("BESORA", "Today's message and your goals. Switch with one tap.")
    }
}

struct BesoraWidget: Widget {
    var body: some WidgetConfiguration {
        let t = galleryText()
        return StaticConfiguration(kind: "BesoraWidget", provider: Provider()) { entry in
            BesoraWidgetView(entry: entry)
        }
        .configurationDisplayName(t.0)
        .description(t.1)
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct BesoraWidgetBundle: WidgetBundle {
    var body: some Widget { BesoraWidget() }
}
