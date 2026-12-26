import { BellRing, Pause, Play, Timer, X } from 'lucide-react';
import { useTimer } from '../context/TimerContext';

function formatClock(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function FloatingTimer() {
  const { timer, togglePause, dismissTimer } = useTimer();
  if (!timer) return null;

  return (
    <div
      className={`no-print fixed right-4 bottom-20 md:bottom-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border transition-all ${
        timer.finished
          ? 'bg-[var(--accent-terracotta)] text-white border-transparent animate-bounce'
          : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-warm)]'
      }`}
    >
      {timer.finished ? (
        <BellRing className="w-5 h-5 shrink-0" />
      ) : (
        <Timer className="w-5 h-5 text-[var(--accent-terracotta)] shrink-0" />
      )}

      <div className="min-w-0">
        <div className="text-[11px] font-medium opacity-80 truncate max-w-[160px]">
          {timer.label}
        </div>
        <div className="font-mono text-lg font-bold leading-tight">
          {timer.finished ? '¡Tiempo completado!' : formatClock(timer.remainingSeconds)}
        </div>
      </div>

      {!timer.finished && (
        <button
          type="button"
          onClick={togglePause}
          className="p-2 rounded-xl bg-[var(--bg-subtle)] hover:opacity-80 transition cursor-pointer"
          aria-label={timer.running ? 'Pausar temporizador' : 'Reanudar temporizador'}
        >
          {timer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
      )}

      <button
        type="button"
        onClick={dismissTimer}
        className={`p-1.5 rounded-xl transition cursor-pointer ${
          timer.finished ? 'hover:bg-white/20' : 'hover:bg-[var(--bg-subtle)]'
        }`}
        aria-label="Cerrar temporizador"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
