import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

#if canImport(AlarmKit)
import AlarmKit
#endif

private let amberAccent = Color(red: 0.96, green: 0.64, blue: 0.23)
private let darkCardBg = Color(red: 0.11, green: 0.13, blue: 0.16).opacity(0.92)

// MARK: - 1. Direct ActivityKit Live Activity (in-app snooze & notification snooze)

@available(iOS 16.2, *)
struct RouseSnoozeLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RouseSnoozeAttributes.self) { context in
      SnoozeBannerView(
        taskId: context.attributes.taskId,
        alarmId: "",
        taskTitle: context.attributes.taskTitle,
        taskNotes: context.attributes.taskNotes,
        listName: context.attributes.listName,
        snoozeMinutes: context.state.snoozeMinutes,
        fireDate: context.state.snoozedUntil,
        isAlerting: context.state.snoozedUntil <= Date.now
      )
      .activityBackgroundTint(darkCardBg)
      .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          ListBadge(listName: context.attributes.listName)
        }
        DynamicIslandExpandedRegion(.trailing) {
          SnoozeCountdownLabel(fireDate: context.state.snoozedUntil, large: true)
        }
        DynamicIslandExpandedRegion(.center) {
          HStack(alignment: .center, spacing: 10) {
            TaskCheckboxButton(taskId: context.attributes.taskId, alarmId: "", size: 22)
            Text(context.attributes.taskTitle)
              .font(.headline)
              .foregroundStyle(.white)
              .lineLimit(2)
              .frame(maxWidth: .infinity, alignment: .leading)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          SnoozeActionButtons(taskId: context.attributes.taskId, alarmId: "")
            .padding(.top, 4)
        }
      } compactLeading: {
        Image(systemName: "alarm.fill")
          .foregroundStyle(amberAccent)
      } compactTrailing: {
        SnoozeCountdownLabel(fireDate: context.state.snoozedUntil, large: false)
          .frame(maxWidth: 52)
      } minimal: {
        Image(systemName: "alarm.fill")
          .foregroundStyle(amberAccent)
      }
      .widgetURL(URL(string: "rouse://task/\(context.attributes.taskId)"))
    }
  }
}

// MARK: - 2. Native AlarmKit Live Activity (when alerting or snoozed from iOS Alarm)

#if canImport(AlarmKit)
@available(iOS 26.0, *)
struct RouseAlarmKitLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: AlarmAttributes<RouseAlarmMetadata>.self) { context in
      let taskId = context.attributes.metadata?.taskId ?? ""
      let taskTitle = context.attributes.metadata?.taskTitle ?? "Alarm"
      let taskNotes = context.attributes.metadata?.taskNotes ?? ""
      let listName = context.attributes.metadata?.listName ?? "Inbox"
      let snoozeMinutes = context.attributes.metadata?.snoozeMinutes ?? 9
      let fireDate = extractFireDate(from: context.state.mode)
      let isAlerting = isAlertMode(context.state.mode)

      SnoozeBannerView(
        taskId: taskId,
        alarmId: context.state.alarmID.uuidString,
        taskTitle: taskTitle,
        taskNotes: taskNotes,
        listName: listName,
        snoozeMinutes: snoozeMinutes,
        fireDate: fireDate,
        isAlerting: isAlerting
      )
      .activityBackgroundTint(darkCardBg)
      .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      let taskId = context.attributes.metadata?.taskId ?? ""
      let taskTitle = context.attributes.metadata?.taskTitle ?? "Alarm"
      let listName = context.attributes.metadata?.listName ?? "Inbox"
      let snoozeMinutes = context.attributes.metadata?.snoozeMinutes ?? 9
      let fireDate = extractFireDate(from: context.state.mode)
      let isAlerting = isAlertMode(context.state.mode)

      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          ListBadge(listName: listName)
        }
        DynamicIslandExpandedRegion(.trailing) {
          SnoozeCountdownLabel(fireDate: fireDate, large: true)
        }
        DynamicIslandExpandedRegion(.center) {
          HStack(alignment: .center, spacing: 10) {
            if !taskId.isEmpty {
              TaskCheckboxButton(
                taskId: taskId,
                alarmId: context.state.alarmID.uuidString,
                size: 22
              )
            }
            Text(taskTitle)
              .font(.headline)
              .foregroundStyle(.white)
              .lineLimit(2)
              .frame(maxWidth: .infinity, alignment: .leading)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          if !taskId.isEmpty {
            SnoozeActionButtons(
              taskId: taskId,
              alarmId: context.state.alarmID.uuidString,
              showSnoozeButton: isAlerting,
              snoozeMinutes: snoozeMinutes
            )
            .padding(.top, 4)
          }
        }
      } compactLeading: {
        Image(systemName: "alarm.fill")
          .foregroundStyle(amberAccent)
      } compactTrailing: {
        SnoozeCountdownLabel(fireDate: fireDate, large: false)
          .frame(maxWidth: 52)
      } minimal: {
        Image(systemName: "alarm.fill")
          .foregroundStyle(amberAccent)
      }
      .widgetURL(URL(string: taskId.isEmpty ? "rouse://" : "rouse://task/\(taskId)"))
    }
  }

  private func isAlertMode(_ mode: AlarmPresentationState.Mode) -> Bool {
    if case .alert = mode { return true }
    return false
  }

  private func extractFireDate(from mode: AlarmPresentationState.Mode) -> Date? {
    switch mode {
    case .countdown(let countdown):
      return countdown.fireDate
    case .alert, .paused:
      return nil
    @unknown default:
      return nil
    }
  }
}
#endif

// MARK: - Shared Lock Screen & Dynamic Island UI

@available(iOS 16.2, *)
private struct ListBadge: View {
  let listName: String

  var body: some View {
    Text(listName.isEmpty ? "Inbox" : listName)
      .font(.caption.weight(.medium))
      .foregroundStyle(.white.opacity(0.52))
      .lineLimit(1)
  }
}

@available(iOS 16.2, *)
private struct SnoozeCountdownLabel: View {
  let fireDate: Date?
  let large: Bool

  var body: some View {
    if let fireDate, fireDate > Date.now {
      HStack(alignment: .firstTextBaseline, spacing: large ? 3 : 2) {
        Text(timerInterval: Date.now...fireDate, countsDown: true)
          .font(
            large
              ? .system(.callout, design: .rounded).weight(.semibold)
              : .caption2.weight(.semibold)
          )
          .monospacedDigit()
          .foregroundStyle(amberAccent)
          .multilineTextAlignment(.trailing)
        if large {
          Text("min")
            .font(.caption.weight(.semibold))
            .foregroundStyle(amberAccent.opacity(0.82))
        }
      }
    } else {
      HStack(spacing: 4) {
        if large {
          Image(systemName: "alarm.fill")
            .font(.caption.weight(.semibold))
            .foregroundStyle(amberAccent)
        }
        Text("Now")
          .font(large ? .subheadline.weight(.semibold) : .caption.weight(.semibold))
          .foregroundStyle(amberAccent)
      }
    }
  }
}

@available(iOS 16.2, *)
private struct TaskCheckboxButton: View {
  let taskId: String
  let alarmId: String
  var size: CGFloat = 24

  private var checkboxShape: some View {
    RoundedRectangle(cornerRadius: round(size * 0.26), style: .continuous)
      .fill(Color.white.opacity(0.05))
      .overlay(
        RoundedRectangle(cornerRadius: round(size * 0.26), style: .continuous)
          .stroke(Color.white.opacity(0.45), lineWidth: 1.75)
      )
      .frame(width: size, height: size)
      .contentShape(Rectangle())
  }

  var body: some View {
    if #available(iOS 17.0, *) {
      Button(intent: CompleteSnoozedTaskIntent(taskId: taskId, alarmId: alarmId)) {
        checkboxShape
      }
      .buttonStyle(.plain)
      .accessibilityLabel("Check off task")
    } else if let completeURL = URL(string: "rouse://task/\(taskId)?action=complete") {
      Link(destination: completeURL) {
        checkboxShape
      }
      .accessibilityLabel("Check off task")
    }
  }
}

@available(iOS 16.2, *)
private struct SnoozeBannerView: View {
  let taskId: String
  let alarmId: String
  let taskTitle: String
  let taskNotes: String
  let listName: String
  let snoozeMinutes: Int
  let fireDate: Date?
  var isAlerting: Bool = false

  var body: some View {
    VStack(alignment: .leading, spacing: 11) {
      // Top metadata bar: list name on left, live countdown ("X:XX min" or "Now") on right
      HStack(alignment: .center, spacing: 8) {
        ListBadge(listName: listName)
        Spacer(minLength: 8)
        SnoozeCountdownLabel(fireDate: fireDate, large: true)
      }

      // Main task row: Things-style squarish checkbox + title + optional notes
      HStack(alignment: .top, spacing: 12) {
        if !taskId.isEmpty {
          TaskCheckboxButton(taskId: taskId, alarmId: alarmId, size: 24)
            .padding(.top, 1)
        }

        VStack(alignment: .leading, spacing: 3) {
          Text(taskTitle)
            .font(.system(.title3, design: .default).weight(.semibold))
            .foregroundStyle(.white)
            .lineLimit(2)

          if !taskNotes.isEmpty {
            Text(taskNotes)
              .font(.subheadline)
              .foregroundStyle(.white.opacity(0.62))
              .lineLimit(2)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }

      // Footer actions: Reschedule on left, Snooze on right
      if !taskId.isEmpty {
        SnoozeActionButtons(
          taskId: taskId,
          alarmId: alarmId,
          showSnoozeButton: isAlerting && !alarmId.isEmpty,
          snoozeMinutes: snoozeMinutes
        )
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 14)
  }
}

@available(iOS 16.2, *)
private struct SnoozeActionButtons: View {
  let taskId: String
  let alarmId: String
  var showSnoozeButton: Bool = false
  var snoozeMinutes: Int = 9

  var body: some View {
    HStack(spacing: 10) {
      if let rescheduleURL = URL(string: "rouse://task/\(taskId)?action=reschedule") {
        Link(destination: rescheduleURL) {
          Label("Reschedule", systemImage: "calendar.badge.clock")
            .font(.subheadline.weight(.medium))
            .foregroundStyle(.white.opacity(0.88))
            .padding(.horizontal, 13)
            .padding(.vertical, 7)
            .background(Color.white.opacity(0.13), in: Capsule())
        }
      }

      Spacer(minLength: 4)

      if showSnoozeButton, #available(iOS 17.0, *) {
        Button(intent: SnoozeAlarmIntent(alarmId: alarmId)) {
          Label("+\(snoozeMinutes)m", systemImage: "alarm")
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(.white)
            .padding(.horizontal, 14)
            .padding(.vertical, 7)
            .background(amberAccent.opacity(0.88), in: Capsule())
        }
        .buttonStyle(.plain)
      }
    }
  }
}

@main
struct RouseWidgetsBundle: WidgetBundle {
  var body: some Widget {
    if #available(iOS 16.2, *) {
      RouseSnoozeLiveActivity()
    }
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) {
      RouseAlarmKitLiveActivity()
    }
    #endif
  }
}
