import Foundation

/// Para ve süre biçimi. Türkçede B (bin), M, Mr (milyar), Tn (trilyon), Ka
/// (katrilyon); İngilizcede K, M, B, T, Qa; Almancada Tsd., Mio., Mrd., Bio.,
/// Brd. (ana oyunla aynı). Ondalık ayırıcı dile göre.
enum Format {
    private static let trUnits: [(Double, String)] = [(1e18, "Kn"), (1e15, "Ka"), (1e12, "Tn"), (1e9, "Mr"), (1e6, "M"), (1e3, "B")]
    private static let enUnits: [(Double, String)] = [(1e18, "Qi"), (1e15, "Qa"), (1e12, "T"), (1e9, "B"), (1e6, "M"), (1e3, "K")]
    private static let deUnits: [(Double, String)] = [(1e18, "Trio."), (1e15, "Brd."), (1e12, "Bio."), (1e9, "Mrd."), (1e6, "Mio."), (1e3, "Tsd.")]

    static func number(_ value: Double) -> String {
        let units = switch L10n.lang {
        case .tr: trUnits
        case .en: enUnits
        case .de: deUnits
        }
        let sign = value < 0 ? "-" : ""
        let v = abs(value)
        for (scale, suffix) in units where v >= scale {
            return sign + decimal(v / scale, digits: v / scale >= 100 ? 1 : 2) + " " + suffix
        }
        if v >= 100 { return sign + decimal(v, digits: 0) }
        return sign + decimal(v, digits: v >= 10 ? 1 : 2)
    }

    static func money(_ value: Double) -> String {
        L10n.lang == .en ? "₺\(number(value))" : "\(number(value)) ₺"
    }

    static func percent(_ fraction: Double) -> String {
        decimal(fraction * 100, digits: 0)
    }

    static func duration(_ seconds: Double) -> String {
        let s = Int(max(0, seconds).rounded())
        let h = s / 3600
        let m = (s % 3600) / 60
        let sec = s % 60
        // Sıfır alt birim yazılmıyor: "2 dk 0 sn" değil "2 dk".
        if L10n.lang == .tr {
            if h > 0 { return m > 0 ? "\(h) sa \(m) dk" : "\(h) sa" }
            if m > 0 { return sec > 0 ? "\(m) dk \(sec) sn" : "\(m) dk" }
            return "\(sec) sn"
        }
        if L10n.lang == .de {
            if h > 0 { return m > 0 ? "\(h) Std. \(m) Min." : "\(h) Std." }
            if m > 0 { return sec > 0 ? "\(m) Min. \(sec) Sek." : "\(m) Min." }
            return "\(sec) Sek."
        }
        if h > 0 { return m > 0 ? "\(h)h \(m)m" : "\(h)h" }
        if m > 0 { return sec > 0 ? "\(m)m \(sec)s" : "\(m)m" }
        return "\(sec)s"
    }

    private static func decimal(_ value: Double, digits: Int) -> String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .decimal
        formatter.locale = L10n.lang.locale
        formatter.minimumFractionDigits = digits
        formatter.maximumFractionDigits = digits
        return formatter.string(from: NSNumber(value: value)) ?? String(value)
    }
}
