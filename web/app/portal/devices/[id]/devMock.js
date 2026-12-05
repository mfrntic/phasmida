/**
 * Development-only hardware mock for the device detail page.
 *
 * Lets you preview the heater thermostat / Port C UI without a device running
 * the new firmware. Add `?mock=<scenario>` to the device URL:
 *
 *   ?mock=atoms3         AtomS3 Lite with heater relay (thermostat in auto)
 *   ?mock=cores3-none    CoreS3, Port C set to nothing (fresh flash)
 *   ?mock=cores3-relay   CoreS3, Port C set to heater relay
 *   ?mock=cores3-rgb     CoreS3, Port C set to RGB strip
 *   ?mock=hard-max       AtomS3 Lite after the 42 °C safety cut-off
 *
 * Commands are simulated in the browser (nothing is sent to the API or the
 * device). Disabled in production builds.
 */

export const DEV_MOCKS_ENABLED = process.env.NODE_ENV !== 'production';

const SCENARIOS = ['atoms3', 'cores3-none', 'cores3-relay', 'cores3-rgb', 'hard-max'];

export function readMockScenario() {
  if (!DEV_MOCKS_ENABLED || typeof window === 'undefined') return null;
  const value = new URLSearchParams(window.location.search).get('mock');
  return SCENARIOS.includes(value) ? value : null;
}

function minutesAgo(minutes) {
  return new Date(Date.now() - minutes * 60000).toISOString();
}

function heaterState(overrides = {}) {
  return {
    supported: true,
    mode: 'auto',
    onBelowC: 20,
    offAboveC: 25,
    relayOn: true,
    reason: 'below-threshold',
    temperatureC: 19.4,
    reportedAt: minutesAgo(1),
    configuredAt: minutesAgo(90),
    ...overrides,
  };
}

/** Initial mock hardware state for a scenario: { hardware_type, heater, accessoryPort, events }. */
export function buildMockState(scenario) {
  const atomEvents = [
    { type: 'heater-on', severity: 'info', reason: 'below-threshold', mode: 'auto', temperatureC: 19.4, ts: minutesAgo(3) },
    { type: 'heater-off', severity: 'info', reason: 'above-threshold', mode: 'auto', temperatureC: 25.1, ts: minutesAgo(41) },
    { type: 'heater-config', severity: 'info', mode: 'auto', onBelowC: 20, offAboveC: 25, by: 'owner@example.com', ts: minutesAgo(90) },
    { type: 'heater-on', severity: 'info', reason: 'below-threshold', mode: 'auto', temperatureC: 19.9, ts: minutesAgo(78) },
  ];

  switch (scenario) {
    case 'atoms3':
      return { hardware_type: 'atoms3_lite', heater: heaterState(), accessoryPort: null, events: atomEvents };
    case 'hard-max':
      return {
        hardware_type: 'atoms3_lite',
        heater: heaterState({ relayOn: false, reason: 'hard-max', temperatureC: 42.3 }),
        accessoryPort: null,
        events: [
          { type: 'heater-off', severity: 'warning', reason: 'hard-max', mode: 'auto', temperatureC: 42.3, ts: minutesAgo(2) },
          ...atomEvents,
        ],
      };
    case 'cores3-none':
      return { hardware_type: 'core_s3', heater: null, accessoryPort: { pin: 17, use: 'none' }, events: [] };
    case 'cores3-relay':
      return {
        hardware_type: 'core_s3',
        heater: heaterState({ mode: 'off', relayOn: false, reason: 'not-evaluated', temperatureC: 22.8 }),
        accessoryPort: { pin: 17, use: 'relay' },
        events: [],
      };
    case 'cores3-rgb':
      return { hardware_type: 'core_s3', heater: null, accessoryPort: { pin: 17, use: 'rgb' }, events: [] };
    default:
      return null;
  }
}

/** Overlay mock hardware state onto the real device object from the API. */
export function applyMockToDevice(device, mockState, online = true) {
  if (!device || !mockState) return device;
  const capabilities = { ...(device.capabilities || {}) };
  delete capabilities.heater;
  delete capabilities.accessoryPort;
  if (mockState.heater) capabilities.heater = mockState.heater;
  if (mockState.accessoryPort) capabilities.accessoryPort = mockState.accessoryPort;
  return { ...device, online, hardware_type: mockState.hardware_type, capabilities };
}

function evaluateThermostat(heater) {
  const t = heater.temperatureC;
  if (heater.mode === 'off') return { relayOn: false, reason: 'manual' };
  if (heater.mode === 'on') return { relayOn: t != null && t >= 42 ? false : true, reason: t != null && t >= 42 ? 'hard-max' : 'manual' };
  if (t == null) return { relayOn: false, reason: 'no-sensor' };
  if (t >= 42) return { relayOn: false, reason: 'hard-max' };
  if (t < heater.onBelowC) return { relayOn: true, reason: 'below-threshold' };
  if (t > heater.offAboveC) return { relayOn: false, reason: 'above-threshold' };
  return { relayOn: heater.relayOn, reason: 'in-band' };
}

/**
 * Simulate a device command against the mock state, like the firmware would.
 * Returns { outcome, nextState } where outcome matches useDeviceCommand.send().
 */
export function simulateCommand(mockState, commandType, params) {
  const now = new Date().toISOString();

  if (commandType === 'set-heater') {
    if (!mockState?.heater) {
      return { outcome: { status: 'rejected', error: { code: 'heater_not_supported' } }, nextState: mockState };
    }
    const merged = { ...mockState.heater, ...params };
    const evaluated = evaluateThermostat(merged);
    const heater = { ...merged, ...evaluated, reportedAt: now, configuredAt: now };
    const configEvent = { type: 'heater-config', severity: 'info', mode: heater.mode, onBelowC: heater.onBelowC, offAboveC: heater.offAboveC, by: 'you (mock)', ts: now };
    const relayEvent = evaluated.relayOn !== mockState.heater.relayOn
      ? [{ type: evaluated.relayOn ? 'heater-on' : 'heater-off', severity: evaluated.reason === 'hard-max' || evaluated.reason === 'no-sensor' ? 'warning' : 'info', reason: evaluated.reason, mode: heater.mode, temperatureC: heater.temperatureC, ts: now }]
      : [];
    const events = [...relayEvent, configEvent, ...mockState.events];
    const { supported: _s, reportedAt: _r, configuredAt: _c, ...result } = heater;
    return { outcome: { status: 'ok', result }, nextState: { ...mockState, heater, events } };
  }

  if (commandType === 'set-accessory-port') {
    if (!mockState?.accessoryPort) {
      return { outcome: { status: 'rejected', error: { code: 'not_applicable' } }, nextState: mockState };
    }
    const use = params.use;
    const heater = use === 'relay'
      ? (mockState.heater || heaterState({ mode: 'off', relayOn: false, reason: 'not-evaluated', temperatureC: 22.8, reportedAt: now }))
      : null;
    return {
      outcome: { status: 'ok', result: { use, rebooting: use !== mockState.accessoryPort.use } },
      nextState: {
        ...mockState,
        accessoryPort: { ...mockState.accessoryPort, use },
        heater,
        events: [{ type: 'port-config', severity: 'info', use, by: 'you (mock)', ts: now }, ...mockState.events],
      },
    };
  }

  return { outcome: { status: 'failed', error: { message: 'Not simulated' } }, nextState: mockState };
}
