import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TaskProvider } from '../store/taskStore';
import { usePalette } from '../theme/theme';

export default function RootLayout() {
  const p = usePalette();

  return (
    <SafeAreaProvider>
      <TaskProvider>
        <StatusBar style="auto" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: p.canvas },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="inbox" />
          <Stack.Screen name="today" />
          <Stack.Screen name="upcoming" />
          <Stack.Screen name="tomorrow" />
          <Stack.Screen name="all" />
          <Stack.Screen name="alarms" />
          <Stack.Screen name="anytime" />
          <Stack.Screen name="deleted" />
          <Stack.Screen name="logbook" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="area/[id]" />
          <Stack.Screen name="project/[id]" />
          <Stack.Screen name="task/[id]" />
        </Stack>
      </TaskProvider>
    </SafeAreaProvider>
  );
}
