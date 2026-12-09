import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { ConnectionBanner } from './components/ConnectionBanner';
import { LampControlCard } from './components/LampControlCard';
import { NodeMcuGeneratorPanel } from './components/NodeMcuGeneratorPanel';
import { TemperatureCard } from './components/TemperatureCard';
import { TopicSettingsPanel } from './components/TopicSettingsPanel';
import { useSmartHomeMqtt } from './hooks/useSmartHomeMqtt';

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

  const [showSettings, setShowSettings] = useState(false);
  const isConnected = connectionStatus === 'connected';

  return (
    <div className="min-h-screen bg-[#0C0907] text-[#F5EFEA]">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        {/* 1. Header & Banner Status Koneksi */}
        <header className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F5EFEA] text-balance">
              Panel Kontrol Smart Home
            </h1>

            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              aria-expanded={showSettings}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4945A] ${
                showSettings
                  ? 'border-[#B0672E] bg-[#9A5826] text-white'
                  : 'border-[#34281F] bg-[#17120F] text-[#E5D9CE] hover:border-[#4F3B2D] hover:bg-[#221A15] hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pengaturan Topik</span>
            </button>
          </div>

          <ConnectionBanner
            status={connectionStatus}
            brokerUrl={brokerUrl}
            errorMessage={connectionError}
            onReconnect={reconnectNow}
          />

          {publishError && (
            <p
              role="alert"
              className="rounded-lg border border-red-800/70 bg-red-950/60 px-4 py-2.5 text-xs font-medium text-red-200"
            >
              {publishError}
            </p>
          )}
        </header>

        {/* Main Single-Column Dashboard Stack */}
        <main className="mt-6 space-y-4">
          {/* 2. Kartu Utama: Monitoring & Kontrol Suhu Ruangan */}
          <TemperatureCard
            topic={`${topicPrefix}/suhu`}
            targetTopic={`${topicPrefix}/suhu_target`}
            temperature={temperature}
            targetTemperature={targetTemperature}
            isConnected={isConnected}
            onTargetTemperatureChange={sendTargetTemperature}
          />

          {/* 3. Kartu Kontrol: Lampu 1 */}
          <LampControlCard
            name="Lampu 1"
            topic={`${topicPrefix}/lampu1`}
            device={lamps.lampu1}
            isConnected={isConnected}
            onCommand={(cmd) => sendLampCommand('lampu1', cmd)}
          />

          {/* 4. Kartu Kontrol: Lampu 2 */}
          <LampControlCard
            name="Lampu 2"
            topic={`${topicPrefix}/lampu2`}
            device={lamps.lampu2}
            isConnected={isConnected}
            onCommand={(cmd) => sendLampCommand('lampu2', cmd)}
          />

          {/* Pengaturan Prefix Topik & Uji Sensor */}
          {showSettings && (
            <TopicSettingsPanel
              topicPrefix={topicPrefix}
              isConnected={isConnected}
              onUpdatePrefix={updateTopicPrefix}
              onPublishTemperatureTest={publishTemperatureTest}
            />
          )}

          {/* 5. Code Generator NodeMCU ESP8266 */}
          <NodeMcuGeneratorPanel topicPrefix={topicPrefix} />
        </main>

        <footer className="mt-8 border-t border-[#261D17] pt-5 text-xs text-[#A69586]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Namespace aktif:{' '}
              <code className="font-mono text-[#D6C7B8]">{topicPrefix}</code>
            </span>
            <span>MQTT WebSocket · QoS 1 Retain (Lampu) · QoS 0 (Suhu)</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
