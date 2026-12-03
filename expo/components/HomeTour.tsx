/**
 * HomeTour — 初回登録のあと、ホームで1回だけ出す操作の案内。PRD §6.5.2。
 *
 * 9ボタンの先頭を指して、タップ (クイック記録) と長押し (くわしく記録) の2つだけを、
 * 吹き出しの「次へ」で順に読んでもらう。何も記録しない。
 */
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { QUICK_LOG_TOKENS } from '@/components/QuickLogSection';
import { Callout, Spotlight, useTheme, type SpotlightRect } from '@/design-system';
import { useT } from '@/hooks/useT';
import { useAppState } from '@/providers/app-state-provider';
import { homeTourTargetRef } from '@/utils/home-tour';

const STEPS = ['tap', 'hold'] as const;
/** ホームが現れてから幕を出すまでの待ち (画面の入場が落ち着くのを待つ) */
const START_DELAY_MS = 600;
/** キーの位置が取れるまでの測り直し */
const MEASURE_RETRY_MS = 120;
const MEASURE_RETRIES = 20;

export function HomeTour() {
  const t = useTheme();
  const tr = useT();
  const { width, height } = useWindowDimensions();
  const { settings, updateSettingsValues } = useAppState();
  const [stepIndex, setStepIndex] = useState<number | null>(null);

  // 登録を終えて、ホームに着いてから始める (途中の画面の下で始まらないように、ホームが手前にあるときだけ)
  const pending =
    settings.homeTourPending === true &&
    settings.onboardingCompleted === true &&
    !!settings.healthConnectSeenAtISO;
  useFocusEffect(
    useCallback(() => {
      if (!pending) return;
      const timer = setTimeout(() => setStepIndex((i) => i ?? 0), START_DELAY_MS);
      return () => clearTimeout(timer);
    }, [pending]),
  );
  const active = pending && stepIndex !== null;

  const rootRef = useRef<React.ComponentRef<typeof View>>(null);
  const [hole, setHole] = useState<SpotlightRect | null>(null);
  useEffect(() => {
    if (!active) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const measure = () => {
      rootRef.current?.measureInWindow((rootX, rootY) => {
        homeTourTargetRef.current?.measureInWindow((x, y, w, h) => {
          if (w > 0 && h > 0) setHole({ x: x - rootX, y: y - rootY, width: w, height: h });
        });
      });
      // 横の面のばねが落ち着くまで、何度か測り直して追いかける
      tries += 1;
      if (tries < MEASURE_RETRIES) timer = setTimeout(measure, MEASURE_RETRY_MS);
    };
    timer = setTimeout(measure, 0);
    return () => clearTimeout(timer);
  }, [active, width, height]);

  const step = STEPS[stepIndex ?? 0];
  const isLast = stepIndex === STEPS.length - 1;
  const next = () => {
    if (isLast) updateSettingsValues({ homeTourPending: false });
    setStepIndex(isLast ? null : (i) => (i ?? 0) + 1);
  };

  return (
    // 測る基準にするため、案内が無いときも置いておく (指は通す)
    <View ref={rootRef} style={StyleSheet.absoluteFill} pointerEvents="box-none" collapsable={false}>
      {active && hole ? (
        <Spotlight hole={hole} holeRadius={QUICK_LOG_TOKENS.buttonRadius} testID="home-tour">
          <View
            style={[styles.callout, { height: hole.y - t.spacing['2'], left: t.spacing['4'], right: t.spacing['4'] }]}
            pointerEvents="box-none"
          >
            <Callout
              key={step}
              visible
              meta={`${(stepIndex ?? 0) + 1} / ${STEPS.length}`}
              title={tr(`homeTour.${step}.title`)}
              titleSize="heading"
              message={tr(`homeTour.${step}.message`)}
              action={{
                label: tr(isLast ? 'homeTour.done' : 'homeTour.next'),
                onPress: next,
                testID: 'home-tour-next',
              }}
              arrowOffset={hole.x + hole.width / 2 - t.spacing['4']}
              testID={`home-tour-${step}`}
            />
          </View>
        </Spotlight>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  callout: { position: 'absolute', top: 0, justifyContent: 'flex-end' },
});
