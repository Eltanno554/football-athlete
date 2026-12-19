import Foundation
import HealthKit

final class HealthReader {
    private let store = HKHealthStore()
    private let weight = HKQuantityType(.bodyMass)
    private let energy = HKQuantityType(.activeEnergyBurned)

    func authorize() async throws {
        guard HKHealthStore.isHealthDataAvailable() else {
            throw HealthError.unavailable
        }
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            store.requestAuthorization(toShare: [], read: [weight, energy, HKObjectType.workoutType()]) { success, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else if success {
                    continuation.resume()
                } else {
                    continuation.resume(throwing: HealthError.authorization)
                }
            }
        }
    }

    func readSnapshot() async throws -> [String: Any] {
        guard HKHealthStore.isHealthDataAvailable() else {
            throw HealthError.unavailable
        }
        async let weightSamples = samples(weight, limit: 1)
        async let workoutSamples = samples(HKObjectType.workoutType(), limit: 200)
        async let dailyEnergy = energyByDay()
        let (weightResult, workoutResult, energyResult) = try await (weightSamples, workoutSamples, dailyEnergy)
        let latestWeight = weightResult.first as? HKQuantitySample
        let numberFormatter = ISO8601DateFormatter()
        let workoutValues: [[String: Any]] = workoutResult.compactMap { sample in
            guard let workout = sample as? HKWorkout else { return nil }
            let kcal = workout.statistics(for: energy)?.sumQuantity()?.doubleValue(for: .kilocalorie())
            return [
                "date": dateKey(workout.startDate),
                "start": numberFormatter.string(from: workout.startDate),
                "activity": workoutName(workout.workoutActivityType),
                "durationMin": Int((workout.duration / 60).rounded()),
                "kcal": kcal.map { $0 as Any } ?? NSNull()
            ]
        }
        return [
            "weightKg": latestWeight.map { $0.quantity.doubleValue(for: .gramUnit(with: .kilo)) as Any } ?? NSNull(),
            "weightDate": latestWeight.map { dateKey($0.startDate) as Any } ?? NSNull(),
            "weightTimestamp": latestWeight.map { $0.startDate.timeIntervalSince1970 * 1000 as Any } ?? NSNull(),
            "activeEnergy": energyResult,
            "workouts": workoutValues,
            "importedAt": dateKey(Date())
        ]
    }

    private func samples(_ type: HKSampleType, limit: Int) async throws -> [HKSample] {
        try await withCheckedThrowingContinuation { continuation in
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)
            let query = HKSampleQuery(sampleType: type, predicate: nil, limit: limit, sortDescriptors: [sort]) {
                _, samples, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume(returning: samples ?? [])
                }
            }
            store.execute(query)
        }
    }

    private func energyByDay() async throws -> [[String: Any]] {
        try await withCheckedThrowingContinuation { continuation in
            let calendar = Calendar.current
            let start = calendar.date(byAdding: .day, value: -29, to: calendar.startOfDay(for: Date()))!
            let predicate = HKQuery.predicateForSamples(withStart: start, end: nil, options: .strictStartDate)
            var interval = DateComponents()
            interval.day = 1
            let query = HKStatisticsCollectionQuery(
                quantityType: energy, quantitySamplePredicate: predicate,
                options: .cumulativeSum, anchorDate: calendar.startOfDay(for: Date()),
                intervalComponents: interval
            )
            query.initialResultsHandler = { _, collection, error in
                if let error = error {
                    continuation.resume(throwing: error)
                    return
                }
                guard let collection = collection else {
                    continuation.resume(throwing: HealthError.noStatistics)
                    return
                }
                var result: [[String: Any]] = []
                collection.enumerateStatistics(from: start, to: Date()) { statistics, _ in
                    if let sum = statistics.sumQuantity() {
                        result.append([
                            "date": self.dateKey(statistics.startDate),
                            "kcal": sum.doubleValue(for: .kilocalorie()),
                            "records": 1
                        ])
                    }
                }
                continuation.resume(returning: result)
            }
            store.execute(query)
        }
    }

    private func dateKey(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }

    private func workoutName(_ activity: HKWorkoutActivityType) -> String {
        switch activity {
        case .soccer: return "Fußball"
        case .running: return "Laufen"
        case .walking: return "Gehen"
        case .traditionalStrengthTraining, .functionalStrengthTraining: return "Krafttraining"
        default: return "Workout"
        }
    }

    private enum HealthError: LocalizedError {
        case unavailable, authorization, noStatistics
        var errorDescription: String? {
            switch self {
            case .unavailable: return "Apple Health ist auf diesem Gerät nicht verfügbar."
            case .authorization: return "Die Health-Abfrage wurde nicht abgeschlossen."
            case .noStatistics: return "Die Health-Energiestatistik ist nicht verfügbar."
            }
        }
    }
}
