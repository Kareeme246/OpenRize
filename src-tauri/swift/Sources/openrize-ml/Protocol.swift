import Foundation

struct Envelope: Decodable {
    let id: Int
    let m: String
}

struct WithParams<P: Decodable>: Decodable {
    let p: P
}

struct Reply<R: Encodable>: Encodable {
    let id: Int
    let r: R
}

struct Failure: Encodable {
    let id: Int
    let e: String
}

struct SidecarError: Error, CustomStringConvertible {
    let description: String
    init(_ description: String) { self.description = description }
}

struct CapabilitiesResult: Encodable {
    let llm: String
    let embed: Bool
    let embedDimension: Int
    let embedRevision: Int
    let personal: Bool
    let os: String
    let version: String
}

struct EmbedParams: Decodable {
    let texts: [String]
}

struct EmbedResult: Encodable {
    let vectors: [[Float]?]
    let dimension: Int
}

struct Choice: Decodable {
    let id: String
    let name: String
    let description: String?
    let hint: String?
}

struct Example: Decodable {
    let features: String
    let category: String
    let project: String?
}

struct ClassifyParams: Decodable {
    let features: String
    let categories: [Choice]
    let projects: [Choice]?
    let examples: [Example]?
    let customInstructions: String?
    let samples: Int?
    let temperature: Double?
}

struct ClassifyResult: Encodable {
    let categoryVotes: [String: Int]
    let projectVotes: [String: Int]?
    let description: String?
    let samples: Int
    let latencyMs: Int
}

struct TrainRow: Decodable {
    let text: String
    let label: String
    let holdout: Bool
}

struct TrainParams: Decodable {
    let dataset: String
    let out: String
}

struct TrainResult: Encodable {
    let path: String
    let trainExamples: Int
    let holdoutExamples: Int
    let holdoutAccuracy: Double?
    let labels: [String]
    let trainMs: Int
}

struct PredictParams: Decodable {
    let model: String
    let texts: [String]
}

struct PredictResult: Encodable {
    let hypotheses: [[String: Double]]
}

struct Empty: Encodable {}
