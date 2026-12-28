import ActivityKit
import ExpoModulesCore
import Foundation
import SwiftUI

#if canImport(AlarmKit)
import AlarmKit
#endif

public class RouseAlarmKitModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RouseAlarmKit")

    Function("isSupported") { () -> Bool in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        return true
      }
      #endif
      return false
    }

    AsyncFunction("getAuthorizationStatus") { () -> String in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        return self.mapAuthState(AlarmManager.shared.authorizationState)
      }
      #endif
      return "unsupported"
    }

    AsyncFunction("requestAuthorization") { () async throws -> String in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        let status = try await AlarmManager.shared.requestAuthorization()
        return self.mapAuthState(status)
      }
      #endif
      return "unsupported"
    }

    AsyncFunction("scheduleAlarm") { (
      alarmIdString: String,
      taskId: String,
      title: String,
      notes: String,
      listName: String,
      timestampMs: Double,
      snoozeMinutes: Int,
      repeatWeekdays: [Int]?
    ) async throws -> [String: Any] in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        let alarmUUID = UUID(uuidString: alarmIdString) ?? UUID()
        let fireDate = Date(timeIntervalSince1970: timestampMs / 1000.0)
        let clampedSnooze = max(1, min(60, snoozeMinutes))
        let snoozeSeconds = TimeInterval(clampedSnooze * 60)

        let snoozeButton = AlarmButton(
          text: LocalizedStringResource(stringLiteral: "Snooze \(clampedSnooze)m"),
          textColor: .white,
          systemImageName: "zzz"
        )

        let alertPresentation: AlarmPresentation.Alert
        if #available(iOS 26.1, *) {
          alertPresentation = AlarmPresentation.Alert(
            title: LocalizedStringResource(stringLiteral: title),
            secondaryButton: snoozeButton,
            secondaryButtonBehavior: .countdown
          )
        } else {
          let stopButton = AlarmButton(
            text: LocalizedStringResource(stringLiteral: "Stop"),
            textColor: .white,
            systemImageName: "checkmark"
          )
          alertPresentation = AlarmPresentation.Alert(
            title: LocalizedStringResource(stringLiteral: title),
            stopButton: stopButton,
            secondaryButton: snoozeButton,
            secondaryButtonBehavior: .countdown
          )
        }

        let countdownPresentation = AlarmPresentation.Countdown(
          title: LocalizedStringResource(stringLiteral: "Snoozed \(clampedSnooze)m: \(title)")
        )

        let presentation = AlarmPresentation(
          alert: alertPresentation,
          countdown: countdownPresentation
        )

        let metadata = RouseAlarmMetadata(
          taskId: taskId,
          taskTitle: title,
          taskNotes: notes,
          listName: listName,
          snoozeMinutes: clampedSnooze
        )

        let attributes = AlarmAttributes<RouseAlarmMetadata>(
          presentation: presentation,
          metadata: metadata,
          tintColor: Color(red: 0.85, green: 0.47, blue: 0.02)
        )

        let countdownDuration = Alarm.CountdownDuration(
          preAlert: nil,
          postAlert: snoozeSeconds
        )

        let mappedWeekdays: [Locale.Weekday] = (repeatWeekdays ?? []).compactMap { day in
          switch day {
          case 0: return .sunday
          case 1: return .monday
          case 2: return .tuesday
          case 3: return .wednesday
          case 4: return .thursday
          case 5: return .friday
          case 6: return .saturday
          default: return nil
          }
        }

        let schedule: Alarm.Schedule
        if !mappedWeekdays.isEmpty {
          let comps = Calendar.current.dateComponents([.hour, .minute], from: fireDate)
          let relativeTime = Alarm.Schedule.Relative.Time(
            hour: comps.hour ?? 9,
            minute: comps.minute ?? 0
          )
          schedule = .relative(
            Alarm.Schedule.Relative(
              time: relativeTime,
              repeats: .weekly(mappedWeekdays)
            )
          )
        } else {
          schedule = .fixed(fireDate)
        }

        let config = AlarmManager.AlarmConfiguration<RouseAlarmMetadata>(
          countdownDuration: countdownDuration,
          schedule: schedule,
          attributes: attributes,
          sound: .default
        )

        let scheduled = try await AlarmManager.shared.schedule(
          id: alarmUUID,
          configuration: config
        )

        return [
          "id": scheduled.id.uuidString,
          "state": self.mapAlarmState(scheduled.state),
          "snoozeMinutes": clampedSnooze,
          "fireTimestampMs": timestampMs
        ]
      }
      #endif
      throw NSError(
        domain: "RouseAlarmKit",
        code: 1,
        userInfo: [NSLocalizedDescriptionKey: "AlarmKit requires iOS 26 or newer."]
      )
    }

    AsyncFunction("cancelAlarm") { (alarmIdString: String) throws -> Bool in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        guard let uuid = UUID(uuidString: alarmIdString) else {
          return false
        }
        try AlarmManager.shared.cancel(id: uuid)
        return true
      }
      #endif
      return false
    }

    AsyncFunction("stopAlarm") { (alarmIdString: String) throws -> Bool in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        guard let uuid = UUID(uuidString: alarmIdString) else {
          return false
        }
        try AlarmManager.shared.stop(id: uuid)
        return true
      }
      #endif
      return false
    }

    AsyncFunction("snoozeAlarm") { (alarmIdString: String) throws -> Bool in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        guard let uuid = UUID(uuidString: alarmIdString) else {
          return false
        }
        try AlarmManager.shared.countdown(id: uuid)
        return true
      }
      #endif
      return false
    }

    AsyncFunction("getScheduledAlarms") { () throws -> [[String: Any]] in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        let alarms = try AlarmManager.shared.alarms
        return alarms.map { alarm in
          var entry: [String: Any] = [
            "id": alarm.id.uuidString,
            "state": self.mapAlarmState(alarm.state)
          ]
          if let postAlert = alarm.countdownDuration?.postAlert {
            entry["snoozeMinutes"] = Int(round(postAlert / 60.0))
          }
          if case .fixed(let date) = alarm.schedule {
            entry["fireTimestampMs"] = date.timeIntervalSince1970 * 1000.0
          }
          return entry
        }
      }
      #endif
      return []
    }

    AsyncFunction("startSnoozeLiveActivity") { (
      taskId: String,
      title: String,
      notes: String,
      listName: String,
      snoozedUntilMs: Double,
      snoozeMinutes: Int
    ) async throws -> String? in
      if #available(iOS 16.2, *) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
          return nil
        }

        let targetDate = Date(timeIntervalSince1970: snoozedUntilMs / 1000.0)
        let state = RouseSnoozeAttributes.ContentState(
          snoozedUntil: targetDate,
          snoozeMinutes: max(1, min(60, snoozeMinutes))
        )
        let content = ActivityContent(state: state, staleDate: targetDate)

        // Update existing Live Activity for this task if already active
        if let existing = Activity<RouseSnoozeAttributes>.activities.first(where: {
          $0.attributes.taskId == taskId
        }) {
          await existing.update(content)
          return existing.id
        }

        let attributes = RouseSnoozeAttributes(
          taskId: taskId,
          taskTitle: title,
          taskNotes: notes,
          listName: listName
        )
        let activity = try Activity<RouseSnoozeAttributes>.request(
          attributes: attributes,
          content: content,
          pushType: nil
        )
        return activity.id
      }
      return nil
    }

    AsyncFunction("endSnoozeLiveActivity") { (taskId: String) async -> Bool in
      if #available(iOS 16.2, *) {
        var ended = false
        for activity in Activity<RouseSnoozeAttributes>.activities where activity.attributes.taskId == taskId {
          await activity.end(nil, dismissalPolicy: .immediate)
          ended = true
        }
        return ended
      }
      return false
    }

    AsyncFunction("consumePendingCompletedTaskIds") { () -> [String] in
      let defaults = UserDefaults.standard
      let ids = defaults.stringArray(forKey: ROUSE_PENDING_COMPLETED_KEY) ?? []
      if !ids.isEmpty {
        defaults.removeObject(forKey: ROUSE_PENDING_COMPLETED_KEY)
      }
      return ids
    }
  }

  #if canImport(AlarmKit)
  @available(iOS 26.0, *)
  private func mapAuthState(_ state: AlarmManager.AuthorizationState) -> String {
    switch state {
    case .authorized:
      return "authorized"
    case .denied:
      return "denied"
    case .notDetermined:
      return "notDetermined"
    @unknown default:
      return "notDetermined"
    }
  }

  @available(iOS 26.0, *)
  private func mapAlarmState(_ state: Alarm.State) -> String {
    switch state {
    case .scheduled:
      return "scheduled"
    case .countdown:
      return "countdown"
    case .paused:
      return "paused"
    case .alerting:
      return "alerting"
    @unknown default:
      return "scheduled"
    }
  }
  #endif
}
