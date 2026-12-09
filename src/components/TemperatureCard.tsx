import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Minus,
  Plus,
  Thermometer,
} from 'lucide-react';
import type { TargetTemperatureState, TemperatureState } from '../types/mqtt';

interface TemperatureCardProps {
  topic: string;
  targetTopic: string;
  temperature: TemperatureState;
  targetTemperature: TargetTemperatureState;
  isConnected: boolean;
  onTargetTemperatureChange: (value: number) => void;
}

const MIN_TEMP = 16;
const MAX_TEMP = 30;
const STEP_TEMP = 0.5;
const DEFAULT_SLIDER_TEMP = 24;

function formatTime(date: Date | null): string {
  if (!date) return 'Belum ada data diterima';
  return `Terakhir diperbarui: ${date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })}`;
}

function formatTargetSyncTime(date: Date | null): string {
  if (!date) return 'Menunggu retained message';
  return `Sinkron broker: ${date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })}`;
}

export function TemperatureCard({
  topic,
  targetTopic,
  temperature,
  targetTemperature,
  isConnected,
  onTargetTemperatureChange,
}: TemperatureCardProps) {
  const hasValue = temperature.value !== null;
  const formattedTemperature = hasValue ? temperature.value!.toFixed(1) : '--';

  const [isDragging, setIsDragging] = useState(false);
  const [draftTarget, setDraftTarget] = useState<number>(
    targetTemperature.value ?? DEFAULT_SLIDER_TEMP
  );
  const debounceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isDragging && targetTemperature.value !== null) {
      setDraftTarget(
        Math.min(MAX_TEMP, Math.max(MIN_TEMP, targetTemperature.value))
      );
    }
  }, [isDragging, targetTemperature.value]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const displayedTarget = isDragging
    ? draftTarget
    : targetTemperature.pendingValue ??
      targetTemperature.value ??
      draftTarget;

  const sliderProgressPercent =
    ((displayedTarget - MIN_TEMP) / (MAX_TEMP - MIN_TEMP)) * 100;

  const commitTargetValue = (val: number) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const clamped = Math.min(
      MAX_TEMP,
      Math.max(MIN_TEMP, Math.round(val * 2) / 2)
    );
    setDraftTarget(clamped);
    onTargetTemperatureChange(clamped);
  };

  const handleSliderChange = (rawVal: number) => {
    setDraftTarget(rawVal);
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      if (!isDragging) {
        commitTargetValue(rawVal);
      }
    }, 220);
  };

  const handleStep = (delta: number) => {
    if (!isConnected) return;
    const base =
      targetTemperature.pendingValue ??
      targetTemperature.value ??
      draftTarget;
    commitTargetValue(base + delta);
  };

  const isSyncingTarget = targetTemperature.pendingValue !== null;
  const hasConfirmedTarget = targetTemperature.value !== null;

  return (
    <section
      aria-labelledby="temperature-heading"
      className="rounded-xl border border-[#2E231C] bg-[#17120F] p-6"
    >
      {/* Top: Real-time room temperature monitoring */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            id="temperature-heading"
            className="text-base font-semibold tracking-[0.01em] text-[#F5EFEA]"
          >
            Monitoring Suhu Ruangan
          </h2>
          <p className="mt-1 text-sm text-[#C4B6A8]">
            Pembacaan sensor suhu ruangan secara real-time melalui MQTT.
          </p>
        </div>
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#3B2C22] bg-[#100C0A] text-[#D4945A]"
          aria-hidden="true"
        >
          <Thermometer className="h-5 w-5" />
        </div>
      </div>

      <div className="mt-6 flex items-baseline gap-2">
        <span
          className={`font-mono text-4xl sm:text-5xl font-semibold tabular-nums tracking-tight ${
            hasValue ? 'text-[#F5EFEA]' : 'text-[#6B5D52]'
          }`}
          data-testid="temperature-value"
        >
          {formattedTemperature}
        </span>
        <span className="font-mono text-2xl sm:text-3xl font-medium text-[#D4945A]">
          °C
        </span>
      </div>

      {temperature.invalidPayloadWarning && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 text-xs text-amber-300"
        >
          <AlertTriangle
            className="h-3.5 w-3.5 shrink-0 text-amber-400"
            aria-hidden="true"
          />
          <span>
            {temperature.invalidPayloadWarning} — menampilkan nilai valid
            terakhir.
          </span>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#A69586]">
        <span>
          Topik sensor:{' '}
          <code className="font-mono text-[#D6C7B8]">{topic}</code>
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums text-[#C4B6A8]">
          {formatTime(temperature.lastUpdated)}
        </span>
      </div>

      {/* Bottom: Room temperature control slider */}
      <div className="mt-6 border-t border-[#291F18] pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <label
              htmlFor="target-temperature-slider"
              className="text-sm font-semibold tracking-[0.01em] text-[#F5EFEA]"
            >
              Kontrol Target Suhu Ruangan
            </label>
            <p className="mt-0.5 text-xs text-[#A69586]">
              Geser slider atau gunakan tombol +/- untuk mengatur suhu target
              (16–30 °C).
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isSyncingTarget && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-[#D4945A]"
                aria-hidden="true"
              />
            )}
            <span
              className={`inline-flex items-center rounded-md border px-2.5 py-1 font-mono text-sm font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                hasConfirmedTarget || isDragging || isSyncingTarget
                  ? 'border-[#B0672E] bg-[#9A5826] text-white'
                  : 'border-[#34281F] bg-[#221A15] text-[#D6C7B8]'
              }`}
              data-testid="target-temperature-value"
            >
              {displayedTarget.toFixed(1)} °C
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            disabled={!isConnected || displayedTarget <= MIN_TEMP}
            onClick={() => handleStep(-STEP_TEMP)}
            aria-label="Turunkan target suhu 0.5 derajat"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#3B2C22] bg-[#100C0A] text-[#E5D9CE] transition-colors hover:border-[#6E4526] hover:bg-[#221A15] hover:text-white disabled:cursor-not-allowed disabled:border-[#241B15] disabled:bg-[#120E0B] disabled:text-[#57493F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4945A] cursor-pointer"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="flex-1">
            <input
              id="target-temperature-slider"
              type="range"
              min={MIN_TEMP}
              max={MAX_TEMP}
              step={STEP_TEMP}
              value={displayedTarget}
              disabled={!isConnected}
              onPointerDown={() => setIsDragging(true)}
              onPointerUp={(e) => {
                setIsDragging(false);
                commitTargetValue(Number(e.currentTarget.value));
              }}
              onPointerCancel={() => setIsDragging(false)}
              onKeyUp={(e) => {
                if (
                  e.key === 'ArrowLeft' ||
                  e.key === 'ArrowRight' ||
                  e.key === 'ArrowUp' ||
                  e.key === 'ArrowDown' ||
                  e.key === 'Home' ||
                  e.key === 'End'
                ) {
                  commitTargetValue(Number(e.currentTarget.value));
                }
              }}
              onChange={(e) => handleSliderChange(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #9A5826 0%, #D4945A ${sliderProgressPercent}%, #2E231C ${sliderProgressPercent}%, #2E231C 100%)`,
              }}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4945A]"
            />
            <div className="mt-2 flex items-center justify-between font-mono text-xs tabular-nums text-[#8F7F71]">
              <span>16.0 °C</span>
              <span>23.0 °C</span>
              <span>30.0 °C</span>
            </div>
          </div>

          <button
            type="button"
            disabled={!isConnected || displayedTarget >= MAX_TEMP}
            onClick={() => handleStep(STEP_TEMP)}
            aria-label="Naikkan target suhu 0.5 derajat"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#3B2C22] bg-[#100C0A] text-[#E5D9CE] transition-colors hover:border-[#6E4526] hover:bg-[#221A15] hover:text-white disabled:cursor-not-allowed disabled:border-[#241B15] disabled:bg-[#120E0B] disabled:text-[#57493F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4945A] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {targetTemperature.invalidPayloadWarning && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 text-xs text-amber-300"
          >
            <AlertTriangle
              className="h-3.5 w-3.5 shrink-0 text-amber-400"
              aria-hidden="true"
            />
            <span>{targetTemperature.invalidPayloadWarning}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#A69586]">
          <span>
            Topik target:{' '}
            <code className="font-mono text-[#D6C7B8]">{targetTopic}</code>
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[#C4B6A8]">
            {formatTargetSyncTime(targetTemperature.lastUpdated)}
          </span>
        </div>
      </div>
    </section>
  );
}
