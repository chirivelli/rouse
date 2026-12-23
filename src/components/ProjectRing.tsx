import React from 'react';
import { StyleSheet, View } from 'react-native';

import { usePalette } from '../theme/theme';

interface ProjectRingProps {
  /** Completion ratio from 0 to 1 */
  progress: number;
  size?: number;
  color?: string;
}

/**
 * Things-style circular pie-progress ring for Projects.
 */
export function ProjectRing({ progress, size = 20, color }: ProjectRingProps) {
  const p = usePalette();
  const clamped = Math.max(0, Math.min(1, progress));
  const stroke = color ?? (clamped > 0 ? p.blue : p.inkTertiary);
  const inner = Math.max(8, size - 6);
  const half = inner / 2;

  const rightDeg = Math.min(180, clamped * 360);
  const leftDeg = Math.max(0, clamped * 360 - 180);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.6,
        borderColor: stroke,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {clamped > 0 && (
        <View
          style={{
            width: inner,
            height: inner,
            borderRadius: half,
            overflow: 'hidden',
          }}
        >
          {/* Right half */}
          <View
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              width: half,
              height: inner,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: inner,
                height: inner,
                position: 'absolute',
                left: -half,
                transform: [{ rotate: `${rightDeg - 180}deg` }],
              }}
            >
              <View
                style={{
                  position: 'absolute',
                  right: 0,
                  width: half,
                  height: inner,
                  backgroundColor: stroke,
                }}
              />
            </View>
          </View>

          {/* Left half (when > 50%) */}
          {leftDeg > 0 && (
            <View
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: half,
                height: inner,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: inner,
                  height: inner,
                  position: 'absolute',
                  left: 0,
                  transform: [{ rotate: `${leftDeg - 180}deg` }],
                }}
              >
                <View
                  style={{
                    position: 'absolute',
                    left: 0,
                    width: half,
                    height: inner,
                    backgroundColor: stroke,
                  }}
                />
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

export const _unused = StyleSheet.create({});
