import { readFileSync } from 'node:fs';
import type { MqttOptions } from './bridge.js';
import type { MachineSetup } from 'delonghi-core';

export type MachineConfig = MachineSetup;

export interface Config {
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
  /** Home Assistant entity names and option labels: "en" (default) or "it". */
  language?: 'en' | 'it';
  mqtt: Partial<MqttOptions> & { url: string };
  machines: MachineConfig[];
}

export function loadConfig(path: string): Config {
  const cfg = JSON.parse(readFileSync(path, 'utf8')) as Config;
  if (!cfg.mqtt?.url) throw new Error('config: mqtt.url is required');
  if (!Array.isArray(cfg.machines) || cfg.machines.length === 0) throw new Error('config: at least one machine is required');
  // Secrets may come from the environment instead of the file.
  cfg.mqtt.username ??= process.env.MQTT_USERNAME;
  cfg.mqtt.password ??= process.env.MQTT_PASSWORD;
  for (const m of cfg.machines) {
    if (!/^[a-z0-9_-]+$/i.test(m.id ?? '')) throw new Error(`config: invalid machine id "${m.id}"`);
    if (!m.transport?.type) throw new Error(`config: machine ${m.id} needs a transport`);
    if (m.transport.type === 'esphome') {
      if (!m.transport.host) throw new Error(`config: machine ${m.id}: esphome transport needs host`);
      m.transport.encryptionKey ??= process.env.ESPHOME_API_KEY;
    }
  }
  return cfg;
}
