import Foundation
import Security

/// 苹果的「钥匙串」：存登录令牌。
///
/// 为什么不用网页的 localStorage：
///   localStorage 挂在网页的存储区里，App 被覆盖安装、或者系统清理缓存时会没。
///   钥匙串是系统级的，卸载重装都还在（除非用户在设置里抹掉）。
enum Keychain {
    private static let service = "com.friend.youji"
    private static let account = "authToken"

    private static var baseQuery: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
    }

    static func save(_ token: String) {
        SecItemDelete(baseQuery as CFDictionary)
        var add = baseQuery
        add[kSecValueData as String] = Data(token.utf8)
        // 第一次解锁后可用：App 在后台被唤醒时也能读到
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(add as CFDictionary, nil)
    }

    static func load() -> String? {
        var query = baseQuery
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne

        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data,
              let text = String(data: data, encoding: .utf8),
              !text.isEmpty
        else { return nil }
        return text
    }

    static func delete() {
        SecItemDelete(baseQuery as CFDictionary)
    }
}
