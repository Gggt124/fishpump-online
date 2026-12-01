/** a pump.config.get reply the way the board sends it: the editable keys, aliases and the read-only keys */
export const PUMP_CFG = {
  water_set1_on: 1800, water_set1_off: 1800, water_set2_on: 600, water_set2_off: 3000,
  timer1_on_sec: 1800, timer1_off_sec: 1800, timer2_on_sec: 600, timer2_off_sec: 3000,
  water_set1_start_phase: 'on', water_set2_start_phase: 'off', timer1_start_phase: 'on', timer2_start_phase: 'off',
  water_auto_start: true, auto_start: true,
  relay1_polarity: 'active_low', relay_polarity: 'active_low', relay2_polarity: 'active_low',
  wash_on: 120, wash_off: 14400, wash_start_phase: 'off', wash_auto_start: true, min_dwell_sec: 10,
  float_gpio: 4, relay_gpio: 16, debounce_ms: 50, pump_relay1_gpio: 16, pump_relay2_gpio: 17, ds18b20_gpio: 5,
  cooling_relay_gpio: 18, cooling_relay_polarity: 'active_low', hardware_reboot_required: false,
  hardware_map_status: 'stored', settings_status: 'stored',
}

