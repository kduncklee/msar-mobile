import CoreLocation
import ExpoModulesCore
import Foundation
import w3w

public class W3WModule: Module {
  private var sdk: What3Words?
  private var initError: String?

  public func definition() -> ModuleDefinition {
    Name("W3WModule")

    OnCreate {
      print("[W3WModule] Initializing iOS What3Words offline engine...")
      if let zipUrl = Bundle.main.url(forResource: "w3w-data", withExtension: "zip") {
        print("[W3WModule] Found w3w-data.zip in Bundle.main at: \(zipUrl.path)")
      }
      else {
        print("[W3WModule] WARNING: w3w-data.zip NOT found in Bundle.main!")
      }

      do {
        self.sdk = try What3Words(path: nil)
        self.initError = nil
        print("[W3WModule] SUCCESS: What3Words offline device engine initialized!")
      }
      catch {
        print("[W3WModule] ERROR initializing What3Words: \(error)")
        self.initError = "\(error)"
        self.sdk = nil
      }
    }

    AsyncFunction("convertTo3WA") { (lat: Double, lon: Double) -> String? in
      guard let sdk = self.sdk else {
        let details = self.initError ?? "w3w-data.zip missing or license invalid"
        throw Exception(name: "W3WEngineNil", description: "What3Words offline engine is not initialized (\(details))")
      }

      let coords = CLLocationCoordinate2D(latitude: lat, longitude: lon)
      do {
        if let words = try sdk.convertTo3wa(coordinates: coords, language: W3WSdkLanguage("en")) {
          return words.hasPrefix("///") ? words : "///\(words)"
        }
      }
      catch {
        throw Exception(name: "W3WConversionError", description: error.localizedDescription)
      }
      return nil
    }

    AsyncFunction("convertToCoordinates") { (words: String) -> [String: Double]? in
      guard let sdk = self.sdk else {
        let details = self.initError ?? "w3w-data.zip missing or license invalid"
        throw Exception(name: "W3WEngineNil", description: "What3Words offline engine is not initialized (\(details))")
      }
      //sometimes the string starts with w3w: or w3w.
      let cleanWords = words.replacingOccurrences(of: "^(?:///|w3w[./]|w3w:)", with: "", options: [.regularExpression, .caseInsensitive]).trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
      do {
        if let coords = try sdk.convertToCoordinates(words: cleanWords) {
          return [
            "latitude": coords.latitude,
            "longitude": coords.longitude,
          ]
        }
      }
      catch {
        throw Exception(name: "W3WConversionError", description: error.localizedDescription)
      }
      return nil
    }
  }
}
