import Foundation
import Observation
import SwiftUI

/// Dil seçimi: cihaz dili ya da elle.
enum LanguageChoice: String, CaseIterable, Identifiable {
    case system, tr, en, de
    var id: String { rawValue }

    var lang: Lang {
        switch self {
        case .system: Lang.current
        case .tr: .tr
        case .en: .en
        case .de: .de
        }
    }
}

/// Görünüm: cihazın açık/koyu moduna uy ya da gündüz/gece zorla.
enum AppearanceChoice: String, CaseIterable, Identifiable {
    case system, day, night
    var id: String { rawValue }

    /// `nil`: cihaz neyse o.
    var scheme: ColorScheme? {
        switch self {
        case .system: nil
        case .day: .light
        case .night: .dark
        }
    }
}

/// Tur 83: yazı boyu. `system` cihazın Dynamic Type ayarını izliyor (düzen
/// bozulmasın diye erişilebilirlik boylarında sınırlı); öbürleri onu eziyor.
enum TextSizeChoice: String, CaseIterable, Identifiable {
    case system, normal, large, larger
    var id: String { rawValue }

    var range: ClosedRange<DynamicTypeSize> {
        switch self {
        case .system: .xSmall ... .xxxLarge
        case .normal: .large ... .large
        case .large: .xxLarge ... .xxLarge
        case .larger: .xxxLarge ... .xxxLarge
        }
    }
}

/// Tur 83: renk körlüğüne uygun palet (zincir renkleri, iyi ve kötü).
enum PaletteChoice: String, CaseIterable, Identifiable {
    case standard, colorblind
    var id: String { rawValue }
}

/// Tur 83: hareket. `system`: cihazın "Hareketi azalt" ayarı.
enum MotionChoice: String, CaseIterable, Identifiable {
    case system, reduce
    var id: String { rawValue }
}

/// Tur 83: ses düzeyi (ses açıkken).
enum VolumeChoice: String, CaseIterable, Identifiable {
    case low, medium, high
    var id: String { rawValue }

    var level: Float {
        switch self {
        case .low: 0.3
        case .medium: 0.6
        case .high: 1
        }
    }
}

/// Oyuncu tercihleri. UserDefaults'ta tutuluyor; senaryo modunda (CI kareleri)
/// hiçbir şey okunmuyor ve yazılmıyor.
@MainActor
@Observable
final class AppSettings {
    var language: LanguageChoice {
        didSet {
            L10n.lang = language.lang
            write(language.rawValue, "language")
        }
    }
    var appearance: AppearanceChoice { didSet { write(appearance.rawValue, "appearance") } }
    var sound: Bool { didSet { write(sound, "sound") } }
    var haptics: Bool { didSet { write(haptics, "haptics") } }
    var notifications: Bool { didSet { write(notifications, "notifications") } }
    /// Bildirim izni oyunda bir kez önerildi mi. Bir daha sorulmuyor; Ayarlar'dan açılıyor.
    var notificationsOffered: Bool { didSet { write(notificationsOffered, "notificationsOffered") } }
    /// iOS izni reddettiyse: anahtar açılamıyor, Ayarlar'a yönlendiriyoruz.
    var notificationsDenied = false
    // Tur 83: erişilebilirlik.
    var textSize: TextSizeChoice { didSet { write(textSize.rawValue, "textSize") } }
    var palette: PaletteChoice {
        didSet {
            Theme.colorBlind = palette == .colorblind
            write(palette.rawValue, "palette")
        }
    }
    var motion: MotionChoice { didSet { write(motion.rawValue, "motion") } }
    var volume: VolumeChoice { didSet { write(volume.rawValue, "volume") } }

    private let defaults: UserDefaults?

    init(ephemeral: Bool) {
        defaults = ephemeral ? nil : UserDefaults.standard
        let stored = defaults
        language = LanguageChoice(rawValue: stored?.string(forKey: "language") ?? "") ?? .system
        appearance = AppearanceChoice(rawValue: stored?.string(forKey: "appearance") ?? "") ?? .system
        // Senaryo modunda da varsayılan görünsün; çalmayı GameStore senaryoda zaten kesiyor.
        sound = stored?.object(forKey: "sound") as? Bool ?? true
        haptics = stored?.object(forKey: "haptics") as? Bool ?? true
        notifications = stored?.object(forKey: "notifications") as? Bool ?? false
        notificationsOffered = stored?.object(forKey: "notificationsOffered") as? Bool ?? false
        // CI kareleri: `-liteTextSize larger`, `-litePalette colorblind`, `-liteMotion reduce`.
        let arguments = ProcessInfo.processInfo.arguments
        func argument(_ name: String) -> String? {
            guard let index = arguments.firstIndex(of: name), index + 1 < arguments.count else { return nil }
            return arguments[index + 1]
        }
        textSize = TextSizeChoice(rawValue: argument("-liteTextSize") ?? stored?.string(forKey: "textSize") ?? "") ?? .system
        palette = PaletteChoice(rawValue: argument("-litePalette") ?? stored?.string(forKey: "palette") ?? "") ?? .standard
        motion = MotionChoice(rawValue: argument("-liteMotion") ?? stored?.string(forKey: "motion") ?? "") ?? .system
        volume = VolumeChoice(rawValue: stored?.string(forKey: "volume") ?? "") ?? .high
        Theme.colorBlind = palette == .colorblind
        L10n.lang = language.lang
    }

    private func write(_ value: Any, _ key: String) {
        defaults?.set(value, forKey: key)
    }
}
