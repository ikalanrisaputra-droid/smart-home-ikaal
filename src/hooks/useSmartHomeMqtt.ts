import { useCallback, useEffect, useRef, useState } from 'react';
import mqtt, { type MqttClient } from 'mqtt';
import type {
  ConnectionStatus,
  LampDeviceState,
  LampId,
  TargetTemperatureState,
  TemperatureState,
} from '../types/mqtt';

export const DEFAULT_BROKER_URL = 'wss://broker.hivemq.com:8884/mqtt';
export const DEFAULT_TOPIC_PREFIX = 'iot_rumah_2026/rumah';
const PREFIX_STORAGE_KEY = 'smarthome_mqtt_topic_prefix';

const INITIAL_LAMP_STATE: LampDeviceState = {
  status: null,
  pendingCommand: null,
  lastUpdated: null,
  invalidPayloadWarning: null,
};

const INITIAL_TEMPERATURE_STATE: TemperatureState = {
  value: null,
  lastUpdated: null,
  invalidPayloadWarning: null,
};

const INITIAL_TARGET_TEMPERATURE_STATE: TargetTemperatureState = {
  value: null,
  pendingValue: null,
  lastUpdated: null,
  invalidPayloadWarning: null,
};

export function normalizeTopicPrefix(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/');
  return cleaned || DEFAULT_TOPIC_PREFIX;
}

function getStoredPrefix(): string {
  try {
    const saved = window.localStorage.getItem(PREFIX_STORAGE_KEY);
    if (saved && saved.trim()) {
      return normalizeTopicPrefix(saved);
    }
  } catch {
    // Ignore localStorage access errors in restricted contexts
  }
  return DEFAULT_TOPIC_PREFIX;
}

export function useSmartHomeMqtt() {
  const [topicPrefix, setTopicPrefixState] = useState<string>(getStoredPrefix);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [lamps, setLamps] = useState<Record<LampId, LampDeviceState>>({
    lampu1: INITIAL_LAMP_STATE,
    lampu2: INITIAL_LAMP_STATE,
  });
  const [temperature, setTemperature] = useState<TemperatureState>(
    INITIAL_TEMPERATURE_STATE
  );
  const [targetTemperature, setTargetTemperature] =
    useState<TargetTemperatureState>(INITIAL_TARGET_TEMPERATURE_STATE);
  const [publishError, setPublishError] = useState<string | null>(null);

  const clientRef = useRef<MqttClient | null>(null);
  const activePrefixRef = useRef<string>(topicPrefix);

  useEffect(() => {
    activePrefixRef.current = topicPrefix;
  }, [topicPrefix]);

  const subscribeToPrefix = useCallback((client: MqttClient, prefix: string) => {
    client.subscribe(`${prefix}/lampu1`, { qos: 1 });
    client.subscribe(`${prefix}/lampu2`, { qos: 1 });
    client.subscribe(`${prefix}/suhu`, { qos: 0 });
    client.subscribe(`${prefix}/suhu_target`, { qos: 1 });
  }, []);

  useEffect(() => {
    const clientId = `smarthome_web_${Math.random().toString(16).slice(2, 10)}`;
    setConnectionStatus('connecting');
    setConnectionError(null);

    const client = mqtt.connect(DEFAULT_BROKER_URL, {
      clientId,
      clean: true,
      reconnectPeriod: 3000,
      connectTimeout: 10000,
      keepalive: 30,
      protocolVersion: 4,
    });

    clientRef.current = client;

    client.on('connect', () => {
      setConnectionStatus('connected');
      setConnectionError(null);
      setPublishError(null);
      subscribeToPrefix(client, activePrefixRef.current);
    });

    client.on('reconnect', () => {
      setConnectionStatus('connecting');
    });

    client.on('offline', () => {
      setConnectionStatus('disconnected');
    });

    client.on('close', () => {
      setConnectionStatus((prev) =>
        prev === 'connecting' ? 'disconnected' : 'disconnected'
      );
    });

    client.on('error', (err) => {
      setConnectionStatus('disconnected');
      setConnectionError(err?.message || 'Gagal terhubung ke broker MQTT');
    });

    client.on('message', (topic, payloadBuffer) => {
      const currentPrefix = activePrefixRef.current;
      const rawPayload = payloadBuffer.toString('utf-8').trim();

      if (
        topic === `${currentPrefix}/lampu1` ||
        topic === `${currentPrefix}/lampu2`
      ) {
        const lampId: LampId =
          topic === `${currentPrefix}/lampu1` ? 'lampu1' : 'lampu2';
        const normalized = rawPayload.toUpperCase();

        if (normalized === 'ON' || normalized === 'OFF') {
          setLamps((prev) => ({
            ...prev,
            [lampId]: {
              status: normalized,
              pendingCommand: null,
              lastUpdated: new Date(),
              invalidPayloadWarning: null,
            },
          }));
        } else {
          setLamps((prev) => ({
            ...prev,
            [lampId]: {
              ...prev[lampId],
              pendingCommand: null,
              invalidPayloadWarning: `Payload tidak dikenali ("${rawPayload.slice(0, 24) || 'kosong'}")`,
            },
          }));
        }
        return;
      }

      if (topic === `${currentPrefix}/suhu`) {
        const parsed = Number(rawPayload);
        const isValidNumber =
          rawPayload.length > 0 &&
          !Number.isNaN(parsed) &&
          Number.isFinite(parsed);

        if (isValidNumber) {
          setTemperature({
            value: parsed,
            lastUpdated: new Date(),
            invalidPayloadWarning: null,
          });
        } else {
          setTemperature((prev) => ({
            ...prev,
            invalidPayloadWarning: `Data suhu tidak valid ("${rawPayload.slice(0, 24) || 'kosong'}")`,
          }));
        }
        return;
      }

      if (topic === `${currentPrefix}/suhu_target`) {
        const parsed = Number(rawPayload);
        const isValidNumber =
          rawPayload.length > 0 &&
          !Number.isNaN(parsed) &&
          Number.isFinite(parsed);

        if (isValidNumber) {
          setTargetTemperature({
            value: parsed,
            pendingValue: null,
            lastUpdated: new Date(),
            invalidPayloadWarning: null,
          });
        } else {
          setTargetTemperature((prev) => ({
            ...prev,
            pendingValue: null,
            invalidPayloadWarning: `Target suhu tidak valid ("${rawPayload.slice(0, 24) || 'kosong'}")`,
          }));
        }
      }
    });

    return () => {
      client.end(true);
      clientRef.current = null;
    };
  }, [subscribeToPrefix]);

  const sendLampCommand = useCallback(
    (lampId: LampId, command: 'ON' | 'OFF') => {
      const client = clientRef.current;
      if (!client || !client.connected) {
        setPublishError(
          'Tidak dapat mengirim perintah karena koneksi ke broker belum terhubung.'
        );
        return;
      }

      setPublishError(null);
      const topic = `${activePrefixRef.current}/${lampId}`;

      setLamps((prev) => ({
        ...prev,
        [lampId]: {
          ...prev[lampId],
          pendingCommand: command,
        },
      }));

      client.publish(topic, command, { qos: 1, retain: true }, (err) => {
        if (err) {
          setPublishError(`Gagal mengirim perintah ke ${topic}: ${err.message}`);
          setLamps((prev) => ({
            ...prev,
            [lampId]: {
              ...prev[lampId],
              pendingCommand: null,
            },
          }));
        }
      });
    },
    []
  );

  const publishTemperatureTest = useCallback((value: number) => {
    const client = clientRef.current;
    if (!client || !client.connected) {
      setPublishError(
        'Tidak dapat mengirim data uji karena koneksi ke broker belum terhubung.'
      );
      return false;
    }

    if (!Number.isFinite(value)) {
      return false;
    }

    setPublishError(null);
    const topic = `${activePrefixRef.current}/suhu`;
    client.publish(topic, value.toFixed(1), { qos: 0, retain: true }, (err) => {
      if (err) {
        setPublishError(`Gagal mempublikasikan suhu uji: ${err.message}`);
      }
    });
    return true;
  }, []);

  const sendTargetTemperature = useCallback((value: number) => {
    const client = clientRef.current;
    if (!client || !client.connected) {
      setPublishError(
        'Tidak dapat mengubah target suhu karena koneksi ke broker belum terhubung.'
      );
      return;
    }

    if (!Number.isFinite(value)) {
      return;
    }

    const clamped = Math.min(30, Math.max(16, Math.round(value * 2) / 2));
    setPublishError(null);
    const topic = `${activePrefixRef.current}/suhu_target`;

    setTargetTemperature((prev) => ({
      ...prev,
      pendingValue: clamped,
    }));

    client.publish(
      topic,
      clamped.toFixed(1),
      { qos: 1, retain: true },
      (err) => {
        if (err) {
          setPublishError(
            `Gagal mengirim target suhu ke ${topic}: ${err.message}`
          );
          setTargetTemperature((prev) => ({
            ...prev,
            pendingValue: null,
          }));
        }
      }
    );
  }, []);

  const updateTopicPrefix = useCallback(
    (nextRawPrefix: string) => {
      const nextPrefix = normalizeTopicPrefix(nextRawPrefix);
      const prevPrefix = activePrefixRef.current;

      if (nextPrefix === prevPrefix) {
        return nextPrefix;
      }

      const client = clientRef.current;
      if (client && client.connected) {
        client.unsubscribe([
          `${prevPrefix}/lampu1`,
          `${prevPrefix}/lampu2`,
          `${prevPrefix}/suhu`,
          `${prevPrefix}/suhu_target`,
        ]);
      }

      activePrefixRef.current = nextPrefix;
      setTopicPrefixState(nextPrefix);

      try {
        window.localStorage.setItem(PREFIX_STORAGE_KEY, nextPrefix);
      } catch {
        // Ignore storage error
      }

      // Reset current readings so retained messages from the new namespace populate cleanly
      setLamps({
        lampu1: INITIAL_LAMP_STATE,
        lampu2: INITIAL_LAMP_STATE,
      });
      setTemperature(INITIAL_TEMPERATURE_STATE);
      setTargetTemperature(INITIAL_TARGET_TEMPERATURE_STATE);
      setPublishError(null);

      if (client && client.connected) {
        subscribeToPrefix(client, nextPrefix);
      }

      return nextPrefix;
    },
    [subscribeToPrefix]
  );

  const reconnectNow = useCallback(() => {
    const client = clientRef.current;
    if (!client) return;
    setConnectionStatus('connecting');
    setConnectionError(null);
    client.reconnect();
  }, []);

  return {
    brokerUrl: DEFAULT_BROKER_URL,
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
  };
}
