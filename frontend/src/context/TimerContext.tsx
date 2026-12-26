import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

interface ActiveTimer {
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  finished: boolean;
}

interface TimerContextValue {
  timer: ActiveTimer | null;
  startTimer: (minutes: number, label: string) => void;
  togglePause: () => void;
  dismissTimer: () => void;
}

const TimerContext = createContext<TimerContextValue | undefined>(undefined);

function playKitchenChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 739.99, 880, 1174.66]; // Warm D major arpeggio
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.16;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.25, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  } catch {
    // Ignore audio context restriction errors
  }
}

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const [timer, setTimer] = useState<ActiveTimer | null>(null);

  useEffect(() => {
    if (!timer || !timer.running || timer.finished) return;
    const interval = window.setInterval(() => {
      setTimer((prev) => {
        if (!prev || !prev.running) return prev;
        if (prev.remainingSeconds <= 1) {
          playKitchenChime();
          return {
            ...prev,
            remainingSeconds: 0,
            running: false,
            finished: true,
          };
        }
        return {
          ...prev,
          remainingSeconds: prev.remainingSeconds - 1,
        };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timer?.running, timer?.finished]);

  const startTimer = useCallback((minutes: number, label: string) => {
    const secs = Math.max(1, Math.round(minutes * 60));
    setTimer({
      label,
      totalSeconds: secs,
      remainingSeconds: secs,
      running: true,
      finished: false,
    });
  }, []);

  const togglePause = useCallback(() => {
    setTimer((prev) => (prev && !prev.finished ? { ...prev, running: !prev.running } : prev));
  }, []);

  const dismissTimer = useCallback(() => {
    setTimer(null);
  }, []);

  return (
    <TimerContext.Provider value={{ timer, startTimer, togglePause, dismissTimer }}>
      {children}
    </TimerContext.Provider>
  );
}

export function useTimer() {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error('useTimer must be used inside TimerProvider');
  return ctx;
}
