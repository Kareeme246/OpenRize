// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "openrize-ml",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(
            name: "openrize-ml",
            path: "Sources/openrize-ml",
            linkerSettings: [
                .unsafeFlags(["-Xlinker", "-weak_framework", "-Xlinker", "FoundationModels"]),
            ]
        ),
    ]
)
