/**
 * Device capability helpers shared across portal pages.
 *
 * CoreS3 has a shared accessory port (Port C) that can drive either an RGB
 * strip or the heater relay. When it is not set to `rgb` the firmware rejects
 * every lighting command with `rgb_not_supported`, so RGB controls and scene
 * targeting must treat the device as having no RGB.
 */

export function getAccessoryPortUse(device) {
  const use = device?.capabilities?.accessoryPort?.use;
  return typeof use === 'string' ? use : null;
}

/** True when the device has a shared port that is set to something other than RGB. */
export function isRgbPortDisabled(device) {
  const use = getAccessoryPortUse(device);
  return use != null && use !== 'rgb';
}

/** RGB verified on the device and the hardware currently able to drive it. */
export function isRgbUsable(device) {
  return device?.capabilities?.lighting?.rgbStatus === 'enabled' && !isRgbPortDisabled(device);
}

/** Device currently reports a heater relay (status carries `heater`). */
export function hasHeater(device) {
  return device?.capabilities?.heater?.supported === true;
}

export function isCoreS3(device) {
  return device?.hardware_type === 'core_s3' || getAccessoryPortUse(device) != null;
}
