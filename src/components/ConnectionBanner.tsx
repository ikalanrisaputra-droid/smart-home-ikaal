import { Loader2, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import type { ConnectionStatus } from '../types/mqtt';

interface ConnectionBannerProps {
  status: ConnectionStatus;
  brokerUrl: string;
  errorMessage: string | null;
  onReconnect: () => void;
}

export function ConnectionBanner({
  status,
  brokerUrl,
  errorMessage,
  onReconnect,
}: ConnectionBannerProps) {
  const hostLabel = brokerUrl.replace(/^wss?:\/\//, '').split('/')[0];

  if (status === 'connected') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-800/70 bg-emerald-950/50 px-4 py-3 text-emerald-100"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Wifi
            className="h-4 w-4 shrink-0 text-emerald-400"
            aria-hidden="true"
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
            <span className="font-semibold text-emerald-200">Terhubung</span>
            <span aria-hidden="true" className="text-emerald-700">
              ·
            </span>
            <span className="font-mono text-xs text-emerald-300/90 truncate">
              {hostLabel}
            </span>
          </div>
        </div>
        <span className="text-xs font-medium text-emerald-300 whitespace-nowrap shrink-0">
          WebSocket Secure (WSS)
        </span>
      </div>
    );
  }

  if (status === 'connecting') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#6E4526] bg-[#241810] px-4 py-3 text-[#F5E6D8]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin text-[#D4945A]"
            aria-hidden="true"
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
            <span className="font-semibold text-[#F5E6D8]">Menghubungkan</span>
            <span aria-hidden="true" className="text-[#7C5232]">
              ·
            </span>
            <span className="font-mono text-xs text-[#D6BFA9] truncate">
              {hostLabel}
            </span>
          </div>
        </div>
        <span className="text-xs text-[#D6BFA9] whitespace-nowrap shrink-0">
          Menyiapkan sesi MQTT
        </span>
      </div>
    );
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-800/70 bg-red-950/60 px-4 py-3 text-red-100"
    >
      <div className="flex items-center gap-3 min-w-0">
        <WifiOff className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
            <span className="font-semibold text-red-200">Terputus / Error</span>
            <span aria-hidden="true" className="text-red-800">
              ·
            </span>
            <span className="text-xs text-red-200/90">
              Mencoba menghubungkan ulang otomatis setiap 3 detik
            </span>
          </div>
          {errorMessage && (
            <p className="mt-0.5 text-xs text-red-300 truncate">{errorMessage}</p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onReconnect}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-red-700 bg-red-900/50 px-3 py-1.5 text-xs font-semibold text-red-100 transition-colors hover:bg-red-900/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Hubungkan Ulang
      </button>
    </div>
  );
}
