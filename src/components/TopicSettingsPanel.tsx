import { useState, type FormEvent } from 'react';
import { Check, Copy, RotateCcw, Send } from 'lucide-react';
import { DEFAULT_TOPIC_PREFIX } from '../hooks/useSmartHomeMqtt';

interface TopicSettingsPanelProps {
  topicPrefix: string;
  isConnected: boolean;
  onUpdatePrefix: (nextPrefix: string) => string;
  onPublishTemperatureTest: (value: number) => boolean;
}

export function TopicSettingsPanel({
  topicPrefix,
  isConnected,
  onUpdatePrefix,
  onPublishTemperatureTest,
}: TopicSettingsPanelProps) {
  const [prefixInput, setPrefixInput] = useState(topicPrefix);
  const [prefixSavedNote, setPrefixSavedNote] = useState<string | null>(null);
  const [testTempInput, setTestTempInput] = useState('28.5');
  const [testTempFeedback, setTestTempFeedback] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const handlePrefixSubmit = (e: FormEvent) => {
    e.preventDefault();
    const applied = onUpdatePrefix(prefixInput);
    setPrefixInput(applied);
    setPrefixSavedNote(`Prefix aktif diperbarui ke "${applied}"`);
    window.setTimeout(() => setPrefixSavedNote(null), 3000);
  };

  const handleResetPrefix = () => {
    const applied = onUpdatePrefix(DEFAULT_TOPIC_PREFIX);
    setPrefixInput(applied);
    setPrefixSavedNote(`Prefix dikembalikan ke default "${applied}"`);
    window.setTimeout(() => setPrefixSavedNote(null), 3000);
  };

  const handlePublishTest = (e: FormEvent) => {
    e.preventDefault();
    const num = Number(testTempInput.trim());
    if (testTempInput.trim() === '' || !Number.isFinite(num)) {
      setTestTempFeedback('Masukkan nilai angka suhu yang valid.');
      return;
    }
    const ok = onPublishTemperatureTest(num);
    if (ok) {
      setTestTempFeedback(`Terkirim ${num.toFixed(1)} °C ke ${topicPrefix}/suhu`);
      window.setTimeout(() => setTestTempFeedback(null), 3000);
    }
  };

  const mosquittoCommand = `mosquitto_pub -h broker.hivemq.com -p 1883 -t "${topicPrefix}/suhu" -m "29.4" -r`;

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(mosquittoCommand);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <section
      aria-labelledby="settings-heading"
      className="rounded-xl border border-[#2E231C] bg-[#17120F] p-6"
    >
      <h2
        id="settings-heading"
        className="text-base font-semibold tracking-[0.01em] text-[#F5EFEA]"
      >
        Konfigurasi Topik &amp; Uji Sensor
      </h2>
      <p className="mt-1 text-sm text-[#C4B6A8]">
        Gunakan prefix topik unik agar pesan tidak bertabrakan dengan pengguna
        lain di broker publik HiveMQ.
      </p>

      {/* Prefix customization */}
      <form onSubmit={handlePrefixSubmit} className="mt-5">
        <label
          htmlFor="topic-prefix-input"
          className="block text-xs font-semibold text-[#D6C7B8]"
        >
          Prefix Topik MQTT
        </label>
        <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <input
            id="topic-prefix-input"
            type="text"
            value={prefixInput}
            onChange={(e) => setPrefixInput(e.target.value)}
            placeholder={DEFAULT_TOPIC_PREFIX}
            className="min-h-[44px] w-full flex-1 rounded-lg border border-[#3B2C22] bg-[#100C0A] px-3.5 py-2 font-mono text-sm text-[#F5EFEA] placeholder:text-[#6B5D52] focus:border-[#D4945A] focus:outline-none"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#B0672E] bg-[#9A5826] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#AD652D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4945A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Terapkan Prefix
            </button>
            <button
              type="button"
              onClick={handleResetPrefix}
              title="Kembalikan ke prefix default"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#3B2C22] bg-[#100C0A] px-3.5 py-2 text-sm font-medium text-[#E5D9CE] transition-colors hover:border-[#6E4526] hover:bg-[#221A15] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4945A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>
        {prefixSavedNote && (
          <p className="mt-2 text-xs font-medium text-emerald-300">
            {prefixSavedNote}
          </p>
        )}
      </form>

      {/* Real MQTT temperature test publisher */}
      <div className="mt-6 border-t border-[#291F18] pt-5">
        <form onSubmit={handlePublishTest}>
          <label
            htmlFor="test-temp-input"
            className="block text-xs font-semibold text-[#D6C7B8]"
          >
            Kirim Data Suhu Uji via Broker ({topicPrefix}/suhu)
          </label>
          <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <input
                id="test-temp-input"
                type="number"
                step="0.1"
                value={testTempInput}
                onChange={(e) => setTestTempInput(e.target.value)}
                placeholder="28.5"
                className="min-h-[44px] w-full rounded-lg border border-[#3B2C22] bg-[#100C0A] px-3.5 py-2 pr-10 font-mono text-sm tabular-nums text-[#F5EFEA] focus:border-[#D4945A] focus:outline-none"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-[#A69586]">
                °C
              </span>
            </div>
            <button
              type="submit"
              disabled={!isConnected}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isConnected
                  ? 'cursor-pointer border-[#3B2C22] bg-[#221A15] text-[#F5EFEA] hover:border-[#6E4526] hover:bg-[#2E221A]'
                  : 'cursor-not-allowed border-[#241B15] bg-[#120E0B] text-[#57493F]'
              }`}
            >
              <Send className="h-3.5 w-3.5 text-[#D4945A]" aria-hidden="true" />
              Kirim Suhu Uji
            </button>
          </div>
          {testTempFeedback && (
            <p className="mt-2 text-xs font-medium text-[#D6C7B8]">
              {testTempFeedback}
            </p>
          )}
        </form>

        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#A69586]">
              Contoh perintah CLI (mosquitto_pub):
            </span>
            <button
              type="button"
              onClick={handleCopyCommand}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#D4945A] hover:text-[#E5AC77] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedCmd ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Salin Perintah</span>
                </>
              )}
            </button>
          </div>
          <pre className="mt-1.5 overflow-x-auto rounded-lg border border-[#2A2019] bg-[#100C0A] px-3 py-2 font-mono text-xs text-[#D6C7B8]">
            {mosquittoCommand}
          </pre>
        </div>
      </div>
    </section>
  );
}
