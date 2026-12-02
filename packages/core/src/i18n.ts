/**
 * Display labels for the values the protocol layer reports as keys
 * (machine states, alarms, settings options, beverage catalog names).
 * Keys missing from a table are shown as they are.
 */

export type Language = 'en' | 'it';

type Labels = Record<string, string>;

const BEVERAGES_IT: Labels = {
  'Espresso Coffee': 'Espresso',
  'Regular Coffee': 'Caffè',
  'Long Coffee': 'Caffè lungo',
  '2X Espresso Coffee': 'Doppio espresso',
  'Doppio+': 'Doppio+',
  Americano: 'Americano',
  Cappuccino: 'Cappuccino',
  'Latte Macchiato': 'Latte macchiato',
  'Caffé Latte': 'Caffellatte',
  'Flat White': 'Flat white',
  'Espresso Macchiato': 'Caffè macchiato',
  'Hot Milk': 'Latte caldo',
  'Cappuccino Doppio+': 'Cappuccino doppio',
  'Cappuccino Reverse': 'Cappuccino mix',
  'Hot Water': 'Acqua calda',
};

const STATES: Record<Language, Labels> = {
  en: {
    turned_off: 'Off',
    heating: 'Heating',
    shutting_down: 'Shutting down',
    descaling: 'Descaling',
    delivering_steam: 'Steam',
    brewing: 'Brewing',
    ready: 'Ready',
    rinsing: 'Rinsing',
    preparing: 'Preparing',
    delivering_hot_water: 'Hot water',
    cleaning_milk_spout: 'Cleaning milk spout',
    changing_filter: 'Changing filter',
    unknown: 'Unknown',
  },
  it: {
    turned_off: 'Spenta',
    heating: 'In riscaldamento',
    shutting_down: 'In spegnimento',
    descaling: 'Decalcificazione',
    delivering_steam: 'Vapore',
    brewing: 'In erogazione',
    ready: 'Pronta',
    rinsing: 'Risciacquo',
    preparing: 'In preparazione',
    delivering_hot_water: 'Acqua calda',
    cleaning_milk_spout: 'Pulizia beccuccio latte',
    changing_filter: 'Cambio filtro',
    unknown: 'Sconosciuto',
  },
};

const ALARMS: Record<Language, Labels> = {
  en: {
    empty_water_tank: 'Water tank empty',
    coffee_waste_container_full: 'Grounds container full',
    descale_alarm: 'Descaling needed',
    replace_water_filter: 'Replace water filter',
    coffee_ground_too_fine: 'Grind too fine',
    coffee_beans_empty: 'Coffee beans empty',
    coffee_beans_empty_two: 'Coffee beans empty',
    machine_to_service: 'Service needed',
    empty_drip_tray: 'Empty the drip tray',
    clean_knob: 'Clean the milk frother',
    tank_too_full: 'Water tank too full',
    bean_hopper_absent: 'Bean hopper missing',
    not_enough_coffee: 'Not enough coffee',
    hydraulic_circuit_problem: 'Hydraulic circuit problem',
  },
  it: {
    empty_water_tank: 'Serbatoio acqua vuoto',
    coffee_waste_container_full: 'Contenitore fondi pieno',
    descale_alarm: 'Decalcificazione necessaria',
    replace_water_filter: 'Sostituire il filtro acqua',
    coffee_ground_too_fine: 'Macinatura troppo fine',
    coffee_beans_empty: 'Chicchi esauriti',
    coffee_beans_empty_two: 'Chicchi esauriti',
    machine_to_service: 'Assistenza necessaria',
    coffee_heater_probe_failure: 'Guasto sonda caldaia caffè',
    too_much_coffee: 'Troppo caffè',
    coffee_infuser_motor_not_working: 'Motore infusore bloccato',
    steamer_probe_failure: 'Guasto sonda vapore',
    empty_drip_tray: 'Svuotare la vaschetta',
    hydraulic_circuit_problem: 'Problema circuito idraulico',
    tank_is_in_position: 'Serbatoio inserito',
    clean_knob: 'Pulire il montalatte',
    tank_too_full: 'Serbatoio troppo pieno',
    bean_hopper_absent: 'Contenitore chicchi assente',
    grid_presence: 'Griglia presente',
    not_enough_coffee: 'Caffè insufficiente',
    grinding_unit_1_problem: 'Problema macinino',
    grinding_unit_2_problem: 'Problema macinino 2',
  },
};

const NOZZLE: Record<Language, Labels> = {
  en: {
    detached: 'Detached',
    steam: 'Steam',
    milk_frother: 'Milk carafe',
    milk_frother_cleaning: 'Milk carafe (clean position)',
    carafe_needs_cleaning: 'Carafe needs cleaning',
    chocolate_container: 'Chocolate container',
    chocolate_container_needs_cleaning: 'Chocolate container needs cleaning',
    unknown: 'Unknown',
  },
  it: {
    detached: 'Non inserito',
    steam: 'Vapore',
    milk_frother: 'Caraffa latte',
    milk_frother_cleaning: 'Caraffa latte (pulizia)',
    carafe_needs_cleaning: 'Caraffa da pulire',
    chocolate_container: 'Contenitore cioccolata',
    chocolate_container_needs_cleaning: 'Contenitore cioccolata da pulire',
    unknown: 'Sconosciuto',
  },
};

const SETTINGS: Record<Language, Record<string, Labels>> = {
  en: {
    auto_off: { '15min': '15 minutes', '30min': '30 minutes', '1h': '1 hour', '2h': '2 hours', '3h': '3 hours' },
    water_hardness: { soft: 'Soft', medium: 'Medium', hard: 'Hard', very_hard: 'Very hard' },
    water_temperature: { low: 'Low', medium: 'Medium', high: 'High', highest: 'Highest' },
  },
  it: {
    auto_off: { '15min': '15 minuti', '30min': '30 minuti', '1h': '1 ora', '2h': '2 ore', '3h': '3 ore' },
    water_hardness: { soft: 'Dolce', medium: 'Media', hard: 'Dura', very_hard: 'Molto dura' },
    water_temperature: { low: 'Bassa', medium: 'Media', high: 'Alta', highest: 'Massima' },
  },
};

export const IDLE_LABEL: Record<Language, string> = { en: 'None', it: 'Nessuna' };

export function beverageLabels(lang: Language): Labels {
  return lang === 'it' ? BEVERAGES_IT : {};
}

/** Labels for machine states and alarm keys (both can appear as "status"). */
export function statusLabels(lang: Language): Labels {
  return { ...ALARMS[lang], ...STATES[lang] };
}

export function nozzleLabels(lang: Language): Labels {
  return NOZZLE[lang];
}

export function settingLabels(lang: Language, setting: string): Labels {
  return SETTINGS[lang][setting] ?? {};
}

export function label(labels: Labels, key: string): string {
  return labels[key] ?? key;
}
