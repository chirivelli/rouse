import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTasks } from '../store/taskStore';
import { usePalette } from '../theme/theme';

const EXAMPLES = [
  'Check the oven in 12m',
  'Call Maya tomorrow at 10am',
  'Airport train Fri 6:30am snooze 10m',
];

export function EmptyState({
  title,
  copy,
  showExamples = false,
}: {
  title: string;
  copy: string;
  showExamples?: boolean;
}) {
  const p = usePalette();
  const { startDraftTask } = useTasks();

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: p.inkSecondary }]}>{title}</Text>
      <Text style={[styles.copy, { color: p.inkTertiary }]}>{copy}</Text>
      {showExamples && (
        <View style={styles.examples}>
          {EXAMPLES.map((draft) => (
            <Pressable
              key={draft}
              onPress={() => void startDraftTask({ title: draft })}
              style={({ pressed }) => [
                styles.example,
                { backgroundColor: p.sunken, opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Ionicons name="sparkles" size={13} color={p.blue} />
              <Text style={[styles.exampleText, { color: p.ink }]}>{draft}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, paddingTop: 36, gap: 8 },
  title: { fontSize: 17, fontWeight: '600' },
  copy: { fontSize: 15, lineHeight: 21 },
  examples: { marginTop: 10, gap: 8, alignItems: 'flex-start' },
  example: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  exampleText: { fontSize: 15 },
});
