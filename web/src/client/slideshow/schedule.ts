import { type AnimationName, type ShowSetup } from './types';

/** Legacy transitionMs(): clamp(round(interval * 0.3), 320, 1000). */
export function transitionMs(intervalMs: number): number {
  return Math.max(320, Math.min(1000, Math.round(intervalMs * 0.3)));
}

/** The interval overlaps the wipe; the remaining time is the real dwell. */
export function nextDwellMs(intervalMs: number): number {
  return Math.max(400, intervalMs - transitionMs(intervalMs));
}

export interface ShowSchedule {
  animation: AnimationName;
  per: number;
  dur: number;
  dwell: number;
  wipe: number;
  first: number;
  cycle: number;
  tail: number;
  slots: number[];
  count: number;
  total: number;
}

/**
 * The timeline used by both the live studio and the exported video. The wave
 * family's wipe runs 1.15x longer because that is what the original CSS does.
 */
export function showSchedule(setup: Pick<ShowSetup, 'intervalMs' | 'animation' | 'photos'>): ShowSchedule {
  const per = Math.max(800, Number(setup?.intervalMs) || 5000);
  const dur = transitionMs(per);
  const dwell = nextDwellMs(per);
  const animation = setup?.animation || 'fade';
  const wipe = animation === 'wave' ? Math.round(dur * 1.15) : dur;
  const count = Math.max(1, setup?.photos?.length || 1);
  const cycle = wipe + dwell;
  const tail = Math.min(900, dwell);
  const slots: number[] = [];
  for (let i = 0; i < count; i += 1) slots.push(i === 0 ? 0 : per + (i - 1) * cycle);
  return {
    animation,
    per,
    dur,
    dwell,
    wipe,
    first: per,
    cycle,
    tail,
    slots,
    count,
    total: per + (count - 1) * cycle + tail,
  };
}
