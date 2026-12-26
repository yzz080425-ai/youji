import Foundation

/// 小组件拿到的数据快照，对应 GET /api/widget
struct WidgetSnapshot: Decodable {
    struct Hero: Decodable {
        let label: String
        let name: String
        let meta: String
        let empty: Bool
    }
    struct Course: Decodable {
        let day: String
        let time: String
        let name: String
        let location: String
    }
    struct Todo: Decodable {
        let title: String
        let dueLabel: String
    }
    struct Money: Decodable {
        let left: Double
        let monthSpent: Double
        let todaySpent: Double
    }

    struct DuoCourse: Decodable {
        let start: String
        let end: String
        let name: String
        let location: String
        let now: Bool
    }
    struct DuoDay: Decodable {
        let day: Int
        let weekday: String
        let courses: [DuoCourse]
    }
    struct Duo: Decodable {
        let today: DuoDay
        let tomorrow: DuoDay
    }

    struct GridCourse: Decodable {
        let dow: Int
        let start: String
        let end: String
        let name: String
        let location: String
        let past: Bool
        let now: Bool
    }

    let date: String
    let nowTime: String
    let weekday: String
    let week: Int
    let duo: Duo
    let weekTotal: Int
    let grid: [GridCourse]
    let hero: Hero
    let courses: [Course]
    let todos: [Todo]
    let todoTotal: Int
    let todayLeftCount: Int
    let money: Money
}

enum WidgetAPI {
    /// 20 秒超时，失败就返回 nil（界面显示占位）
    static func load() async -> WidgetSnapshot? {
        guard let url = URL(string: "\(WidgetConfig.baseURLString)/api/widget?token=\(WidgetConfig.token)") else {
            return nil
        }
        var req = URLRequest(url: url)
        req.timeoutInterval = 20
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            guard let http = resp as? HTTPURLResponse, http.statusCode == 200 else { return nil }
            return try JSONDecoder().decode(WidgetSnapshot.self, from: data)
        } catch {
            return nil
        }
    }
}
