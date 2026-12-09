export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

export type LampState = 'ON' | 'OFF' | null;

export type LampId = 'lampu1' | 'lampu2';

export interface LampDeviceState {
  status: LampState;
  pendingCommand: 'ON' | 'OFF' | null;
  lastUpdated: Date | null;
  invalidPayloadWarning: string | null;
}

export interface TemperatureState {
  value: number | null;
  lastUpdated: Date | null;
  invalidPayloadWarning: string | null;
}

export interface TargetTemperatureState {
  value: number | null;
  pendingValue: number | null;
  lastUpdated: Date | null;
  invalidPayloadWarning: string | null;
}

export interface MqttConfig {
  brokerUrl: string;
  topicPrefix: string;
}
