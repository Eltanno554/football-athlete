import SwiftUI

@main
struct FootballAthleteApp: App {
    var body: some Scene {
        WindowGroup {
            AppWebView()
                .ignoresSafeArea(edges: .bottom)
        }
    }
}
