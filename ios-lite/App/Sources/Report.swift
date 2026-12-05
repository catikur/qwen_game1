import CapitalForgeLiteKit
import Foundation
import UIKit

/// Sorun bildir (Tur 88): oyuncunun e-posta uygulaması hazır bir iletiyle
/// açılıyor. İçinde sürüm, cihaz, dil, hesap kimliğinin ilk 8 hanesi ve Lite
/// modelinin izi; Conforcus hesabı bu kimlikle buluyor (silme isteğindeki
/// gibi, `ios-lite/README.md`). Uygulama bir şey göndermiyor: ileti
/// oyuncunun kendi e-posta uygulamasından, oyuncu gönderirse gidiyor.
/// Web ve Android'de aynı ileti `apps/lite-web/src/report.ts`'de.
enum ProblemReport {
    static let email = "info@conforcus.com"

    /// İletinin gövdesi: önce oyuncunun yazacağı yer, sonra bilgiler.
    static func body(version: String, build: String, device: String, account: String?) -> String {
        let id = account.map { String($0.prefix(8)) } ?? L10n.t("report.noAccount")
        return [
            L10n.t("report.prompt"),
            "",
            "",
            "—",
            "CapitalForge Lite \(version) (\(build)) · \(device)",
            "\(L10n.t("report.lang")): \(L10n.lang.rawValue) · \(L10n.t("report.account")): \(id) · Model: \(LiteLeague.modelId)",
        ].joined(separator: "\n")
    }

    /// `mailto:` adresi; konu ve gövde yüzde kodlu.
    static func url(account: String?) -> URL {
        let info = Bundle.main.infoDictionary ?? [:]
        let version = info["CFBundleShortVersionString"] as? String ?? "?"
        let build = info["CFBundleVersion"] as? String ?? "?"
        let device = "\(UIDevice.current.model) · \(UIDevice.current.systemName) \(UIDevice.current.systemVersion)"
        var components = URLComponents()
        components.scheme = "mailto"
        components.path = email
        components.queryItems = [
            URLQueryItem(name: "subject", value: L10n.t("report.subject")),
            URLQueryItem(name: "body", value: body(version: version, build: build, device: device, account: account)),
        ]
        return components.url!
    }
}
