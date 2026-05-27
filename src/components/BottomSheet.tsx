import { useRef, useState, useEffect, useCallback, useMemo, createContext } from 'react';
import { motion, useMotionValue, animate, type PanInfo } from 'motion/react';

const HEADER_H = 48;
const PREVIEW_MIN = 80;
const SNAP_PEEK_H = 80;
const VELOCITY_THRESHOLD = 500;
const SNAP_SPRING = { type: 'spring' as const, visualDuration: 0.3, bounce: 0.1 };

interface BottomSheetContextValue {
  setChildDragActive: (active: boolean) => void;
}

export const BottomSheetContext = createContext<BottomSheetContextValue>({
  setChildDragActive: () => {},
});

function computeSnaps(viewportH: number) {
  const maxH = viewportH - HEADER_H - PREVIEW_MIN;
  const peekY = maxH - SNAP_PEEK_H;
  const halfY = Math.round(maxH * 0.5);
  return { maxH, peekY, halfY, fullY: 0, snaps: [peekY, halfY, 0] };
}

function findNearestSnap(currentY: number, velocityY: number, snaps: number[]): number {
  if (Math.abs(velocityY) > VELOCITY_THRESHOLD) {
    if (velocityY > 0) {
      // Flicking down (closing) — find next snap below (higher Y)
      return snaps.find(s => s > currentY) ?? snaps[0];
    } else {
      // Flicking up (opening) — find next snap above (lower Y)
      return [...snaps].reverse().find(s => s < currentY) ?? snaps[snaps.length - 1];
    }
  }
  let nearest = snaps[0];
  let minDist = Math.abs(currentY - snaps[0]);
  for (const snap of snaps) {
    const dist = Math.abs(currentY - snap);
    if (dist < minDist) {
      minDist = dist;
      nearest = snap;
    }
  }
  return nearest;
}

function computeVelocity(samples: { t: number; y: number }[]): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  // Look back ~50ms for velocity
  let ref = samples[samples.length - 2];
  for (let i = samples.length - 2; i >= 0; i--) {
    if (last.t - samples[i].t > 50) { ref = samples[i]; break; }
  }
  const dt = (last.t - ref.t) / 1000;
  if (dt < 0.001) return 0;
  return (last.y - ref.y) / dt;
}

interface BottomSheetProps {
  children: React.ReactNode;
}

export function BottomSheet({ children }: BottomSheetProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const childDragActive = useRef(false);
  const [snapIndex, setSnapIndex] = useState(0); // 0=peek, 1=half, 2=full

  const { maxH, peekY, snaps } = useMemo(() => computeSnaps(window.innerHeight), []);
  const sheetY = useMotionValue(peekY);

  // Recalculate snap points on viewport resize
  useEffect(() => {
    const onResize = () => {
      const { snaps: newSnaps } = computeSnaps(window.innerHeight);
      animate(sheetY, newSnaps[snapIndex], SNAP_SPRING);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [snapIndex, sheetY]);

  // Handle drag on the sheet handle
  const onHandlePan = useCallback((_: unknown, info: PanInfo) => {
    const newY = Math.max(0, Math.min(peekY, sheetY.get() + info.delta.y));
    sheetY.set(newY);
  }, [peekY, sheetY]);

  const onHandlePanEnd = useCallback((_: unknown, info: PanInfo) => {
    const target = findNearestSnap(sheetY.get(), info.velocity.y, snaps);
    animate(sheetY, target, SNAP_SPRING);
    setSnapIndex(snaps.indexOf(target));
  }, [snaps, sheetY]);

  // Scroll/drag conflict handling on the scroll container
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let lastY = 0;
    let decided = false;
    let mode: 'scroll' | 'drag' = 'scroll';
    const velocitySamples: { t: number; y: number }[] = [];

    const onStart = (e: TouchEvent) => {
      lastY = e.touches[0].clientY;
      decided = false;
      mode = 'scroll';
      velocitySamples.length = 0;
    };

    const onMove = (e: TouchEvent) => {
      if (childDragActive.current) return;

      const y = e.touches[0].clientY;
      const delta = y - lastY;

      if (!decided) {
        decided = true;
        const currentSnap = snaps.indexOf(findNearestSnap(sheetY.get(), 0, snaps));

        if (currentSnap !== 2) {
          // Not at full — always drag sheet
          mode = 'drag';
        } else if (el.scrollTop <= 0 && delta > 0) {
          // At full, scroll at top, pulling down — drag sheet
          mode = 'drag';
        } else {
          mode = 'scroll';
        }
      }

      // Mid-scroll handoff: scrolled to top and pulling down
      if (mode === 'scroll' && el.scrollTop <= 0 && delta > 0) {
        mode = 'drag';
      }

      if (mode === 'drag') {
        e.preventDefault();
        const newY = Math.max(0, Math.min(peekY, sheetY.get() + delta));
        sheetY.set(newY);
        velocitySamples.push({ t: performance.now(), y });
      }

      lastY = y;
    };

    const onEnd = () => {
      if (mode === 'drag') {
        const v = computeVelocity(velocitySamples);
        const target = findNearestSnap(sheetY.get(), v, snaps);
        animate(sheetY, target, SNAP_SPRING);
        setSnapIndex(snaps.indexOf(target));
      }
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
    };
  }, [snaps, peekY, sheetY]);

  const contextValue = useMemo(() => ({
    setChildDragActive: (active: boolean) => { childDragActive.current = active; },
  }), []);

  return (
    <BottomSheetContext.Provider value={contextValue}>
      <motion.div
        className="bottom-sheet"
        style={{ y: sheetY, height: maxH }}
      >
        <motion.div
          className="sheet-handle"
          onPan={onHandlePan}
          onPanEnd={onHandlePanEnd}
        >
          <div className="sheet-handle-bar" />
        </motion.div>

        <div ref={scrollRef} className="sheet-scroll-container">
          {children}
        </div>
      </motion.div>
    </BottomSheetContext.Provider>
  );
}
