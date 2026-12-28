import mqtt, { type MqttClient } from 'mqtt';
import {
  AUTO_OFF_OPTIONS,
  type Logger,
  type Machine,
  WATER_HARDNESS_OPTIONS,
  WATER_TEMPERATURE_OPTIONS,
  IDLE_LABEL,
  type Language,
  beverageLabels,
  executeCommand,
  label,
  machineInfo,
  nozzleLabels,
  settingLabels,
  statusLabels,
} from 'delonghi-core';

/** Home Assistant entity names. */
const NAMES: Record<Language, Record<string, string>> = {
  en: {
    connected: 'Connected',
    power: 'Power',
    dispensing: 'Dispensing',
    water_tank: 'Water tank',
    grounds_container: 'Grounds container',
    beans: 'Coffee beans',
    descale: 'Descaling needed',
    filter: 'Water filter',
    status: 'Status',
    nozzle: 'Nozzle',
    progress: 'Progress',
    current_beverage: 'Current beverage',
    total_coffee: 'Total coffee',
    total_coffee_with_milk: 'Total coffee with milk',
    total_water_l: 'Total water',
    descaling_count: 'Descaling count',
    milk_cleaning_count: 'Milk cleaning count',
    filter_replacements: 'Filter replacements',
    power_switch: 'Power',
    power_on: 'Power on',
    power_off: 'Standby',
    cancel: 'Stop beverage',
    refresh: 'Refresh',
    beverage: 'Beverage',
    profile: 'Profile',
    auto_off: 'Auto off',
    water_hardness: 'Water hardness',
    water_temperature: 'Water temperature',
    sounds: 'Sounds',
    energy_save: 'Energy saving',
    cup_light: 'Cup light',
  },
  it: {
    connected: 'Connessa',
    power: 'Accesa',
    dispensing: 'In erogazione',
    water_tank: 'Serbatoio acqua',
    grounds_container: 'Contenitore fondi',
    beans: 'Chicchi caffè',
    descale: 'Decalcificazione necessaria',
    filter: 'Filtro acqua',
    status: 'Stato',
    nozzle: 'Beccuccio',
    progress: 'Avanzamento',
    current_beverage: 'Bevanda in corso',
    total_coffee: 'Caffè totali',
    total_coffee_with_milk: 'Bevande al latte totali',
    total_water_l: 'Acqua totale',
    descaling_count: 'Decalcificazioni',
    milk_cleaning_count: 'Pulizie latte',
    filter_replacements: 'Sostituzioni filtro',
    power_switch: 'Accensione',
    power_on: 'Accendi',
    power_off: 'Standby',
    cancel: 'Ferma bevanda',
    refresh: 'Aggiorna',
    beverage: 'Bevanda',
    profile: 'Profilo',
    auto_off: 'Spegnimento automatico',
    water_hardness: 'Durezza acqua',
    water_temperature: 'Temperatura acqua',
    sounds: 'Suoni',
    energy_save: 'Risparmio energetico',
    cup_light: 'Luce tazza',
  },
};

/** Jinja expression mapping `expr` through `labels`, falling back to the raw value. */
const mapTpl = (labels: Record<string, string>, expr: string) =>
  `{% set m = ${JSON.stringify(labels)} %}{% set v = ${expr} %}{{ m[v] if v in m else v }}`;

export interface MqttOptions {
  url: string;
  username?: string;
  password?: string;
  clientId?: string;
  baseTopic: string;
  haDiscovery: boolean;
  haDiscoveryPrefix: string;
  /** Exit the process when the broker has been unreachable this long, so the
   * service manager (launchd/systemd) restarts the bridge from scratch. 0 = never. */
  watchdogSec?: number;
  /** Language of the Home Assistant entity names and option labels. */
  language?: Language;
}

/**
 * Topics (base = "delonghi"):
 *   <base>/bridge/state            online | offline (LWT, retained)
 *   <base>/<id>/availability       online | offline: BLE link to the machine (retained)
 *   <base>/<id>/state              JSON MachineState (retained)
 *   <base>/<id>/info               JSON static info: model, beverages, features (retained)
 *   <base>/<id>/event              JSON events: brew_started, brew_finished, error, raw frames
 *   <base>/<id>/set/<command>      commands, see README
 */
export class MqttBridge {
  private client?: MqttClient;
  private readonly machines = new Map<string, Machine>();
  private readonly lastProfiles = new Map<string, string>();
  private downSince: number | undefined = Date.now();
  private watchdog?: NodeJS.Timeout;

  constructor(
    private readonly opts: MqttOptions,
    private readonly log: Logger,
  ) {}

  add(machine: Machine): void {
    this.machines.set(machine.opts.id, machine);
    machine.on('state', () => this.publishState(machine));
  }

  private t(...parts: string[]): string {
    return [this.opts.baseTopic, ...parts].join('/');
  }

  async start(): Promise<void> {
    const client = mqtt.connect(this.opts.url, {
      username: this.opts.username || undefined,
      password: this.opts.password || undefined,
      clientId: this.opts.clientId ?? `delonghi2mqtt_${Math.random().toString(16).slice(2, 8)}`,
      will: { topic: this.t('bridge', 'state'), payload: Buffer.from('offline'), retain: true, qos: 1 },
      reconnectPeriod: 5_000,
    });
    this.client = client;

    client.on('connect', () => {
      this.downSince = undefined;
      this.log.info(`mqtt: connected to ${this.opts.url}`);
      client.publish(this.t('bridge', 'state'), 'online', { retain: true, qos: 1 });
      client.subscribe([this.t('+', 'set', '+'), this.t('+', 'set')]);
      if (this.opts.haDiscovery) client.subscribe(`${this.opts.haDiscoveryPrefix}/status`);
      for (const m of this.machines.values()) this.announce(m);
    });
    client.on('error', err => this.log.warn(`mqtt: ${err.message}`));
    client.on('offline', () => this.log.warn('mqtt: offline'));
    client.on('close', () => { this.downSince ??= Date.now(); });
    const limit = (this.opts.watchdogSec ?? 180) * 1000;
    if (limit > 0) {
      this.watchdog = setInterval(() => {
        if (this.downSince !== undefined && Date.now() - this.downSince > limit) {
          this.log.error(`mqtt: broker unreachable for ${Math.round((Date.now() - this.downSince) / 1000)} s, exiting so the service manager restarts the bridge`);
          process.exit(2);
        }
      }, 15_000);
      this.watchdog.unref();
    }
    client.on('message', (topic, payload) => void this.onMessage(topic, payload.toString()));
  }

  async stop(): Promise<void> {
    clearInterval(this.watchdog);
    const c = this.client;
    if (!c) return;
    for (const m of this.machines.values()) {
      c.publish(this.t(m.opts.id, 'availability'), 'offline', { retain: true });
    }
    await new Promise<void>(r => c.publish(this.t('bridge', 'state'), 'offline', { retain: true, qos: 1 }, () => r()));
    await c.endAsync();
  }

  private announce(m: Machine): void {
    this.publishInfo(m);
    this.publishState(m);
    if (this.opts.haDiscovery) this.publishDiscovery(m);
  }

  private publishInfo(m: Machine): void {
    this.client?.publish(this.t(m.opts.id, 'info'), JSON.stringify(machineInfo(m)), { retain: true, qos: 1 });
  }

  private publishState(m: Machine): void {
    if (!this.client?.connected) return;
    // Profile names are read from the machine after connecting: refresh the
    // select options in Home Assistant when they change.
    const profiles = JSON.stringify(m.state.profiles);
    if (this.opts.haDiscovery && this.lastProfiles.get(m.opts.id) !== profiles) {
      const first = !this.lastProfiles.has(m.opts.id);
      this.lastProfiles.set(m.opts.id, profiles);
      if (!first) this.publishDiscovery(m);
    }
    this.client.publish(this.t(m.opts.id, 'availability'), m.state.connected ? 'online' : 'offline', {
      retain: true,
      qos: 1,
    });
    this.client.publish(this.t(m.opts.id, 'state'), JSON.stringify(m.state), { retain: true, qos: 1 });
  }

  event(m: Machine, type: string, data: Record<string, unknown> = {}): void {
    this.client?.publish(this.t(m.opts.id, 'event'), JSON.stringify({ type, ...data, at: new Date().toISOString() }));
  }

  private async onMessage(topic: string, payload: string): Promise<void> {
    if (topic === `${this.opts.haDiscoveryPrefix}/status`) {
      if (payload === 'online') for (const m of this.machines.values()) this.announce(m);
      return;
    }
    const parts = topic.split('/');
    const base = this.opts.baseTopic.split('/').length;
    const id = parts[base];
    const m = this.machines.get(id);
    if (!m || parts[base + 1] !== 'set') return;

    let command = parts[base + 2];
    let value = payload.trim();
    if (!command) {
      // <base>/<id>/set with JSON {"command": "...", "value": "..."}
      try {
        const j = JSON.parse(payload) as { command?: string; value?: unknown };
        command = j.command ?? '';
        value = j.value === undefined ? '' : String(j.value);
      } catch {
        this.log.warn(`mqtt: invalid JSON on ${topic}`);
        return;
      }
    }
    this.log.info(`[${id}] command ${command} ${value}`);
    try {
      if ((command === 'brew' || command === 'beverage') && !['', 'none', 'idle'].includes(value.toLowerCase())) {
        this.event(m, 'brew_requested', { beverage: value });
      }
      const res = await executeCommand(m, command, value);
      if (command === 'raw') this.event(m, 'raw_reply', { request: value, reply: res.reply ?? null });
    } catch (err) {
      const message = (err as Error).message;
      this.log.warn(`[${id}] ${command} failed: ${message}`);
      this.event(m, 'error', { command, value, message });
    }
  }

  // ----------------------------------------------- Home Assistant discovery

  private publishDiscovery(m: Machine): void {
    const id = m.opts.id;
    const p = this.opts.haDiscoveryPrefix;
    const model = m.opts.model;
    const uid = (k: string) => `delonghi2mqtt_${id}_${k}`;
    const lang: Language = this.opts.language === 'it' ? 'it' : 'en';
    const N = NAMES[lang];
    const device = {
      identifiers: [`delonghi2mqtt_${id}`],
      name: m.opts.name,
      manufacturer: "De'Longhi",
      model: model?.name,
      model_id: model?.type,
    };
    const availability = {
      availability: [{ topic: this.t('bridge', 'state') }, { topic: this.t(id, 'availability') }],
      availability_mode: 'all',
    };
    const stateTopic = this.t(id, 'state');
    const base = (key: string, _name: string | null, extra: Record<string, unknown>) => ({
      name: N[key] ?? _name,
      unique_id: uid(key),
      object_id: `${id}_${key}`,
      device,
      ...availability,
      ...extra,
    });
    const configs: Array<[string, string, Record<string, unknown>]> = [];
    const add = (component: string, key: string, cfg: Record<string, unknown>) => configs.push([component, key, cfg]);

    // Connectivity is available even when the machine link is down.
    add('binary_sensor', 'connected', {
      name: N.connected,
      unique_id: uid('connected'),
      object_id: `${id}_connected`,
      device,
      availability_topic: this.t('bridge', 'state'),
      state_topic: this.t(id, 'availability'),
      payload_on: 'online',
      payload_off: 'offline',
      device_class: 'connectivity',
      entity_category: 'diagnostic',
    });

    const bs = (key: string, name: string, tpl: string, deviceClass: string, extra: Record<string, unknown> = {}) =>
      add(
        'binary_sensor',
        key,
        base(key, name, {
          state_topic: stateTopic,
          value_template: `{{ 'ON' if (${tpl}) else 'OFF' }}`,
          device_class: deviceClass,
          ...extra,
        }),
      );
    bs('power', 'Power', 'value_json.power', 'power');
    bs('dispensing', 'Dispensing', 'value_json.dispensing', 'running', {
      json_attributes_topic: stateTopic,
      json_attributes_template: '{{ {"progress": value_json.progress, "beverage": value_json.beverage} | tojson }}',
    });
    bs('water_tank', 'Water tank', 'value_json.problems.water_tank_empty or value_json.problems.water_tank_missing', 'problem');
    bs('grounds_container', 'Grounds container', 'value_json.problems.grounds_full or value_json.problems.grounds_missing', 'problem');
    bs('beans', 'Coffee beans', 'value_json.problems.beans_empty', 'problem');
    bs('descale', 'Descaling needed', 'value_json.problems.descale', 'problem');
    bs('filter', 'Water filter', 'value_json.problems.filter', 'problem');

    const sensor = (key: string, name: string, tpl: string, extra: Record<string, unknown> = {}) =>
      add('sensor', key, base(key, name, { state_topic: stateTopic, value_template: tpl, ...extra }));
    const statuses = statusLabels(lang);
    sensor('status', 'Status', mapTpl(statuses, 'value_json.status'), {
      json_attributes_topic: stateTopic,
      json_attributes_template:
        '{{ {"machine_state": value_json.machine_state, "alarms": value_json.alarms, "sensors": value_json.sensors} | tojson }}',
      icon: 'mdi:coffee-maker',
    });
    sensor('nozzle', 'Nozzle', mapTpl(nozzleLabels(lang), 'value_json.nozzle'), { icon: 'mdi:coffee', entity_category: 'diagnostic' });
    sensor('progress', 'Progress', '{{ value_json.progress }}', { unit_of_measurement: '%', icon: 'mdi:progress-clock' });
    const bevLabels = beverageLabels(lang);
    const idle = IDLE_LABEL[lang];
    const bevTpl = mapTpl({ ...bevLabels, __idle__: idle }, "value_json.beverage or '__idle__'");
    sensor('current_beverage', 'Current beverage', bevTpl, { icon: 'mdi:coffee-to-go' });

    const stats: Array<[string, string, string, string?]> = [
      ['total_coffee', 'Total coffee', 'mdi:coffee'],
      ['total_coffee_with_milk', 'Total coffee with milk', 'mdi:coffee-outline'],
      ['total_water_l', 'Total water', 'mdi:water', 'L'],
      ['descaling_count', 'Descaling count', 'mdi:shimmer'],
      ['milk_cleaning_count', 'Milk cleaning count', 'mdi:water-sync'],
      ['filter_replacements', 'Filter replacements', 'mdi:filter'],
    ];
    for (const [key, name, icon, unit] of stats) {
      add(
        'sensor',
        key,
        base(key, name, {
          state_topic: stateTopic,
          value_template: `{{ value_json.stats.${key} if value_json.stats.${key} is defined else none }}`,
          state_class: 'total_increasing',
          icon,
          ...(unit ? { unit_of_measurement: unit, device_class: 'water' } : {}),
        }),
      );
    }

    // Power switch following the real machine state. "OFF" sends standby only
    // when allowed; otherwise the bridge ignores it and the state stays on.
    add(
      'switch',
      'power_switch',
      base('power_switch', 'Power', {
        command_topic: this.t(id, 'set', 'power'),
        state_topic: stateTopic,
        value_template: "{{ 'ON' if value_json.power else 'OFF' }}",
        icon: 'mdi:coffee-maker',
      }),
    );
    add('button', 'power_on', base('power_on', 'Power on', { command_topic: this.t(id, 'set', 'power_on'), icon: 'mdi:power' }));
    if (m.opts.allowPowerOff) {
      add('button', 'power_off', base('power_off', 'Standby', { command_topic: this.t(id, 'set', 'power_off'), icon: 'mdi:power-standby' }));
    }
    add('button', 'cancel', base('cancel', 'Stop beverage', { command_topic: this.t(id, 'set', 'cancel'), icon: 'mdi:stop' }));
    add(
      'button',
      'refresh',
      base('refresh', 'Refresh', { command_topic: this.t(id, 'set', 'refresh'), entity_category: 'diagnostic' }),
    );

    add(
      'select',
      'beverage',
      base('beverage', 'Beverage', {
        command_topic: this.t(id, 'set', 'brew'),
        state_topic: stateTopic,
        value_template: bevTpl,
        command_template: mapTpl(
          { [idle]: 'idle', ...Object.fromEntries(m.beverages.map(b => [label(bevLabels, b), b])) },
          'value',
        ),
        options: [idle, ...m.beverages.map(b => label(bevLabels, b))],
        icon: 'mdi:coffee',
      }),
    );
    add(
      'select',
      'profile',
      base('profile', 'Profile', {
        command_topic: this.t(id, 'set', 'profile'),
        state_topic: stateTopic,
        value_template: '{{ value_json.profile }}',
        options: m.state.profiles,
        icon: 'mdi:account',
        entity_category: 'config',
      }),
    );
    // Profile names, stored on the machine (1 to 10 characters, unique).
    m.state.profiles.forEach((_, i) => {
      const n = i + 1;
      const key = `profile_name_${n}`;
      add(
        'text',
        key,
        base(key, lang === 'it' ? `Nome profilo ${n}` : `Profile ${n} name`, {
          command_topic: this.t(id, 'set', key),
          state_topic: stateTopic,
          value_template: `{{ value_json.profiles[${i}] }}`,
          min: 1,
          max: 10,
          icon: 'mdi:account-edit',
          entity_category: 'config',
        }),
      );
    });
    const cfgSelect = (key: string, name: string, options: string[], icon: string) => {
      const labels = Object.fromEntries(options.map(o => [o, label(settingLabels(lang, key), o)]));
      const back = Object.fromEntries(options.map(o => [labels[o], o]));
      add(
        'select',
        key,
        base(key, name, {
          command_topic: this.t(id, 'set', key),
          command_template: mapTpl(back, 'value'),
          state_topic: stateTopic,
          value_template: mapTpl(labels, `value_json.settings.${key}`),
          options: options.map(o => labels[o]),
          icon,
          entity_category: 'config',
        }),
      );
    };
    if (model?.autoOff ?? true) cfgSelect('auto_off', 'Auto off', Object.keys(AUTO_OFF_OPTIONS), 'mdi:timer-off');
    if (model?.waterHardness ?? true) cfgSelect('water_hardness', 'Water hardness', WATER_HARDNESS_OPTIONS, 'mdi:water');
    cfgSelect('water_temperature', 'Water temperature', WATER_TEMPERATURE_OPTIONS, 'mdi:thermometer');

    const cfgSwitch = (key: string, name: string, icon: string) =>
      add(
        'switch',
        key,
        base(key, name, {
          command_topic: this.t(id, 'set', key),
          state_topic: stateTopic,
          value_template: `{{ 'ON' if value_json.settings.${key} else 'OFF' }}`,
          icon,
          entity_category: 'config',
        }),
      );
    if (model?.buzzer ?? true) cfgSwitch('sounds', 'Sounds', 'mdi:volume-high');
    if (model?.energySaving ?? true) cfgSwitch('energy_save', 'Energy saving', 'mdi:leaf');
    if (model?.cupLight) cfgSwitch('cup_light', 'Cup light', 'mdi:lightbulb');

    for (const [component, key, cfg] of configs) {
      this.client?.publish(`${p}/${component}/delonghi2mqtt_${id}/${key}/config`, JSON.stringify(cfg), {
        retain: true,
        qos: 1,
      });
    }
    this.log.info(`[${id}] published ${configs.length} Home Assistant discovery entities`);
  }
}
