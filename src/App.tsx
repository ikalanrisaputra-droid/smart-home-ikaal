import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  LayoutDashboard,
  Loader2,
  Mic,
  Send,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ConnectionBanner } from './components/ConnectionBanner';
import { DigitalTwinViewport } from './components/DigitalTwinViewport';
import { LampControlCard } from './components/LampControlCard';
import { NodeMcuGeneratorPanel } from './components/NodeMcuGeneratorPanel';
import { TemperatureCard } from './components/TemperatureCard';
import { TopicSettingsPanel } from './components/TopicSettingsPanel';
import { useSmartHomeMqtt } from './hooks/useSmartHomeMqtt';
import { useVoiceControl } from './hooks/useVoiceControl';
import type { LampId } from './types/mqtt';
import type { VoiceActionResult } from './utils/voiceCommandParser';

type ActiveView = 'digital_twin' | 'dashboard';

export default function App() {
  const {
    brokerUrl,
    topicPrefix,
    connectionStatus,
    connectionError,
    publishError,
    lamps,
    temperature,
    targetTemperature,
    sendLampCommand,
    sendTargetTemperature,
    publishTemperatureTest,
    updateTopicPrefix,
    reconnectNow,
  } = useSmartHomeMqtt();

  const [activeView, setActiveView] = useState<ActiveView>('digital_twin');
  const [showSettings, setShowSettings] = useState(false);
  const isConnected = connectionStatus === 'connected';

  // Unified Digital Twin & local fallback state synced with MQTT broker
  const [previewLamp1, setPreviewLamp1] = useState<'ON' | 'OFF'>('ON');
  const [previewLamp2, setPreviewLamp2] = useState<'ON' | 'OFF'>('ON');
  const [previewTargetTemp, setPreviewTargetTemp] = useState<number>(24.0);

  useEffect(() => {
    if (lamps.lampu1.status !== null) {
      setPreviewLamp1(lamps.lampu1.status);
    }
  }, [lamps.lampu1.status]);

  useEffect(() => {
    if (lamps.lampu2.status !== null) {
      setPreviewLamp2(lamps.lampu2.status);
    }
  }, [lamps.lampu2.status]);

  useEffect(() => {
    if (targetTemperature.value !== null) {
      setPreviewTargetTemp(targetTemperature.value);
    }
  }, [targetTemperature.value]);

  const handleControlLamp = useCallback(
    (lampId: LampId, nextState: 'ON' | 'OFF') => {
      if (lampId === 'lampu1') {
        setPreviewLamp1(nextState);
      } else {
        setPreviewLamp2(nextState);
      }
      if (isConnected) {
        sendLampCommand(lampId, nextState);
      }
    },
    [isConnected, sendLampCommand]
  );

  const handleControlTargetTemp = useCallback(
    (nextTemp: number) => {
      const clamped = Math.min(30, Math.max(16, Math.round(nextTemp * 2) / 2));
      setPreviewTargetTemp(clamped);
      if (isConnected) {
        sendTargetTemperature(clamped);
      }
    },
    [isConnected, sendTargetTemperature]
  );

  const handleVoiceCommand = useCallback(
    (action: VoiceActionResult) => {
      if (action.type === 'lamp') {
        action.targets.forEach((lampId) => {
          handleControlLamp(lampId, action.command);
        });
      } else if (action.type === 'ac_set') {
        handleControlTargetTemp(action.temperature);
      } else if (action.type === 'ac_delta') {
        handleControlTargetTemp(previewTargetTemp + action.delta);
      } else if (action.type === 'view') {
        setActiveView(action.view);
      } else if (action.type === 'assistant_actions') {
        if (action.lamp1Command) {
          handleControlLamp('lampu1', action.lamp1Command);
        }
        if (action.lamp2Command) {
          handleControlLamp('lampu2', action.lamp2Command);
        }
        if (typeof action.targetTemperature === 'number') {
          handleControlTargetTemp(action.targetTemperature);
        }
        if (action.switchView) {
          setActiveView(action.switchView);
        }
      }
    },
    [handleControlLamp, handleControlTargetTemp, previewTargetTemp]
  );

  const [textCommandInput, setTextCommandInput] = useState('');

  const {
    isSupported: isVoiceSupported,
    isListening,
    isTranscribing,
    isThinking,
    isSpeaking,
    isAwake,
    voiceModeLabel,
    panelOpen: isVoicePanelOpen,
    speechReplyEnabled,
    setSpeechReplyEnabled,
    interimTranscript,
    lastTranscript,
    statusMessage: voiceStatusMessage,
    ignoredMessage: voiceIgnoredMessage,
    errorMessage: voiceErrorMessage,
    toggleListening,
    submitTextCommand,
    dismissFeedback,
  } = useVoiceControl({
    onCommand: handleVoiceCommand,
    smartHomeContext: {
      lamp1Status: previewLamp1,
      lamp2Status: previewLamp2,
      roomTemperature: temperature.value,
      targetTemperature: previewTargetTemp,
      connectionStatus,
      activeView,
    },
  });

  const handleTextCommandSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!textCommandInput.trim()) return;
    submitTextCommand(textCommandInput);
    setTextCommandInput('');
  };

  const containerWidthClass =
    activeView === 'digital_twin' ? 'max-w-6xl' : 'max-w-3xl';

  return (
    <div className="min-h-screen bg-[#0C0907] text-[#F5EFEA]">
      <div
        className={`mx-auto px-4 py-5 sm:px-6 sm:py-6 transition-[max-width] duration-200 ${containerWidthClass}`}
      >
        {/* 1. Header & Banner Status Koneksi */}
        <header className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F5EFEA] whitespace-nowrap shrink-0">
                Panel Kontrol Smart Home
              </h1>
              <p className="mt-0.5 text-xs text-[#A69586]">
                Pembuat:{' '}
                <span className="font-semibold text-[#E5D9CE]">
                  IKAL ANRI SAPUTRA
                </span>
                <span className="mx-2 text-[#4E3C2E]" aria-hidden="true">
                  ·
                </span>
                Pembimbing:{' '}
                <span className="font-semibold text-[#E5D9CE]">
                  PAK UCOK S.KOM., M.T.
                </span>
              </p>
            </div>

            {/* View Switcher + Voice Control + Topic Settings */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                role="tablist"
                aria-label="Mode Tampilan"
                className="inline-flex rounded-lg border border-[#34281F] bg-[#17120F] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'digital_twin'}
                  onClick={() => setActiveView('digital_twin')}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'digital_twin'
                      ? 'bg-[#9A5826] text-white'
                      : 'text-[#C4B6A8] hover:text-white'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Digital Twin 3D</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'dashboard'}
                  onClick={() => setActiveView('dashboard')}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'dashboard'
                      ? 'bg-[#9A5826] text-white'
                      : 'text-[#C4B6A8] hover:text-white'
                  }`}
                >
                  <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Panel &amp; NodeMCU</span>
                </button>
              </div>

              <button
                type="button"
                onClick={toggleListening}
                disabled={isTranscribing || isThinking}
                aria-pressed={isListening}
                title={
                  isVoiceSupported
                    ? 'Panggil "Nuke" untuk mengendalikan perangkat atau bertanya apa saja'
                    : 'Buka panel asisten suara Nuke'
                }
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4945A] ${
                  isListening
                    ? 'border-[#D4945A] bg-[#9A5826] text-white hover:bg-[#AD652D]'
                    : isTranscribing || isThinking
                    ? 'cursor-wait border-[#6E4526] bg-[#241810] text-[#E5D9CE]'
                    : isAwake
                    ? 'border-[#B0672E] bg-[#2B1B11] text-[#F5E6D8] hover:bg-[#382316]'
                    : 'border-[#34281F] bg-[#17120F] text-[#E5D9CE] hover:border-[#4F3B2D] hover:bg-[#221A15] hover:text-white'
                }`}
              >
                {isTranscribing || isThinking ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D4945A]" aria-hidden="true" />
                ) : isListening ? (
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                ) : (
                  <Mic
                    className="h-3.5 w-3.5 text-[#D4945A]"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isTranscribing
                    ? 'Nuke Memproses...'
                    : isThinking
                    ? 'Nuke Berpikir...'
                    : isListening
                    ? 'Selesai Bicara'
                    : isAwake
                    ? 'Nuke Siap · Bicara'
                    : 'Panggil Nuke'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettings((prev) => !prev)}
                aria-expanded={showSettings}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4945A] ${
                  showSettings
                    ? 'border-[#B0672E] bg-[#9A5826] text-white'
                    : 'border-[#34281F] bg-[#17120F] text-[#E5D9CE] hover:border-[#4F3B2D] hover:bg-[#221A15] hover:text-white'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pengaturan Topik</span>
              </button>
            </div>
          </div>

          <ConnectionBanner
            status={connectionStatus}
            brokerUrl={brokerUrl}
            errorMessage={connectionError}
            onReconnect={reconnectNow}
          />

          {/* Voice Control Live Status, Wake Word "Nuke" & Conversational Assistant */}
          {(isVoicePanelOpen ||
            isListening ||
            isTranscribing ||
            isThinking ||
            isAwake ||
            voiceStatusMessage ||
            voiceIgnoredMessage ||
            voiceErrorMessage) && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-lg border px-4 py-3 text-xs ${
                voiceErrorMessage && !isListening && !isTranscribing && !isThinking
                  ? 'border-amber-800/70 bg-amber-950/50 text-amber-200'
                  : voiceIgnoredMessage && !isListening && !isTranscribing && !isThinking
                  ? 'border-[#4A382B] bg-[#1A130F] text-[#D6C7B8]'
                  : isListening || isTranscribing || isThinking
                  ? 'border-[#B0672E] bg-[#241810] text-[#F5E6D8]'
                  : voiceStatusMessage
                  ? 'border-emerald-800/70 bg-emerald-950/50 text-emerald-100'
                  : 'border-[#34281F] bg-[#17120F] text-[#E5D9CE]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  {isTranscribing || isThinking ? (
                    <Loader2
                      className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#D4945A]"
                      aria-hidden="true"
                    />
                  ) : isListening ? (
                    <Mic
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#D4945A]"
                      aria-hidden="true"
                    />
                  ) : voiceErrorMessage ? (
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                      aria-hidden="true"
                    />
                  ) : voiceStatusMessage ? (
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Mic
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#D4945A]"
                      aria-hidden="true"
                    />
                  )}

                  <div className="min-w-0 leading-relaxed">
                    {isTranscribing ? (
                      <span className="font-semibold text-[#F5EFEA]">
                        Nuke sedang mendengarkan suara Anda...
                      </span>
                    ) : isThinking ? (
                      <span className="font-semibold text-[#F5EFEA]">
                        Nuke sedang memikirkan jawaban untuk &quot;{lastTranscript}&quot;...
                      </span>
                    ) : isListening ? (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-[#F5EFEA]">
                          {interimTranscript
                            ? `"${interimTranscript}"`
                            : isAwake
                            ? 'Nuke siap mendengarkan pertanyaan atau perintah Anda...'
                            : voiceModeLabel === 'gemini'
                            ? 'Merekam... panggil "Nuke" diikuti perintah atau pertanyaan apa saja.'
                            : 'Mendengarkan... panggil "Nuke" untuk memberi perintah atau bertanya.'}
                        </span>
                      </div>
                    ) : voiceErrorMessage ? (
                      <span>{voiceErrorMessage}</span>
                    ) : voiceIgnoredMessage ? (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {lastTranscript && (
                          <span className="font-mono text-[#D4945A]">
                            &quot;{lastTranscript}&quot;
                          </span>
                        )}
                        <span aria-hidden="true" className="text-[#6E5644]">
                          ·
                        </span>
                        <span>{voiceIgnoredMessage}</span>
                      </div>
                    ) : voiceStatusMessage ? (
                      <div className="space-y-1">
                        {lastTranscript && (
                          <div className="font-mono text-[11px] text-emerald-300/90">
                            Anda: &quot;{lastTranscript}&quot;
                          </div>
                        )}
                        <div className="font-medium text-emerald-100">
                          Nuke: {voiceStatusMessage}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#C4B6A8]">
                        Asisten <strong className="text-[#F5EFEA]">Nuke</strong> siap mengontrol rumah &amp; menjawab berbagai pertanyaan. Panggil nama &quot;Nuke&quot; terlebih dahulu.
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isSpeaking && (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-700/60 bg-emerald-900/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 whitespace-nowrap">
                      <Volume2 className="h-3 w-3" aria-hidden="true" />
                      <span>Nuke Menyahut...</span>
                    </span>
                  )}
                  {isAwake && !isSpeaking && (
                    <span className="rounded border border-[#B0672E]/60 bg-[#9A5826]/25 px-2 py-0.5 text-[11px] font-semibold text-[#F0B884] whitespace-nowrap">
                      Nuke Aktif
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setSpeechReplyEnabled((prev) => !prev)}
                    title={
                      speechReplyEnabled
                        ? 'Matikan respon suara Nuke'
                        : 'Aktifkan respon suara Nuke'
                    }
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-black/25 px-2 text-[11px] font-medium transition-colors hover:bg-black/45 whitespace-nowrap cursor-pointer"
                  >
                    {speechReplyEnabled ? (
                      <>
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Suara Nuke On</span>
                      </>
                    ) : (
                      <>
                        <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Suara Nuke Off</span>
                      </>
                    )}
                  </button>

                  {!isListening && !isTranscribing && !isThinking && (
                    <button
                      type="button"
                      onClick={dismissFeedback}
                      aria-label="Tutup panel kontrol suara Nuke"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-current/80 transition-colors hover:bg-black/30 hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Manual Text / Quick Command & Q&A Fallback Bar */}
              <div className="mt-2.5 flex flex-col gap-2 border-t border-white/10 pt-2.5">
                <form
                  onSubmit={handleTextCommandSubmit}
                  className="flex flex-1 items-center gap-2"
                >
                  <input
                    type="text"
                    value={textCommandInput}
                    onChange={(e) => setTextCommandInput(e.target.value)}
                    disabled={isThinking}
                    placeholder='Panggil Nuke: "Nuke, suhu kamar berapa?", "Nuke, nyalakan lampu 1", atau tanya apa saja...'
                    aria-label="Ketik perintah atau pertanyaan untuk Nuke"
                    className="h-8 w-full flex-1 rounded-md border border-[#3B2C22] bg-[#0C0907] px-2.5 text-xs text-[#F5EFEA] placeholder:text-[#7E6E61] focus:border-[#D4945A] focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={isThinking}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-[#B0672E] bg-[#9A5826] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#AD652D] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <Send className="h-3 w-3" aria-hidden="true" />
                    <span>Kirim</span>
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    'Nuke, nyalakan lampu 1',
                    'Nuke, suhu ruangan berapa?',
                    'Nuke, kenapa langit biru?',
                    'Nuke, kasih pantun lucu',
                    'Nuke, atur suhu AC 18',
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      disabled={isThinking}
                      onClick={() => submitTextCommand(sample)}
                      className="rounded-md border border-[#3B2C22] bg-[#100C0A] px-2 py-1 text-[11px] font-medium text-[#D6C7B8] transition-colors hover:border-[#6E4526] hover:text-white whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {publishError && (
            <p
              role="alert"
              className="rounded-lg border border-red-800/70 bg-red-950/60 px-4 py-2.5 text-xs font-medium text-red-200"
            >
              {publishError}
            </p>
          )}

          {showSettings && (
            <TopicSettingsPanel
              topicPrefix={topicPrefix}
              isConnected={isConnected}
              onUpdatePrefix={updateTopicPrefix}
              onPublishTemperatureTest={publishTemperatureTest}
            />
          )}
        </header>

        {/* Active View Content */}
        <main className="mt-4">
          {activeView === 'digital_twin' ? (
            <DigitalTwinViewport
              lamp1Status={previewLamp1}
              lamp2Status={previewLamp2}
              roomTemperature={temperature.value}
              targetTemperature={previewTargetTemp}
              isConnected={isConnected}
              onToggleLamp={handleControlLamp}
              onChangeTargetTemperature={handleControlTargetTemp}
            />
          ) : (
            <div className="space-y-4">
              {/* 2. Kartu Utama: Monitoring & Kontrol Suhu Ruangan */}
              <TemperatureCard
                topic={`${topicPrefix}/suhu`}
                targetTopic={`${topicPrefix}/suhu_target`}
                temperature={temperature}
                targetTemperature={{
                  ...targetTemperature,
                  value: targetTemperature.value ?? previewTargetTemp,
                }}
                isConnected={isConnected}
                onTargetTemperatureChange={handleControlTargetTemp}
              />

              {/* 3. Kartu Kontrol: Lampu 1 */}
              <LampControlCard
                name="Lampu 1"
                topic={`${topicPrefix}/lampu1`}
                device={lamps.lampu1}
                isConnected={isConnected}
                onCommand={(cmd) => handleControlLamp('lampu1', cmd)}
              />

              {/* 4. Kartu Kontrol: Lampu 2 */}
              <LampControlCard
                name="Lampu 2"
                topic={`${topicPrefix}/lampu2`}
                device={lamps.lampu2}
                isConnected={isConnected}
                onCommand={(cmd) => handleControlLamp('lampu2', cmd)}
              />

              {/* 5. Code Generator NodeMCU ESP8266 + Wiring Diagram + Ilustrasi */}
              <NodeMcuGeneratorPanel topicPrefix={topicPrefix} />
            </div>
          )}
        </main>

        <footer className="mt-6 space-y-3 border-t border-[#261D17] pt-4 text-xs text-[#A69586]">
          <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#2E221A] bg-[#140F0C] px-4 py-3 sm:grid-cols-2">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#8C7A6B]">
                Nama Pembuat
              </span>
              <p className="mt-0.5 font-semibold text-[#F5EFEA]">
                IKAL ANRI SAPUTRA
              </p>
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#8C7A6B]">
                Pembimbing
              </span>
              <p className="mt-0.5 font-semibold text-[#F5EFEA]">
                PAK UCOK S.KOM., M.T.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Namespace aktif:{' '}
              <code className="font-mono text-[#D6C7B8]">{topicPrefix}</code>
            </span>
            <span>MQTT WebSocket · QoS 1 Retain (Lampu &amp; AC) · QoS 0 (Suhu)</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
