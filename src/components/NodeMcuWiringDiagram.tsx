import { useState } from 'react';
import { Cpu } from 'lucide-react';

interface NodeMcuWiringDiagramProps {
  sensorMode: 'dht11' | 'dht22' | 'simulation';
  relayLogic: 'active_high' | 'active_low';
}

const HARDWARE_ILLUSTRATION_SRC =
  '/src/assets/images/nodemcu_hardware_setup_1796798596745.jpg';

export function NodeMcuWiringDiagram({
  sensorMode,
  relayLogic,
}: NodeMcuWiringDiagramProps) {
  const [imageError, setImageError] = useState(false);
  const isSimulation = sensorMode === 'simulation';
  const sensorLabel = sensorMode === 'dht22' ? 'DHT22' : 'DHT11';
  const relayModeLabel =
    relayLogic === 'active_high' ? 'Active HIGH' : 'Active LOW';

  const pinRows = [
    {
      mcuPin: 'D1 (GPIO5)',
      target: 'Relay IN1',
      purpose: 'Kontrol Lampu 1',
      note: `Logika ${relayModeLabel}`,
    },
    {
      mcuPin: 'D2 (GPIO4)',
      target: 'Relay IN2',
      purpose: 'Kontrol Lampu 2',
      note: `Logika ${relayModeLabel}`,
    },
    {
      mcuPin: 'D5 (GPIO14)',
      target: isSimulation ? 'Tidak terhubung' : `${sensorLabel} DATA`,
      purpose: 'Pembacaan Suhu',
      note: isSimulation
        ? 'Mode simulasi aktif'
        : 'Tambah resistor pull-up 10kΩ jika sensor 4-pin polos',
    },
    {
      mcuPin: 'VIN (5V)',
      target: 'Relay VCC',
      purpose: 'Catu Daya Relay',
      note: 'Sumber 5V dari USB NodeMCU',
    },
    {
      mcuPin: '3V3',
      target: isSimulation ? 'Tidak terhubung' : `${sensorLabel} VCC`,
      purpose: 'Catu Daya Sensor',
      note: 'Tegangan 3.3V stabil',
    },
    {
      mcuPin: 'GND',
      target: isSimulation ? 'Relay GND' : `Relay GND & ${sensorLabel} GND`,
      purpose: 'Ground Bersama',
      note: 'Wajib terhubung ke semua modul',
    },
  ];

  return (
    <div className="mt-6 border-t border-[#291F18] pt-5">
      {/* Realistic Hardware Prototype Illustration */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-[0.01em] text-[#F5EFEA]">
            Ilustrasi Realistik Perangkat
          </h3>
          <span className="text-xs text-[#A69586]">
            NodeMCU ESP8266 · Sensor Suhu {sensorLabel} · Relay 2-Channel · 2x Lampu
          </span>
        </div>

        <figure className="mt-3 overflow-hidden rounded-lg border border-[#2A2019] bg-[#0A0705]">
          {!imageError ? (
            <img
              src={HARDWARE_ILLUSTRATION_SRC}
              alt="Ilustrasi realistik rangkaian perangkat keras NodeMCU ESP8266 yang terhubung dengan sensor suhu DHT11, modul relay 2-channel, dan dua lampu LED di atas meja kerja"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="aspect-video w-full object-cover"
            />
          ) : (
            <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-[#120D0A] px-4 text-center">
              <Cpu className="h-8 w-8 text-[#D4945A]" aria-hidden="true" />
              <p className="text-sm font-medium text-[#E5D9CE]">
                Purwarupa NodeMCU ESP8266, Relay 2-Channel &amp; Sensor Suhu
              </p>
              <p className="text-xs text-[#A69586]">
                Gunakan skema wiring di bawah sebagai panduan perakitan kabel.
              </p>
            </div>
          )}
          <figcaption className="border-t border-[#261D17] bg-[#100C0A] px-3.5 py-2 text-xs text-[#A69586]">
            Contoh tata letak perakitan fisik NodeMCU ESP8266 ke modul sensor suhu
            dan modul relay 2-channel untuk mengendalikan Lampu 1 dan Lampu 2.
          </figcaption>
        </figure>
      </div>

      {/* Schematic SVG Wiring Diagram */}
      <div className="mt-6 border-t border-[#291F18] pt-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-[0.01em] text-[#F5EFEA]">
            Wiring Diagram NodeMCU ESP8266
          </h3>
          <p className="mt-0.5 text-xs text-[#A69586]">
            Skema koneksi pin otomatis menyesuaikan pilihan sensor dan logika
            relay di atas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A69586]">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-3 rounded-xs bg-[#E07A5F]"
              aria-hidden="true"
            />
            <span>Daya (5V/3.3V)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-3 rounded-xs bg-[#9CA3AF]"
              aria-hidden="true"
            />
            <span>GND</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-3 rounded-xs bg-[#34D399]"
              aria-hidden="true"
            />
            <span>D1 (Lampu 1)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-3 rounded-xs bg-[#D4945A]"
              aria-hidden="true"
            />
            <span>D2 (Lampu 2)</span>
          </span>
          {!isSimulation && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-3 rounded-xs bg-[#FBBF24]"
                aria-hidden="true"
              />
              <span>D5 (Suhu)</span>
            </span>
          )}
        </div>
      </div>

      {/* Crisp Schematic SVG */}
      <div className="mt-3 overflow-x-auto rounded-lg border border-[#2A2019] bg-[#0A0705] p-3">
        <svg
          viewBox="0 0 760 390"
          role="img"
          aria-label="Diagram pengkabelan NodeMCU ESP8266 ke modul relay 2-channel dan sensor suhu DHT"
          className="h-auto w-full min-w-[560px]"
        >
          {/* Subtle schematic grid dots */}
          <defs>
            <pattern
              id="wiring-grid"
              width="20"
              height="20"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1" cy="1" r="0.8" fill="#261D17" />
            </pattern>
          </defs>
          <rect width="760" height="390" fill="url(#wiring-grid)" rx="6" />

          {/* NodeMCU ESP8266 Board */}
          <g>
            <rect
              x="36"
              y="36"
              width="214"
              height="318"
              rx="10"
              fill="#17120F"
              stroke="#4A382B"
              strokeWidth="1.5"
            />
            {/* Micro USB Port */}
            <rect
              x="113"
              y="26"
              width="60"
              height="16"
              rx="3"
              fill="#2E231C"
              stroke="#6E523D"
              strokeWidth="1.2"
            />
            <text
              x="143"
              y="37"
              textAnchor="middle"
              fill="#C4B6A8"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              USB 5V
            </text>

            {/* ESP-12E RF Shield */}
            <rect
              x="64"
              y="62"
              width="92"
              height="104"
              rx="4"
              fill="#1E1814"
              stroke="#3B2C22"
              strokeWidth="1.2"
            />
            <text
              x="110"
              y="108"
              textAnchor="middle"
              fill="#D4945A"
              fontSize="11"
              fontWeight="600"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              NodeMCU
            </text>
            <text
              x="110"
              y="124"
              textAnchor="middle"
              fill="#A69586"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              ESP8266
            </text>

            {/* NodeMCU Pin Labels & Pads (Right Header) */}
            {[
              { y: 100, label: 'VIN (5V)', color: '#E07A5F' },
              { y: 135, label: '3V3', color: '#E07A5F' },
              { y: 170, label: 'GND', color: '#9CA3AF' },
              { y: 220, label: 'D1 (GPIO5)', color: '#34D399' },
              { y: 255, label: 'D2 (GPIO4)', color: '#D4945A' },
              { y: 295, label: 'D5 (GPIO14)', color: '#FBBF24' },
            ].map((pin) => (
              <g key={pin.label}>
                <text
                  x="236"
                  y={pin.y + 4}
                  textAnchor="end"
                  fill="#E5D9CE"
                  fontSize="11"
                  fontWeight="500"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pin.label}
                </text>
                <circle
                  cx="250"
                  cy={pin.y}
                  r="4.5"
                  fill="#0A0705"
                  stroke={pin.color}
                  strokeWidth="2"
                />
              </g>
            ))}
          </g>

          {/* Relay 2-Channel Module (Top Right) */}
          <g>
            <rect
              x="480"
              y="42"
              width="244"
              height="156"
              rx="10"
              fill="#17120F"
              stroke="#4A382B"
              strokeWidth="1.5"
            />
            <text
              x="602"
              y="66"
              textAnchor="middle"
              fill="#F5EFEA"
              fontSize="12"
              fontWeight="600"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Modul Relay 2-Channel
            </text>
            <text
              x="602"
              y="81"
              textAnchor="middle"
              fill="#A69586"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              5V · {relayModeLabel}
            </text>

            {/* Relay Input Pins */}
            {[
              { y: 80, label: 'VCC', color: '#E07A5F' },
              { y: 110, label: 'GND', color: '#9CA3AF' },
              { y: 140, label: 'IN1', color: '#34D399' },
              { y: 170, label: 'IN2', color: '#D4945A' },
            ].map((pin) => (
              <g key={pin.label}>
                <circle
                  cx="480"
                  cy={pin.y}
                  r="4.5"
                  fill="#0A0705"
                  stroke={pin.color}
                  strokeWidth="2"
                />
                <text
                  x="492"
                  y={pin.y + 4}
                  textAnchor="start"
                  fill="#E5D9CE"
                  fontSize="11"
                  fontWeight="500"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pin.label}
                </text>
              </g>
            ))}

            {/* Relay Output Channel Blocks */}
            <rect
              x="576"
              y="98"
              width="132"
              height="36"
              rx="6"
              fill="#100C0A"
              stroke="#2E231C"
              strokeWidth="1"
            />
            <text
              x="642"
              y="115"
              textAnchor="middle"
              fill="#34D399"
              fontSize="10.5"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              CH1 → Lampu 1
            </text>
            <text
              x="642"
              y="128"
              textAnchor="middle"
              fill="#A69586"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              COM / NO
            </text>

            <rect
              x="576"
              y="144"
              width="132"
              height="36"
              rx="6"
              fill="#100C0A"
              stroke="#2E231C"
              strokeWidth="1"
            />
            <text
              x="642"
              y="161"
              textAnchor="middle"
              fill="#D4945A"
              fontSize="10.5"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              CH2 → Lampu 2
            </text>
            <text
              x="642"
              y="174"
              textAnchor="middle"
              fill="#A69586"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              COM / NO
            </text>
          </g>

          {/* DHT11 / DHT22 Sensor Module (Bottom Right) */}
          <g opacity={isSimulation ? 0.38 : 1}>
            <rect
              x="480"
              y="224"
              width="244"
              height="136"
              rx="10"
              fill="#17120F"
              stroke="#4A382B"
              strokeWidth="1.5"
              strokeDasharray={isSimulation ? '5 4' : undefined}
            />
            <text
              x="602"
              y="248"
              textAnchor="middle"
              fill="#F5EFEA"
              fontSize="12"
              fontWeight="600"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              {isSimulation ? 'Sensor Suhu (Nonaktif)' : `Sensor ${sensorLabel}`}
            </text>
            <text
              x="602"
              y="264"
              textAnchor="middle"
              fill="#A69586"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {isSimulation ? 'Mode Simulasi' : '3.3V · Digital 1-Wire'}
            </text>

            {/* DHT Pins */}
            {[
              { y: 265, label: 'VCC', color: '#E07A5F' },
              { y: 300, label: 'DATA', color: '#FBBF24' },
              { y: 335, label: 'GND', color: '#9CA3AF' },
            ].map((pin) => (
              <g key={pin.label}>
                <circle
                  cx="480"
                  cy={pin.y}
                  r="4.5"
                  fill="#0A0705"
                  stroke={pin.color}
                  strokeWidth="2"
                />
                <text
                  x="492"
                  y={pin.y + 4}
                  textAnchor="start"
                  fill="#E5D9CE"
                  fontSize="11"
                  fontWeight="500"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pin.label}
                </text>
              </g>
            ))}

            {/* Sensor grille graphic */}
            <rect
              x="592"
              y="282"
              width="98"
              height="56"
              rx="6"
              fill="#100C0A"
              stroke="#2E231C"
              strokeWidth="1"
            />
            <text
              x="641"
              y="307"
              textAnchor="middle"
              fill="#FBBF24"
              fontSize="11"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {isSimulation ? 'SIMULASI' : sensorLabel}
            </text>
            <text
              x="641"
              y="324"
              textAnchor="middle"
              fill="#A69586"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
            >
              {isSimulation ? 'Dummy Data' : 'Pin D5'}
            </text>
          </g>

          {/* Orthogonal Manhattan Wiring Traces */}
          <g fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            {/* 1. VIN (5V) -> Relay VCC */}
            <path d="M 254.5 100 H 295 V 80 H 475.5" stroke="#E07A5F" />

            {/* 2. 3V3 -> DHT VCC */}
            {!isSimulation && (
              <path d="M 254.5 135 H 325 V 265 H 475.5" stroke="#E07A5F" />
            )}

            {/* 3. GND -> Relay GND & DHT GND */}
            <path d="M 254.5 170 H 355 V 110 H 475.5" stroke="#9CA3AF" />
            {!isSimulation && (
              <>
                <path d="M 355 170 V 335 H 475.5" stroke="#9CA3AF" />
                <circle cx="355" cy="170" r="3.5" fill="#9CA3AF" />
              </>
            )}

            {/* 4. D1 (GPIO5) -> Relay IN1 */}
            <path d="M 254.5 220 H 385 V 140 H 475.5" stroke="#34D399" />

            {/* 5. D2 (GPIO4) -> Relay IN2 */}
            <path d="M 254.5 255 H 415 V 170 H 475.5" stroke="#D4945A" />

            {/* 6. D5 (GPIO14) -> DHT DATA */}
            {!isSimulation && (
              <path d="M 254.5 295 H 445 V 300 H 475.5" stroke="#FBBF24" />
            )}
          </g>
        </svg>
      </div>

      {/* Pin Mapping Summary Table */}
      <div className="mt-4 overflow-x-auto rounded-lg border border-[#2A2019] bg-[#100C0A]">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#291F18] text-[#A69586]">
              <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
                Pin NodeMCU
              </th>
              <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
                Terhubung Ke
              </th>
              <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
                Fungsi
              </th>
              <th className="px-3.5 py-2.5 font-semibold">Catatan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#221914]">
            {pinRows.map((row) => (
              <tr
                key={row.mcuPin}
                className="transition-colors hover:bg-[#17120F]"
              >
                <td className="px-3.5 py-2.5 font-mono font-medium text-[#F5EFEA] whitespace-nowrap">
                  {row.mcuPin}
                </td>
                <td className="px-3.5 py-2.5 font-mono text-[#D4945A] whitespace-nowrap">
                  {row.target}
                </td>
                <td className="px-3.5 py-2.5 text-[#E5D9CE] whitespace-nowrap">
                  {row.purpose}
                </td>
                <td className="px-3.5 py-2.5 text-[#A69586]">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs text-[#A69586]">
        Catatan keselamatan: Gunakan kabel dan isolasi yang aman saat
        menghubungkan terminal output relay (<code className="font-mono text-[#D6C7B8]">COM</code> dan{' '}
        <code className="font-mono text-[#D6C7B8]">NO</code>) ke beban lampu AC 220V.
      </p>
    </div>
  );
}
