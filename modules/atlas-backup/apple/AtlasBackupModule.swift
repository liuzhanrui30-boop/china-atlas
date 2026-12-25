import ExpoModulesCore
import Foundation

public final class AtlasBackupModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AtlasBackup")

    // Run synchronously before the first SQLite open, including during upgrades.
    // Exclude the directory so new journals and WAL files inherit the policy.
    Function("prepare") { () throws -> String in
      guard let documents = self.appContext?.config.documentDirectory else {
        throw CocoaError(.fileNoSuchFile)
      }
      var device = documents.appendingPathComponent("SQLite", isDirectory: true)
      let trips = documents.appendingPathComponent("AtlasTrips", isDirectory: true)
      let files = FileManager.default
      try files.createDirectory(at: device, withIntermediateDirectories: true)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try device.setResourceValues(values)
      guard try device.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup == true else {
        throw CocoaError(.fileWriteUnknown)
      }
      try files.createDirectory(at: trips, withIntermediateDirectories: true)
      return trips.standardized.path
    }
  }
}
