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
}

export function Checkbox({
  checked,
  onPress,
  disabled,
  size = 20,
  label,
}: CheckboxProps) {
  const p = usePalette();
  const scale = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.78, duration: 70, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 4, tension: 180, useNativeDriver: true }),
    ]).start();
    onPress?.();
  };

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
          backgroundColor: checked ? p.blue : 'transparent',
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
