import ActivityKit
import AppIntents
import Foundation
import UserNotifications

#if canImport(AlarmKit)
import AlarmKit

@available(iOS 26.0, *)
public struct RouseAlarmMetadata: AlarmMetadata {
  public var taskId: String
  public var taskTitle: String
  public var taskNotes: String
  public var listName: String
  public var snoozeMinutes: Int

  public init(
    taskId: String,
    taskTitle: String,
    taskNotes: String = "",
    listName: String = "Inbox",
    snoozeMinutes: Int
  ) {
    self.taskId = taskId
    self.taskTitle = taskTitle
    self.taskNotes = taskNotes
    self.listName = listName
    self.snoozeMinutes = snoozeMinutes
  }
}
#endif

@available(iOS 16.2, *)
public struct RouseSnoozeAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var snoozedUntil: Date
    public var snoozeMinutes: Int

    public init(snoozedUntil: Date, snoozeMinutes: Int) {
      self.snoozedUntil = snoozedUntil
      self.snoozeMinutes = snoozeMinutes
    }
  }

  public var taskId: String
  public var taskTitle: String
  public var taskNotes: String
  public var listName: String

  public init(
    taskId: String,
    taskTitle: String,
    taskNotes: String = "",
    listName: String = "Inbox"
  ) {
    self.taskId = taskId
    self.taskTitle = taskTitle
    self.taskNotes = taskNotes
    self.listName = listName
  }
}

public let ROUSE_PENDING_COMPLETED_KEY = "rouse.pendingCompletedTaskIds"

@available(iOS 17.0, *)
public struct CompleteSnoozedTaskIntent: LiveActivityIntent {
  public static var title: LocalizedStringResource = "Check off task"
  public static var openAppWhenRun: Bool = false

  @Parameter(title: "Task ID")
  public var taskId: String

  @Parameter(title: "Alarm ID")
  public var alarmId: String

  public init() {
    self.taskId = ""
    self.alarmId = ""
  }

  public init(taskId: String, alarmId: String = "") {
    self.taskId = taskId
    self.alarmId = alarmId
  }

  public func perform() async throws -> some IntentResult {
    // 1. Stop & cancel AlarmKit alarm (automatically closes AlarmKit Live Activity)
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) {
      if let uuid = UUID(uuidString: alarmId) {
        try? AlarmManager.shared.stop(id: uuid)
        try? AlarmManager.shared.cancel(id: uuid)
      }
    }
    #endif

    // 2. End any custom RouseSnoozeAttributes Live Activity for this task
    if #available(iOS 16.2, *) {
      for activity in Activity<RouseSnoozeAttributes>.activities
      where activity.attributes.taskId == taskId {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
    }

    // 3. Cancel any pending local notifications for this task
    if !taskId.isEmpty {
      let center = UNUserNotificationCenter.current()
      let pending = await center.pendingNotificationRequests()
      let matchingIds = pending
        .filter { ($0.content.userInfo["taskId"] as? String) == taskId }
        .map { $0.identifier }
      if !matchingIds.isEmpty {
        center.removePendingNotificationRequests(withIdentifiers: matchingIds)
      }

      // 4. Record completion for JS TaskProvider to sync into AsyncStorage
      let defaults = UserDefaults.standard
      var existing = defaults.stringArray(forKey: ROUSE_PENDING_COMPLETED_KEY) ?? []
      if !existing.contains(taskId) {
        existing.append(taskId)
        defaults.set(existing, forKey: ROUSE_PENDING_COMPLETED_KEY)
      }
    }

    return .result()
  }
}

@available(iOS 17.0, *)
public struct SnoozeAlarmIntent: LiveActivityIntent {
  public static var title: LocalizedStringResource = "Snooze alarm"
  public static var openAppWhenRun: Bool = false

  @Parameter(title: "Alarm ID")
  public var alarmId: String

  public init() {
    self.alarmId = ""
  }

  public init(alarmId: String) {
    self.alarmId = alarmId
  }

  public func perform() async throws -> some IntentResult {
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) {
      if let uuid = UUID(uuidString: alarmId) {
        try? AlarmManager.shared.countdown(id: uuid)
      }
    }
    #endif
    return .result()
  }
}
