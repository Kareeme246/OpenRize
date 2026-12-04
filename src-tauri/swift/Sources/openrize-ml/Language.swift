import Foundation

#if canImport(FoundationModels)
import FoundationModels
#endif

enum Language {
    static func availability() -> String {
        #if canImport(FoundationModels)
        if #available(macOS 26.0, *) {
            switch SystemLanguageModel.default.availability {
            case .available:
                return "available"
            case .unavailable(.appleIntelligenceNotEnabled):
                return "appleIntelligenceNotEnabled"
            case .unavailable(.modelNotReady):
                return "modelNotReady"
            case .unavailable(.deviceNotEligible):
                return "deviceNotEligible"
            case .unavailable:
                return "unknown"
            }
        }
        return "unsupportedOS"
        #else
        return "unsupportedOS"
        #endif
    }

    static func classify(_ params: ClassifyParams) async throws -> ClassifyResult {
        #if canImport(FoundationModels)
        if #available(macOS 26.0, *) {
            return try await FoundationClassifier(params).run()
        }
        #endif
        throw SidecarError("the on-device language model needs macOS 26 or later")
    }
}

#if canImport(FoundationModels)
@available(macOS 26.0, *)
struct FoundationClassifier {
    let params: ClassifyParams

    init(_ params: ClassifyParams) {
        self.params = params
    }

    func run() async throws -> ClassifyResult {
        guard params.fields.allSatisfy({ $0.choices?.isEmpty != true }) else {
            throw SidecarError("a field has no choices")
        }
        guard case .available = SystemLanguageModel.default.availability else {
            throw SidecarError("model unavailable: \(Language.availability())")
        }

        let started = Date()
        let schema = try makeSchema()
        let samples = max(1, min(params.samples ?? 1, 5))
        var replies: [[String: String]] = []

        for _ in 0..<samples {
            let session = LanguageModelSession(instructions: params.instructions)
            let options: GenerationOptions
            if let temperature = params.temperature {
                options = GenerationOptions(temperature: temperature, maximumResponseTokens: 200)
            } else {
                options = GenerationOptions(sampling: .greedy, maximumResponseTokens: 200)
            }
            let response = try await session.respond(to: params.prompt, schema: schema, options: options)
            var reply: [String: String] = [:]
            for field in params.fields {
                if field.choices == nil {
                    reply[field.name] = try? response.content.value(String.self, forProperty: field.name)
                } else {
                    reply[field.name] = try response.content.value(String.self, forProperty: field.name)
                }
            }
            replies.append(reply)
        }

        return ClassifyResult(
            samples: replies,
            latencyMs: Int(Date().timeIntervalSince(started) * 1000)
        )
    }

    private func makeSchema() throws -> GenerationSchema {
        let properties = params.fields.map { field in
            DynamicGenerationSchema.Property(
                name: field.name,
                description: field.description,
                schema: field.choices.map {
                    DynamicGenerationSchema(name: field.name.capitalized, anyOf: $0)
                } ?? DynamicGenerationSchema(type: String.self)
            )
        }
        let root = DynamicGenerationSchema(name: "ActivityLabel", properties: properties)
        return try GenerationSchema(root: root, dependencies: [])
    }
}
#endif
