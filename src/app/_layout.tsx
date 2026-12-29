import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TaskProvider } from '../store/taskStore';
import { usePalette } from '../theme/theme';

export default function RootLayout() {
  const p = usePalette();
  const remindersHeaderOptions = {
    headerShown: true,
    headerLargeTitleEnabled: true,
    headerLargeTitleShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal' as const,
  };

  const homeBg = p.scheme === 'dark' ? '#000000' : '#F2F2F7';

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider value={p.scheme === 'dark' ? DarkTheme : DefaultTheme}>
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
                contentStyle: { backgroundColor: homeBg },
              }}
            />
            <Stack.Screen name="inbox" options={remindersHeaderOptions} />
            <Stack.Screen name="today" options={remindersHeaderOptions} />
            <Stack.Screen name="upcoming" options={remindersHeaderOptions} />
            <Stack.Screen name="tomorrow" options={remindersHeaderOptions} />
            <Stack.Screen name="all" options={remindersHeaderOptions} />
            <Stack.Screen name="alarms" options={remindersHeaderOptions} />
            <Stack.Screen name="deleted" options={remindersHeaderOptions} />
            <Stack.Screen name="completed" options={remindersHeaderOptions} />
            <Stack.Screen name="settings" />
            <Stack.Screen name="list/[id]" options={remindersHeaderOptions} />
            <Stack.Screen
            name="task/[id]"
            options={{
              presentation: 'modal',
              headerShown: true,
              headerLargeTitleEnabled: false,
              headerTransparent: true,
              title: 'Details',
              contentStyle: {
                backgroundColor: p.scheme === 'dark' ? '#151517' : '#F2F2F7',
              },
            }}
          />
          </Stack>
        </TaskProvider>
      </ThemeProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
