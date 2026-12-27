import DateTimePicker from '@react-native-community/datetimepicker';
import * as Linking from 'expo-linking';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { AppIcon } from '../components/AppIcon';
import { Screen, ScreenHeader, SectionHeading } from '../components/Chrome';
import { scheduleTestAlarm } from '../services/alertService';
import { useTaskActions, useTaskSettings } from '../store/taskStore';
import { type Palette, usePalette } from '../theme/theme';
import { INITIAL_TASK_SNOOZE_MINUTES, type AlertMode } from '../types/task';
import { formatTimeShort } from '../utils/smartTimeParser';

const STATUS_COPY: Record<string, string> = {
  authorized: 'Allowed',
  granted: 'Allowed',
  denied: 'Turned off. Turn it on in iOS Settings.',
  notDetermined: 'Not set up yet',
  undetermined: 'Not set up yet',
  unsupported: 'Needs iOS 26 or later',
};

export default function SettingsScreen() {
  const p = usePalette();
  const s = useMemo(() => makeStyles(p), [p]);
  const { settings, permissions } = useTaskSettings();
  const { updateSettings, enableAlarmKit, enableNotifications } = useTaskActions();
  const [showAllDayPicker, setShowAllDayPicker] = useState(false);

  const allDayDate = useMemo(() => {
    const mins = settings.defaultAllDayMinutes ?? 9 * 60;
    const d = new Date();
    d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
    return d;
  }, [settings.defaultAllDayMinutes]);

  const alertOptions: { value: AlertMode; label: string; copy: string }[] = [
    { value: 'alarm', label: 'Alarm', copy: 'Rings through Silent mode, with snooze' },
    { value: 'notification', label: 'Notification', copy: 'A banner with Snooze and Done' },
  ];

  const runTestAlarm = async () => {
    const res = await scheduleTestAlarm(INITIAL_TASK_SNOOZE_MINUTES);
    if (res.backend === 'none') {
      Alert.alert('Alerts are off', 'Allow alarms or notifications for Rouse, then try again.');
    } else {
      Alert.alert(
        'Test alarm set',
        `It rings at ${formatTimeShort(res.fireAt)}, about 10 seconds from now.`
      );
    }
  };

  return (
    <Screen fab={false}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader icon="gearshape.fill" iconColor={p.inkTertiary} title="Settings" />

        <SectionHeading title="New to-dos alert with" color={p.blueHeading} />
        {alertOptions.map((o) => {
          const selected = settings.defaultAlertMode === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => void updateSettings({ defaultAlertMode: o.value })}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={({ pressed }) => [s.row, pressed && { backgroundColor: p.blueSoft }]}
            >
              <View style={s.rowText}>
                <Text style={s.rowTitle}>{o.label}</Text>
                <Text style={s.rowCopy}>{o.copy}</Text>
              </View>
              {selected && <AppIcon name="checkmark" size={17} color={p.blue} weight="semibold" />}
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => setShowAllDayPicker((v) => !v)}
          style={({ pressed }) => [s.row, pressed && { backgroundColor: p.blueSoft }]}
        >
          <View style={s.rowText}>
            <Text style={s.rowTitle}>Date-only notification time</Text>
            <Text style={s.rowCopy}>When tasks with a date and no time notify you</Text>
          </View>
          <Text style={s.timeValue}>{formatTimeShort(allDayDate.getTime())}</Text>
        </Pressable>
        {showAllDayPicker && (
          <View style={s.pickerWrap}>
            <DateTimePicker
              value={allDayDate}
              mode="time"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(_event, selectedDate) => {
                if (Platform.OS !== 'ios') setShowAllDayPicker(false);
                if (!selectedDate) return;
                const mins =
                  selectedDate.getHours() * 60 + selectedDate.getMinutes();
                void updateSettings({ defaultAllDayMinutes: mins });
              }}
            />
          </View>
        )}

        <SectionHeading title="Typing" color={p.blueHeading} />
        <View style={s.row}>
          <View style={s.rowText}>
            <Text style={s.rowTitle}>Detect times as you type</Text>
            <Text style={s.rowCopy}>“in 20m”, “tomorrow 7:30am”, “Fri 4pm”, “snooze 10m”</Text>
          </View>
          <Switch
            value={settings.smartTimeDetectionEnabled}
            onValueChange={(v) => void updateSettings({ smartTimeDetectionEnabled: v })}
            trackColor={{ true: p.blue, false: p.hairline }}
          />
        </View>
        <View style={s.row}>
          <View style={s.rowText}>
            <Text style={s.rowTitle}>Haptics</Text>
            <Text style={s.rowCopy}>A tap when you check off or add a to-do</Text>
          </View>
          <Switch
            value={settings.hapticsEnabled}
            onValueChange={(v) => void updateSettings({ hapticsEnabled: v })}
            trackColor={{ true: p.blue, false: p.hairline }}
          />
        </View>

        <SectionHeading title="Permissions" color={p.blueHeading} />
        <View style={s.row}>
          <View style={s.rowText}>
            <Text style={s.rowTitle}>iPhone alarms</Text>
            <Text style={s.rowCopy}>{STATUS_COPY[permissions.alarmKitStatus]}</Text>
          </View>
          {permissions.alarmKitSupported && permissions.alarmKitStatus === 'notDetermined' && (
            <Pressable onPress={() => void enableAlarmKit()} hitSlop={8}>
              <Text style={s.link}>Allow</Text>
            </Pressable>
          )}
        </View>
        <View style={s.row}>
          <View style={s.rowText}>
            <Text style={s.rowTitle}>Notifications</Text>
            <Text style={s.rowCopy}>{STATUS_COPY[permissions.notificationStatus]}</Text>
          </View>
          {permissions.notificationStatus === 'undetermined' && (
            <Pressable onPress={() => void enableNotifications()} hitSlop={8}>
              <Text style={s.link}>Allow</Text>
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={() => void runTestAlarm()}
          style={({ pressed }) => [s.row, pressed && { backgroundColor: p.blueSoft }]}
        >
          <Text style={s.link}>Ring a test alarm in 10 seconds</Text>
        </Pressable>
        <Pressable
          onPress={() => void Linking.openSettings()}
          style={({ pressed }) => [s.row, pressed && { backgroundColor: p.blueSoft }]}
        >
          <Text style={s.link}>Open iOS Settings</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    scroll: { paddingBottom: 60 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginHorizontal: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 10,
    },
    rowText: { flex: 1, gap: 2 },
    rowTitle: { fontSize: 17, color: p.ink },
    rowCopy: { fontSize: 13, color: p.inkTertiary },
    link: { fontSize: 16, fontWeight: '600', color: p.blue },
    timeValue: {
      fontSize: 16,
      fontWeight: '600',
      color: p.blue,
      fontVariant: ['tabular-nums'],
    },
    pickerWrap: {
      marginHorizontal: 16,
      marginTop: 4,
      borderRadius: 14,
      backgroundColor: p.card,
      overflow: 'hidden',
    },
  });
}
