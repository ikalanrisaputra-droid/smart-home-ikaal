import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  RotateCcw,
} from 'lucide-react';
import { NodeMcuWiringDiagram } from './NodeMcuWiringDiagram';

interface NodeMcuGeneratorPanelProps {
  topicPrefix: string;
}

type SensorMode = 'dht11' | 'dht22' | 'simulation';
type RelayLogic = 'active_high' | 'active_low';

const DEFAULT_WIFI_SSID = 'kelas charlie';
const DEFAULT_WIFI_PASSWORD = '12345678';
const WIFI_SSID_STORAGE_KEY = 'smarthome_nodemcu_ssid';
const WIFI_PASS_STORAGE_KEY = 'smarthome_nodemcu_pass';

function escapeCppString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function getStoredValue(key: string, fallback: string): string {
  try {
    const saved = window.localStorage.getItem(key);
    if (saved !== null) return saved;
  } catch {
    // Ignore storage errors
  }
  return fallback;
}

export function NodeMcuGeneratorPanel({
  topicPrefix,
}: NodeMcuGeneratorPanelProps) {
  const [ssid, setSsid] = useState<string>(() =>
    getStoredValue(WIFI_SSID_STORAGE_KEY, DEFAULT_WIFI_SSID)
  );
  const [password, setPassword] = useState<string>(() =>
    getStoredValue(WIFI_PASS_STORAGE_KEY, DEFAULT_WIFI_PASSWORD)
  );
  const [showPassword, setShowPassword] = useState(false);
  const [sensorMode, setSensorMode] = useState<SensorMode>('dht11');
  const [relayLogic, setRelayLogic] = useState<RelayLogic>('active_high');
  const [copied, setCopied] = useState(false);

  const handleSsidChange = (next: string) => {
    setSsid(next);
    try {
      window.localStorage.setItem(WIFI_SSID_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const handlePasswordChange = (next: string) => {
    setPassword(next);
    try {
      window.localStorage.setItem(WIFI_PASS_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const handleResetWifi = () => {
    handleSsidChange(DEFAULT_WIFI_SSID);
    handlePasswordChange(DEFAULT_WIFI_PASSWORD);
  };

  const generatedCode = useMemo(() => {
    const safeSsid = escapeCppString(ssid);
    const safePassword = escapeCppString(password);
    const safePrefix = escapeCppString(topicPrefix);
    const onLevel = relayLogic === 'active_high' ? 'HIGH' : 'LOW';
    const offLevel = relayLogic === 'active_high' ? 'LOW' : 'HIGH';

    const dhtInclude =
      sensorMode === 'simulation'
        ? ''
        : `\n#include <DHT.h>\n\n#define DHTPIN D5\n#define DHTTYPE ${
            sensorMode === 'dht11' ? 'DHT11' : 'DHT22'
          }\nDHT dht(DHTPIN, DHTTYPE);`;

    const dhtSetup =
      sensorMode === 'simulation' ? '' : '\n  dht.begin();';

    const sensorReadSnippet =
      sensorMode === 'simulation'
        ? `    // Simulasi pembacaan suhu (ganti dengan sensor fisik jika tersedia)
    float suhu = 27.5 + (random(-15, 16) / 10.0);`
        : `    float suhu = dht.readTemperature();
    if (isnan(suhu)) {
      Serial.println("Gagal membaca sensor DHT!");
      return;
    }`;

    return `#include <ESP8266WiFi.h>
#include <PubSubClient.h>${dhtInclude}

// Konfigurasi Wi-Fi
const char* WIFI_SSID = "${safeSsid}";
const char* WIFI_PASS = "${safePassword}";

// Konfigurasi Broker & Topik MQTT
const char* MQTT_BROKER = "broker.hivemq.com";
const int MQTT_PORT = 1883;

const char* TOPIC_LAMPU_1 = "${safePrefix}/lampu1";
const char* TOPIC_LAMPU_2 = "${safePrefix}/lampu2";
const char* TOPIC_SUHU = "${safePrefix}/suhu";
const char* TOPIC_SUHU_TARGET = "${safePrefix}/suhu_target";

// Pin GPIO NodeMCU ESP8266
const int PIN_LAMPU_1 = D1; // GPIO 5
const int PIN_LAMPU_2 = D2; // GPIO 4

const int LEVEL_ON = ${onLevel};
const int LEVEL_OFF = ${offLevel};

WiFiClient espClient;
PubSubClient client(espClient);

unsigned long lastPublishMs = 0;
const unsigned long PUBLISH_INTERVAL_MS = 5000;
float targetSuhu = 24.0;

void setupWifi() {
  delay(10);
  Serial.println();
  Serial.print("Menghubungkan ke Wi-Fi: ");
  Serial.println(WIFI_SSID);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.print("Wi-Fi terhubung! IP: ");
  Serial.println(WiFi.localIP());
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  String message = "";
  for (unsigned int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  message.trim();

  String topicStr = String(topic);
  Serial.print("Pesan masuk [");
  Serial.print(topicStr);
  Serial.print("]: ");
  Serial.println(message);

  if (topicStr == TOPIC_LAMPU_1) {
    if (message.equalsIgnoreCase("ON")) {
      digitalWrite(PIN_LAMPU_1, LEVEL_ON);
    } else if (message.equalsIgnoreCase("OFF")) {
      digitalWrite(PIN_LAMPU_1, LEVEL_OFF);
    }
  } else if (topicStr == TOPIC_LAMPU_2) {
    if (message.equalsIgnoreCase("ON")) {
      digitalWrite(PIN_LAMPU_2, LEVEL_ON);
    } else if (message.equalsIgnoreCase("OFF")) {
      digitalWrite(PIN_LAMPU_2, LEVEL_OFF);
    }
  } else if (topicStr == TOPIC_SUHU_TARGET) {
    float nextTarget = message.toFloat();
    if (nextTarget >= 16.0 && nextTarget <= 30.0) {
      targetSuhu = nextTarget;
      Serial.print("Target suhu diperbarui: ");
      Serial.print(targetSuhu, 1);
      Serial.println(" C");
    }
  }
}

void reconnectMqtt() {
  while (!client.connected()) {
    String clientId = "NodeMCU_SmartHome_" + String(ESP.getChipId(), HEX);
    Serial.print("Menghubungkan ke broker MQTT...");

    if (client.connect(clientId.c_str())) {
      Serial.println("Terhubung!");
      client.subscribe(TOPIC_LAMPU_1, 1);
      client.subscribe(TOPIC_LAMPU_2, 1);
      client.subscribe(TOPIC_SUHU_TARGET, 1);
    } else {
      Serial.print("Gagal, rc=");
      Serial.print(client.state());
      Serial.println(" coba lagi dalam 3 detik...");
      delay(3000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_LAMPU_1, OUTPUT);
  pinMode(PIN_LAMPU_2, OUTPUT);
  digitalWrite(PIN_LAMPU_1, LEVEL_OFF);
  digitalWrite(PIN_LAMPU_2, LEVEL_OFF);${dhtSetup}

  setupWifi();
  client.setServer(MQTT_BROKER, MQTT_PORT);
  client.setCallback(mqttCallback);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    setupWifi();
  }

  if (!client.connected()) {
    reconnectMqtt();
  }
  client.loop();

  unsigned long now = millis();
  if (now - lastPublishMs >= PUBLISH_INTERVAL_MS) {
    lastPublishMs = now;
${sensorReadSnippet}

    String payloadSuhu = String(suhu, 1);
    client.publish(TOPIC_SUHU, payloadSuhu.c_str(), true);

    Serial.print("Suhu dikirim: ");
    Serial.print(payloadSuhu);
    Serial.print(" C | Target: ");
    Serial.print(targetSuhu, 1);
    Serial.println(" C");
  }
}
`;
  }, [ssid, password, topicPrefix, sensorMode, relayLogic]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleDownloadIno = () => {
    const blob = new Blob([generatedCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'nodemcu_smarthome.ino';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-labelledby="nodemcu-generator-heading"
      className="rounded-xl border border-[#2E231C] bg-[#17120F] p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2
            id="nodemcu-generator-heading"
            className="text-base font-semibold tracking-[0.01em] text-[#F5EFEA]"
          >
            Code Generator NodeMCU (ESP8266)
          </h2>
          <p className="mt-1 text-sm text-[#C4B6A8]">
            Buat sketsa Arduino IDE siap unggah yang langsung sinkron dengan
            topik MQTT dashboard ini.
          </p>
        </div>
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#3B2C22] bg-[#100C0A] text-[#D4945A]"
          aria-hidden="true"
        >
          <Code2 className="h-5 w-5" />
        </div>
      </div>

      {/* Wi-Fi Credentials Form */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="nodemcu-wifi-ssid"
            className="block text-xs font-semibold text-[#D6C7B8]"
          >
            Nama Wi-Fi (SSID)
          </label>
          <input
            id="nodemcu-wifi-ssid"
            type="text"
            value={ssid}
            onChange={(e) => handleSsidChange(e.target.value)}
            placeholder={DEFAULT_WIFI_SSID}
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#3B2C22] bg-[#100C0A] px-3.5 py-2 font-mono text-sm text-[#F5EFEA] placeholder:text-[#6B5D52] focus:border-[#D4945A] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="nodemcu-wifi-password"
            className="block text-xs font-semibold text-[#D6C7B8]"
          >
            Password Wi-Fi
          </label>
          <div className="relative mt-1.5">
            <input
              id="nodemcu-wifi-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => handlePasswordChange(e.target.value)}
              placeholder={DEFAULT_WIFI_PASSWORD}
              className="min-h-[44px] w-full rounded-lg border border-[#3B2C22] bg-[#100C0A] px-3.5 py-2 pr-11 font-mono text-sm text-[#F5EFEA] placeholder:text-[#6B5D52] focus:border-[#D4945A] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? 'Sembunyikan password' : 'Tampilkan password'
              }
              className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-[#A69586] transition-colors hover:bg-[#221A15] hover:text-[#F5EFEA] cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Hardware Options: Sensor Mode & Relay Logic */}
      <div className="mt-4 flex flex-col gap-4 border-t border-[#291F18] pt-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap gap-4">
          <div>
            <span className="block text-xs font-semibold text-[#D6C7B8]">
              Sensor Suhu (Pin D5)
            </span>
            <div className="mt-1.5 inline-flex rounded-lg border border-[#34281F] bg-[#100C0A] p-1">
              {(
                [
                  { id: 'dht11', label: 'DHT11' },
                  { id: 'dht22', label: 'DHT22' },
                  { id: 'simulation', label: 'Simulasi' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setSensorMode(option.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sensorMode === option.id
                      ? 'bg-[#9A5826] text-white'
                      : 'text-[#C4B6A8] hover:text-white'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#D6C7B8]">
              Logika Relay (D1 &amp; D2)
            </span>
            <div className="mt-1.5 inline-flex rounded-lg border border-[#34281F] bg-[#100C0A] p-1">
              {(
                [
                  { id: 'active_high', label: 'Active HIGH' },
                  { id: 'active_low', label: 'Active LOW' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setRelayLogic(option.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    relayLogic === option.id
                      ? 'bg-[#9A5826] text-white'
                      : 'text-[#C4B6A8] hover:text-white'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetWifi}
          className="inline-flex min-h-[38px] items-center gap-1.5 self-start rounded-lg border border-[#3B2C22] bg-[#100C0A] px-3 py-1.5 text-xs font-medium text-[#D6C7B8] transition-colors hover:border-[#6E4526] hover:bg-[#221A15] hover:text-white whitespace-nowrap shrink-0 cursor-pointer sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Wi-Fi Default
        </button>
      </div>

      {/* Wiring Diagram NodeMCU ESP8266 */}
      <NodeMcuWiringDiagram
        sensorMode={sensorMode}
        relayLogic={relayLogic}
      />

      {/* Generated Arduino Sketch Output */}
      <div className="mt-6 border-t border-[#291F18] pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#A69586]">
            <span>Library:</span>
            <code className="font-mono text-[#D6C7B8]">ESP8266WiFi</code>
            <span aria-hidden="true">·</span>
            <code className="font-mono text-[#D6C7B8]">PubSubClient</code>
            {sensorMode !== 'simulation' && (
              <>
                <span aria-hidden="true">·</span>
                <code className="font-mono text-[#D6C7B8]">DHT</code>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#3B2C22] bg-[#100C0A] px-3 py-1.5 text-xs font-semibold text-[#E5D9CE] transition-colors hover:border-[#6E4526] hover:bg-[#221A15] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#D4945A]" aria-hidden="true" />
                  <span>Salin Kode</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadIno}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#B0672E] bg-[#9A5826] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#AD652D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unduh .ino</span>
            </button>
          </div>
        </div>

        <pre className="mt-2.5 max-h-96 overflow-auto rounded-lg border border-[#2A2019] bg-[#0A0705] p-4 font-mono text-xs leading-relaxed text-[#E5D9CE]">
          <code>{generatedCode}</code>
        </pre>
      </div>
    </section>
  );
}
