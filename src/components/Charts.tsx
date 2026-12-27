import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import { COLORS, FONTS } from '../theme/tokens';
import { CycleSpan } from '../utils/cycleEngine';
import { formatShortDate } from '../utils/dates';
import { SymptomStat } from '../utils/insightsEngine';

export function CycleBarChart({
  cycles,
  currentDay,
  medianLength,
}: {
  cycles: CycleSpan[];
  currentDay: number | null;
  medianLength: number | null;
}) {
  const recent = cycles.slice(-5);
  const items = [
    ...recent.map((c) => ({
      label: formatShortDate(c.startDate),
      days: c.lengthDays,
      ongoing: false,
    })),
    ...(currentDay !== null
      ? [{ label: 'Now', days: currentDay, ongoing: true }]
      : []),
  ];

  if (items.length === 0) {
    return (
      <Text style={styles.emptyChart}>
        Log full bleed days to visualize your cycle-gap history.
      </Text>
    );
  }

  const width = 320;
  const height = 166;
  const padLeft = 30;
  const padRight = 16;
  const padTop = 24;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(42, ...items.map((d) => d.days), medianLength ?? 0) + 6;
  const yOf = (v: number) => padTop + plotH - (v / maxVal) * plotH;
  const slotW = plotW / items.length;
  const barW = Math.min(34, slotW * 0.56);

  return (
    <View style={styles.svgWrap}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* 21-35 typical reference band */}
        <Rect
          x={padLeft}
          y={yOf(Math.min(35, maxVal))}
          width={plotW}
          height={Math.max(4, yOf(21) - yOf(Math.min(35, maxVal)))}
          fill={COLORS.sageSoft}
          opacity={0.75}
          rx={4}
        />
        <SvgText
          x={padLeft - 4}
          y={yOf(35) + 3}
          fontSize={9}
          fill={COLORS.inkFaint}
          textAnchor="end"
        >
          35
        </SvgText>
        <SvgText
          x={padLeft - 4}
          y={yOf(21) + 3}
          fontSize={9}
          fill={COLORS.inkFaint}
          textAnchor="end"
        >
          21
        </SvgText>

        {/* Median line */}
        {medianLength !== null && (
          <Line
            x1={padLeft}
            x2={width - padRight}
            y1={yOf(medianLength)}
            y2={yOf(medianLength)}
            stroke={COLORS.sageDark}
            strokeWidth={1.2}
            strokeDasharray="4,4"
          />
        )}

        {/* Bars */}
        {items.map((item, idx) => {
          const cx = padLeft + slotW * idx + slotW / 2;
          const x = cx - barW / 2;
          const y = yOf(item.days);
          const h = Math.max(4, padTop + plotH - y);
          const fill = item.ongoing
            ? COLORS.terracotta
            : item.days > 35 || item.days < 21
              ? COLORS.ochre
              : COLORS.sage;

          return (
            <React.Fragment key={`${item.label}-${idx}`}>
              <Rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx={7}
                fill={fill}
                opacity={item.ongoing ? 0.85 : 0.92}
              />
              <Rect
                x={cx - 15}
                y={Math.max(2, y - 19)}
                width={30}
                height={14}
                rx={4}
                fill={COLORS.surface}
                opacity={0.94}
              />
              <SvgText
                x={cx}
                y={Math.max(12, y - 8)}
                fontSize={10}
                fontWeight="600"
                fill={COLORS.ink}
                textAnchor="middle"
              >
                {item.days}d
              </SvgText>
              <SvgText
                x={cx}
                y={height - 10}
                fontSize={9.5}
                fill={COLORS.inkMuted}
                textAnchor="middle"
              >
                {item.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
      <View style={styles.legendRow}>
        <LegendDot color={COLORS.sageSoft} label="21–35d guide band" bordered />
        {medianLength !== null && (
          <LegendDot color={COLORS.sageDark} label={`Median ${medianLength}d`} />
        )}
        <LegendDot color={COLORS.terracotta} label="Ongoing" />
      </View>
    </View>
  );
}

function LegendDot({
  color,
  label,
  bordered,
}: {
  color: string;
  label: string;
  bordered?: boolean;
}) {
  return (
    <View style={styles.legendItem}>
      <View
        style={[
          styles.legendSwatch,
          { backgroundColor: color },
          bordered && { borderWidth: 1, borderColor: COLORS.sageBorder },
        ]}
      />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

export function LabTrendChart({
  points,
  refMin,
  refMax,
  unit,
}: {
  points: { date: string; value: number }[];
  refMin?: number;
  refMax?: number;
  unit: string;
}) {
  if (points.length === 0) return null;

  const width = 300;
  const height = 112;
  const padL = 38;
  const padR = 26;
  const padT = 22;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const values = points.map((p) => p.value);
  const allVals = [...values];
  if (refMin !== undefined) allVals.push(refMin);
  if (refMax !== undefined) allVals.push(refMax);

  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = Math.max(1, rawMax - rawMin);
  const minY = Math.max(0, rawMin - span * 0.22);
  const maxY = rawMax + span * 0.22;
  const yOf = (v: number) => padT + plotH - ((v - minY) / (maxY - minY)) * plotH;

  const xOf = (idx: number) =>
    points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i)} ${yOf(p.value)}`)
    .join(' ');

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      {refMin !== undefined && refMax !== undefined && (
        <Rect
          x={padL}
          y={yOf(refMax)}
          width={plotW}
          height={Math.max(4, yOf(refMin) - yOf(refMax))}
          fill={COLORS.sageSoft}
          rx={4}
        />
      )}
      <SvgText x={padL - 8} y={yOf(maxY) + 6} fontSize={8.5} fill={COLORS.inkFaint} textAnchor="end">
        {Math.round(maxY * 10) / 10}
      </SvgText>
      <SvgText x={padL - 8} y={yOf(minY)} fontSize={8.5} fill={COLORS.inkFaint} textAnchor="end">
        {Math.round(minY * 10) / 10}
      </SvgText>

      {points.length > 1 && (
        <Path
          d={linePath}
          stroke={COLORS.sageDark}
          strokeWidth={2.2}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {points.map((pt, i) => {
        const outOfRange =
          (refMin !== undefined && pt.value < refMin) ||
          (refMax !== undefined && pt.value > refMax);
        const anchor =
          points.length > 1 && i === 0
            ? 'start'
            : points.length > 1 && i === points.length - 1
              ? 'end'
              : 'middle';
        return (
          <React.Fragment key={`${pt.date}-${i}`}>
            <Circle
              cx={xOf(i)}
              cy={yOf(pt.value)}
              r={4.5}
              fill={outOfRange ? COLORS.terracotta : COLORS.sage}
              stroke={COLORS.white}
              strokeWidth={1.6}
            />
            <SvgText
              x={xOf(i)}
              y={Math.max(11, yOf(pt.value) - 9)}
              fontSize={9.5}
              fontWeight="600"
              fill={COLORS.ink}
              textAnchor={anchor}
            >
              {pt.value}{points.length <= 2 ? ` ${unit}` : ''}
            </SvgText>
            <SvgText
              x={xOf(i)}
              y={height - 6}
              fontSize={9}
              fill={COLORS.inkMuted}
              textAnchor={anchor}
            >
              {formatShortDate(pt.date)}
            </SvgText>
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

export function SymptomFrequencyBars({ stats }: { stats: SymptomStat[] }) {
  if (stats.length === 0) {
    return (
      <Text style={styles.emptyChart}>
        No symptoms logged in this window yet.
      </Text>
    );
  }

  return (
    <View style={styles.symList}>
      {stats.slice(0, 6).map((stat) => (
        <View key={stat.key} style={styles.symRow}>
          <View style={styles.symHead}>
            <Text style={styles.symName}>{stat.label}</Text>
            <Text style={styles.symMeta}>
              {stat.daysLogged}d · {stat.pctOfLogs}% · avg {stat.avgSeverity}/3
            </Text>
          </View>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${Math.max(8, Math.min(100, stat.pctOfLogs))}%`,
                  backgroundColor:
                    stat.avgSeverity >= 2 ? COLORS.terracotta : COLORS.sage,
                },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  svgWrap: {
    width: '100%',
  },
  emptyChart: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    color: COLORS.inkMuted,
    paddingVertical: 14,
    textAlign: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 4,
    justifyContent: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendSwatch: {
    width: 9,
    height: 9,
    borderRadius: 3,
  },
  legendText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  symList: {
    gap: 12,
  },
  symRow: {
    gap: 5,
  },
  symHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  symName: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.ink,
  },
  symMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
  },
  barTrack: {
    height: 9,
    borderRadius: 99,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 99,
  },
});
