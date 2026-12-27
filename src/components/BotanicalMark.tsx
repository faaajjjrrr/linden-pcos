import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { COLORS } from '../theme/tokens';

interface BotanicalMarkProps {
  size?: number;
  color?: string;
  accent?: string;
}

export function BotanicalMark({
  size = 28,
  color = COLORS.sage,
  accent = COLORS.terracotta,
}: BotanicalMarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 36 36" fill="none">
      <Path
        d="M18 31C18 31 6.5 23.8 6.5 14.2C6.5 9.6 10.6 5.5 18 5.5C25.4 5.5 29.5 9.6 29.5 14.2C29.5 23.8 18 31 18 31Z"
        stroke={color}
        strokeWidth={2}
        fill={COLORS.sageSoft}
      />
      <Path
        d="M18 28.5V11.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      <Path
        d="M18 21.5L12.5 17"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <Path
        d="M18 17.5L23.2 13.5"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <Circle cx={18} cy={8.5} r={2} fill={accent} />
    </Svg>
  );
}
