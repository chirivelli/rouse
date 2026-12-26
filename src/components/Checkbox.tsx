import React, { useRef } from 'react';
import { Animated, Pressable } from 'react-native';

import { usePalette } from '../theme/theme';
import { AppIcon } from './AppIcon';

interface CheckboxProps {
  checked: boolean;
  onPress?: () => void;
  disabled?: boolean;
  size?: number;
  label?: string;
  variant?: 'square' | 'circle';
  accentColor?: string;
}

export function Checkbox({
  checked,
  onPress,
  disabled,
  size = 20,
  label,
  variant = 'square',
  accentColor,
}: CheckboxProps) {
  const p = usePalette();
  const scale = useRef(new Animated.Value(1)).current;
  const activeColor = accentColor ?? p.blue;

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.78, duration: 70, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 4, tension: 180, useNativeDriver: true }),
    ]).start();
    onPress?.();
  };

  if (variant === 'circle') {
    const uncheckedBorder = p.scheme === 'dark' ? '#636366' : '#C7C7CC';
    const innerDot = Math.round(size * 0.64);
    return (
      <Pressable
        onPress={handlePress}
        disabled={disabled}
        hitSlop={12}
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled }}
        accessibilityLabel={label}
      >
        <Animated.View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 1.5,
            borderColor: checked ? activeColor : uncheckedBorder,
            backgroundColor: 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale }],
          }}
        >
          {checked && (
            <Animated.View
              style={{
                width: innerDot,
                height: innerDot,
                borderRadius: innerDot / 2,
                backgroundColor: activeColor,
              }}
            />
          )}
        </Animated.View>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled}
      hitSlop={12}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
    >
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.26),
          borderWidth: checked ? 0 : 1.5,
          borderColor: p.checkbox,
          backgroundColor: checked ? activeColor : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale }],
        }}
      >
        {checked && (
          <AppIcon name="checkmark" size={Math.round(size * 0.68)} color="#FFFFFF" weight="bold" />
        )}
      </Animated.View>
    </Pressable>
  );
}
