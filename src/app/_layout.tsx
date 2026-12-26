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
          <Stack.Screen
            name="index"
            options={{
              headerShown: true,
              headerTransparent: true,
              headerTitle: '',
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen name="inbox" />
          <Stack.Screen name="today" />
          <Stack.Screen name="upcoming" />
          <Stack.Screen name="tomorrow" />
          <Stack.Screen name="all" />
          <Stack.Screen name="alarms" />
          <Stack.Screen name="deleted" />
          <Stack.Screen name="completed" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="list/[id]" />
          <Stack.Screen name="task/[id]" />
        </Stack>
      </TaskProvider>
    </SafeAreaProvider>
  );
}
