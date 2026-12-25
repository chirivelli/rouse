import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { usePalette } from '../theme/theme';

/**
 * Dynamic calendar icon displaying today's day-of-month number,
 * visually matching the Ionicons `calendar` icon used for Upcoming.
 */
export function TodayCalendarIcon({
  size = 24,
  color,
  day,
}: {
  size?: number;
  color?: string;
  day?: number;
}) {
  const p = usePalette();
  const tint = color ?? p.star;
  const dayNum = day ?? new Date().getDate();

  // Proportions matched to Ionicons `calendar` glyph footprint (~86% of icon box)
  const box = Math.round(size * 0.88);
  const radius = Math.max(4, Math.round(box * 0.24));
  const headerH = Math.max(5, Math.round(box * 0.28));
  const ringW = Math.max(2, Math.round(box * 0.1));
  const ringH = Math.max(3, Math.round(box * 0.16));
  const fontSize = Math.max(9, Math.round(box * 0.5));

  return (
    <View
      style={[
        styles.outer,
        {
          width: size,
          height: size,
        },
      ]}
    >
      {/* Top binding pins */}
      <View
        style={[
          styles.ringsRow,
          {
            width: Math.round(box * 0.56),
            top: Math.max(0, Math.round((size - box) / 2) - Math.round(ringH * 0.35)),
          },
        ]}
      >
        <View
          style={{
            width: ringW,
            height: ringH,
            borderRadius: ringW / 2,
            backgroundColor: tint,
          }}
        />
        <View
          style={{
            width: ringW,
            height: ringH,
            borderRadius: ringW / 2,
            backgroundColor: tint,
          }}
        />
      </View>

      {/* Calendar frame */}
      <View
        style={[
          styles.frame,
          {
            width: box,
            height: box,
            borderRadius: radius,
            borderColor: tint,
            borderWidth: Math.max(1.5, box * 0.08),
          },
        ]}
      >
        <View style={{ height: headerH, backgroundColor: tint }} />
        <View style={styles.body}>
          <Text
            style={[
              styles.dayText,
              {
                color: tint,
                fontSize,
                lineHeight: fontSize + 1,
              },
            ]}
            allowFontScaling={false}
          >
            {dayNum}
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * Matching sibling calendar icon for Upcoming: same binding pins, solid header bar,
 * and crisp border as TodayCalendarIcon, with a subtle 3x2 dot grid inside.
 */
export function UpcomingCalendarIcon({
  size = 24,
  color,
}: {
  size?: number;
  color?: string;
}) {
  const p = usePalette();
  const tint = color ?? p.star;

  const box = Math.round(size * 0.88);
  const radius = Math.max(4, Math.round(box * 0.24));
  const headerH = Math.max(5, Math.round(box * 0.28));
  const ringW = Math.max(2, Math.round(box * 0.1));
  const ringH = Math.max(3, Math.round(box * 0.16));
  const dotSize = Math.max(2, Math.round(box * 0.12));
  const dotGap = Math.max(2, Math.round(box * 0.11));

  return (
    <View style={[styles.outer, { width: size, height: size }]}>
      <View
        style={[
          styles.ringsRow,
          {
            width: Math.round(box * 0.56),
            top: Math.max(0, Math.round((size - box) / 2) - Math.round(ringH * 0.35)),
          },
        ]}
      >
        <View
          style={{
            width: ringW,
            height: ringH,
            borderRadius: ringW / 2,
            backgroundColor: tint,
          }}
        />
        <View
          style={{
            width: ringW,
            height: ringH,
            borderRadius: ringW / 2,
            backgroundColor: tint,
          }}
        />
      </View>

      <View
        style={[
          styles.frame,
          {
            width: box,
            height: box,
            borderRadius: radius,
            borderColor: tint,
            borderWidth: Math.max(1.5, box * 0.08),
          },
        ]}
      >
        <View style={{ height: headerH, backgroundColor: tint }} />
        <View style={[styles.dotsBody, { gap: dotGap }]}>
          {[0, 1].map((row) => (
            <View key={row} style={[styles.dotsRow, { gap: dotGap }]}>
              {[0, 1, 2].map((col) => (
                <View
                  key={col}
                  style={{
                    width: dotSize,
                    height: dotSize,
                    borderRadius: dotSize / 2,
                    backgroundColor: tint,
                  }}
                />
              ))}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringsRow: {
    position: 'absolute',
    flexDirection: 'row',
    justifyContent: 'space-between',
    zIndex: 1,
  },
  frame: {
    overflow: 'hidden',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
});
