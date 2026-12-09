import { AlertTriangle, Lightbulb, Loader2 } from 'lucide-react';
import type { LampDeviceState } from '../types/mqtt';

interface LampControlCardProps {
  name: string;
  topic: string;
  device: LampDeviceState;
  isConnected: boolean;
  onCommand: (command: 'ON' | 'OFF') => void;
}

function formatUpdatedTime(date: Date | null): string {
  if (!date) return 'Menunggu retained message';
  return `Sinkron broker: ${date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })}`;
}

export function LampControlCard({
  name,
  topic,
  device,
  isConnected,
  onCommand,
}: LampControlCardProps) {
  const isOn = device.status === 'ON';
  const isOff = device.status === 'OFF';
  const isSendingOn = device.pendingCommand === 'ON';
  const isSendingOff = device.pendingCommand === 'OFF';

  return (
    <section
      aria-label={`Kontrol ${name}`}
      className="rounded-xl border border-[#2E231C] bg-[#17120F] p-6"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        {/* Left side: Device name + status indicator + topic metadata */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150 ${
                isOn
                  ? 'border-emerald-700/80 bg-emerald-950/60 text-emerald-400'
                  : 'border-[#3B2C22] bg-[#100C0A] text-[#A69586]'
              }`}
              aria-hidden="true"
            >
              <Lightbulb className="h-4.5 w-4.5" />
            </div>

            <div className="flex items-center gap-2.5">
              <h3 className="text-base font-semibold tracking-[0.01em] text-[#F5EFEA]">
                {name}
              </h3>
              <span
                aria-label={`Status ${name}: ${device.status ?? 'Menunggu'}`}
                className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                  isOn
                    ? 'border-emerald-700/80 bg-emerald-950/70 text-emerald-300'
                    : isOff
                    ? 'border-[#3B2C22] bg-[#241C16] text-[#D6C7B8]'
                    : 'border-[#2E231C] bg-[#100C0A] text-[#A69586]'
                }`}
              >
                {device.status ?? 'MENUNGGU'}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A69586]">
            <code className="font-mono text-[#D6C7B8] break-all">{topic}</code>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatUpdatedTime(device.lastUpdated)}
            </span>
          </div>

          {device.invalidPayloadWarning && (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-amber-300">
              <AlertTriangle
                className="h-3.5 w-3.5 shrink-0 text-amber-400"
                aria-hidden="true"
              />
              <span>{device.invalidPayloadWarning}</span>
            </div>
          )}
        </div>

        {/* Right side: Separate ON and OFF action buttons */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!isConnected}
            onClick={() => onCommand('ON')}
            aria-pressed={isOn}
            className={`inline-flex min-h-[44px] min-w-[84px] items-center justify-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4945A] whitespace-nowrap shrink-0 ${
              !isConnected
                ? 'cursor-not-allowed border-[#241B15] bg-[#120E0B] text-[#57493F]'
                : isOn
                ? 'cursor-pointer border-emerald-600 bg-emerald-700 text-white hover:bg-emerald-600'
                : 'cursor-pointer border-[#3B2C22] bg-[#100C0A] text-[#E5D9CE] hover:border-emerald-700 hover:bg-emerald-950/60 hover:text-emerald-200'
            }`}
          >
            {isSendingOn && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            <span>ON</span>
          </button>

          <button
            type="button"
            disabled={!isConnected}
            onClick={() => onCommand('OFF')}
            aria-pressed={isOff}
            className={`inline-flex min-h-[44px] min-w-[84px] items-center justify-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4945A] whitespace-nowrap shrink-0 ${
              !isConnected
                ? 'cursor-not-allowed border-[#241B15] bg-[#120E0B] text-[#57493F]'
                : isOff
                ? 'cursor-pointer border-[#B0672E] bg-[#9A5826] text-white hover:bg-[#AD652D]'
                : 'cursor-pointer border-[#3B2C22] bg-[#100C0A] text-[#E5D9CE] hover:border-[#6E4526] hover:bg-[#221A15] hover:text-white'
            }`}
          >
            {isSendingOff && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            <span>OFF</span>
          </button>
        </div>
      </div>
    </section>
  );
}
