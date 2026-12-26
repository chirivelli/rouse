import { Stack } from 'expo-router';
import React from 'react';

/**
 * Configures the native iOS UINavigationBar with a true native large title
 * that smoothly collapses into the inline navigation bar title on scroll.
 */
export function RemindersNavHeader({
  title,
  color,
}: {
  title: string;
  color?: string;
}) {
  return (
    <Stack.Screen
      options={{
        title,
        headerShown: true,
        headerLargeTitleEnabled: true,
        headerLargeTitleShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        headerLargeTitleStyle: color ? { color } : undefined,
      }}
    />
  );
}
