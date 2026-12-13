// Static content for /smartcloud.
//
// The page is built around one message: Phasmida runs on off-the-shelf M5Stack
// hardware that anyone can buy and assemble, the firmware is public on GitHub,
// and Smart Cloud is free for everyone who brings their own hardware.

const M5_SHOP_SEARCH = 'https://shop.m5stack.com/search?q=';

function shopSearch(query) {
  return `${M5_SHOP_SEARCH}${encodeURIComponent(query)}`;
}

export const FIRMWARE_REPO_URL = 'https://github.com/mfrntic/phasmida-firmware';
export const CONTACT_EMAIL = 'support@phasmida.eu';

function mailto(subject, body) {
  const params = new URLSearchParams({ subject, body });
  // URLSearchParams encodes spaces as '+', which mail clients show literally.
  return `mailto:${CONTACT_EMAIL}?${params.toString().replace(/\+/g, '%20')}`;
}

export const bundleRequestHref = mailto(
  'Phasmida hardware bundle request',
  'Hi Phasmida team,\n\nI would like you to put together a bundle for my enclosure.\n\nAnimals / enclosure type:\nSensors I want (climate, air quality, light, substrate, camera):\nShipping country:\n\nThanks!',
);

export const sponsorHref = mailto(
  'Supporting Phasmida',
  'Hi Phasmida team,\n\nI am interested in supporting the project.\n\nWho I am / organisation:\nHow I would like to help (sponsoring, hardware, testing, code, docs):\n\nThanks!',
);

export const pillars = [
  {
    n: '01',
    title: 'Off-the-shelf M5Stack hardware',
    text: 'No custom boards, no proprietary gadgets. Every part is a standard M5Stack module you can order from M5Stack or any of their distributors.',
  },
  {
    n: '02',
    title: 'Public firmware on GitHub',
    text: 'The firmware is on GitHub, free for personal and hobby use. Read it, flash it, change it, and send improvements back.',
  },
  {
    n: '03',
    title: 'Smart Cloud, free',
    text: 'Dashboard, history, live camera, alerts, care log and API keys. No subscription, no paid tier, no card.',
  },
];

export const fairUseNote =
  'Fair-use limits: up to 20 devices and 20 API keys per account. Need more? Just ask.';

export const m5stackPoints = [
  { lead: 'No soldering, no breadboard.', text: 'Every module comes finished in its own case. You plug it in, and that is the whole wiring job.' },
  { lead: 'One plug for everything.', text: 'Sensors, lights and relays all use the same 4-pin Grove cable. It only fits one way, so you cannot wire it wrong.' },
  { lead: 'Real Arduino underneath.', text: 'ESP32 chips that you program with Arduino or PlatformIO, so the whole Arduino world of libraries and tutorials still applies.' },
  { lead: 'Made to be mounted.', text: 'LEGO-compatible holes on many cases, so modules attach to a stand, a shelf or an actual LEGO plate.' },
  { lead: 'Easy to get, easy to replace.', text: 'Sold worldwide and well documented. If a part breaks, you order the same one again.' },
];

export const m5stackAnatomy = [
  { n: '1', title: 'Controller', text: 'The brain with Wi-Fi: CoreS3 SE or AtomS3 Lite.' },
  { n: '2', title: 'Units', text: 'Small boxed sensors, lights and relays.' },
  { n: '3', title: 'Grove cable', text: 'Plugs units into the controller.' },
];

// Parts we build and test on. SKUs and docs links checked against docs.m5stack.com.
// "role" tells the reader whether they need the part.
export const partGroups = [
  {
    id: 'brain',
    label: 'The brain',
    intro: 'One controller per enclosure: the CoreS3 SE with a touchscreen, or the tiny AtomS3 Lite. Everything else plugs into it.',
    parts: [
      {
        name: 'CoreS3 SE',
        sku: 'K128-SE',
        role: 'required',
        roleNote: 'or AtomS3 Lite',
        image: '/assets/images/coreS3SE.jpg',
        text: 'ESP32-S3 controller with a 2" touchscreen and Wi-Fi. Runs the Phasmida firmware, reads the sensors, shows live values on its screen and reports to Smart Cloud.',
        docs: 'https://docs.m5stack.com/en/core/M5CoreS3%20SE',
        shop: shopSearch('CoreS3 SE'),
      },
      {
        name: 'M5GO Battery Bottom3',
        sku: 'A014-D',
        role: 'recommended',
        roleNote: 'for CoreS3',
        image: '/assets/images/product-smart-controller.webp',
        text: 'Base for the CoreS3: 500 mAh battery that rides through short power cuts, two extra Grove ports and a status LED strip.',
        shop: shopSearch('M5GO Battery Bottom3'),
      },
      {
        name: 'AtomS3 Lite',
        sku: 'C124',
        role: 'alternative',
        roleNote: 'to CoreS3',
        image: '/assets/images/atoms3-lite.webp',
        docs: 'https://docs.m5stack.com/en/core/AtomS3-Lite',
        text: 'Tiny ESP32-S3 controller, 24 × 24 mm, no screen. Works on its own as a single-job node: a climate sensor on its Grove port, or a dedicated light or heater controller with the RGB unit or relay wired to its pin header. Cheaper than a CoreS3 for a second enclosure.',
        shop: 'https://shop.m5stack.com/products/atoms3-lite-esp32s3-dev-kit',
      },
      {
        name: 'Atomic PortABC Base',
        sku: 'A130',
        role: 'optional',
        roleNote: 'for AtomS3 Lite',
        image: '/assets/images/atomic-portabc-base.webp',
        docs: 'https://docs.m5stack.com/en/atom/AtomPortABC',
        text: 'Only needed when one Atom should do several jobs at once. Seat the AtomS3 Lite on it and get three Grove ports: A for climate and light sensors, B for soil moisture, C for an RGB light or a heater relay.',
        shop: 'https://shop.m5stack.com/products/atomic-portabc-extension-base',
      },
    ],
  },
  {
    id: 'sensors',
    label: 'Sensors',
    intro: 'Start with one climate sensor. Add the rest when your enclosure needs it.',
    parts: [
      {
        name: 'ENV III Unit',
        sku: 'U001-C',
        role: 'required',
        roleNote: 'or ENV Pro',
        image: '/assets/images/product-sensor-env3.webp',
        text: 'Temperature, humidity and air pressure (SHT30 + QMP6988). The core reading for every enclosure.',
        docs: 'https://docs.m5stack.com/en/unit/envIII',
        shop: shopSearch('ENV III Unit'),
      },
      {
        name: 'ENV Pro Unit',
        sku: 'U169',
        role: 'optional',
        image: '/assets/images/env-pro-unit.webp',
        text: 'BME688 sensor: climate plus gas resistance, for keeping an eye on air quality in closed bioactive setups.',
        docs: 'https://docs.m5stack.com/en/unit/ENV%20Pro%20Unit',
        shop: shopSearch('ENV Pro Unit'),
      },
      {
        name: 'DLight Unit',
        role: 'optional',
        image: '/assets/images/dlight-unit.webp',
        text: 'Ambient light in lux (BH1750). Check that your lighting schedule actually reaches the enclosure.',
        shop: shopSearch('DLight Unit'),
      },
      {
        name: 'Earth Unit',
        sku: 'U019',
        role: 'optional',
        image: '/assets/images/earth-unit.webp',
        text: 'Substrate moisture probe. Know when the soil dries out before your animals do.',
        docs: 'https://docs.m5stack.com/en/unit/earth',
        shop: shopSearch('Earth Unit'),
      },
    ],
  },
  {
    id: 'camera',
    label: 'Camera',
    intro: 'A separate Wi-Fi camera that streams into the same dashboard.',
    parts: [
      {
        name: 'TimerCamera-F',
        sku: 'U082-F',
        role: 'optional',
        image: '/assets/images/cam-wide.webp',
        text: 'ESP32 camera with a fisheye OV3660 lens. Runs its own Phasmida firmware and shows a live view of the enclosure in Smart Cloud.',
        docs: 'https://docs.m5stack.com/en/unit/timercam_f',
        shop: shopSearch('TimerCamera-F'),
      },
    ],
  },
  {
    id: 'extras',
    label: 'Control and wiring',
    intro: 'For lights, heating and bigger enclosures.',
    parts: [
      {
        name: 'RGB Unit',
        sku: 'U003',
        role: 'optional',
        image: '/assets/images/rgb-unit.webp',
        text: 'Addressable RGB LEDs, controlled from the dashboard. Accent light, day/night colour or a visible status signal.',
        docs: 'https://docs.m5stack.com/en/unit/rgb',
        shop: shopSearch('RGB Unit'),
      },
      {
        name: 'Mini 3A Relay Unit',
        role: 'optional',
        image: '/assets/images/3A-mini-relay.webp',
        text: 'Switches a heat mat, lamp or pump. The firmware runs it as an on-device thermostat that keeps working without the cloud. Mains wiring needs care: read the safety notes in the firmware docs first.',
        shop: shopSearch('Mini 3A Relay Unit'),
      },
      {
        name: '1 to 3 Hub Unit',
        sku: 'U006',
        role: 'optional',
        image: '/assets/images/port-splitter-1-3.webp',
        text: 'Grove 3-in-1 splitter: turns one port into three, so ENV, DLight and other I2C sensors can share a single port.',
        docs: 'https://docs.m5stack.com/en/unit/hub',
        shop: shopSearch('Hub Unit'),
      },
      {
        name: 'Grove cables, 50 / 100 cm',
        role: 'optional',
        image: '/assets/images/grove-cable.webp',
        text: 'Longer cables move sensors away from the controller\'s own heat and reach across larger enclosures.',
        shop: shopSearch('Grove cable'),
      },
    ],
  },
];

export const starterKit = ['CoreS3 SE (or AtomS3 Lite)', 'ENV III Unit', 'the Grove cable that ships with each Unit'];

export const hardwarePaths = [
  {
    id: 'diy',
    label: 'DO IT YOURSELF',
    title: 'Buy the parts, flash the firmware.',
    text: 'Order the modules from M5Stack or a local distributor, plug them together and flash the firmware over USB. The developer guide walks you through it.',
    links: [
      { label: 'Developer guide', href: '/developers', variant: 'primary' },
      { label: 'Firmware on GitHub', href: FIRMWARE_REPO_URL, external: true },
    ],
  },
  {
    id: 'bundle',
    label: 'WE PUT IT TOGETHER',
    title: 'Rather have it ready to go?',
    text: 'Tell us about your enclosure and we\'ll put together a bundle for you: right parts, firmware flashed, tested before it ships. Just send us an email.',
    links: [
      { label: 'Email us for a bundle', href: bundleRequestHref, variant: 'primary' },
    ],
  },
];

const TOUR = '/assets/images/smartcloud';

// Fresh production screenshots (Dec 2026). Sidebar, account and device identifiers cropped out.
export const featureTour = [
  {
    label: 'BIOSYSTEMS',
    title: 'Every enclosure on one screen.',
    text: 'Each terrarium, culture or rearing box is a biosystem with its own photo, species and live readings. Online status, probes and the latest values at a glance, in a layout you arrange yourself.',
    image: `${TOUR}/tour-biosystems.webp`,
  },
  {
    label: 'LIVE VIEW',
    title: 'Open one and see what is happening now.',
    text: 'Live camera, current temperature, humidity, pressure, air quality and light, each checked against the target range you set for that species.',
    image: `${TOUR}/tour-biosystem.webp`,
  },
  {
    label: 'CLIMATE',
    title: 'Day and night, over weeks and months.',
    text: 'Day and night averages, typical daily range, highs and lows, and how many hours the enclosure spent inside its target. Look back 7 days, 30 days, 90 days or a full year.',
    image: `${TOUR}/tour-climate.webp`,
  },
  {
    label: 'LIGHTING',
    title: 'Sunrise, daylight, sunset, moonlight.',
    text: 'Light scenes run on a 24-hour schedule in your time zone: colour and brightness change through the day on their own. Pick a scene, drag the times, set the overall brightness.',
    image: `${TOUR}/tour-lighting.webp`,
  },
  {
    label: 'TELEMETRY',
    title: 'Every sensor, charted.',
    text: 'Each probe gets its own chart with the target band drawn in, from the last hour to the last week. Spot drift, a failing heater or a dry spell before your animals feel it.',
    image: `${TOUR}/tour-telemetry.webp`,
  },
  {
    label: 'ALERTS',
    title: 'Know when something goes wrong.',
    text: 'Readings out of range, a device going offline, a probe unplugged, a heater running too long. Problems land in one inbox where you acknowledge, snooze, mute or resolve them.',
    image: `${TOUR}/tour-alerts.webp`,
  },
];

export const featureCards = [
  {
    title: 'Last 24 hours',
    text: 'Min, average and max for every metric, plus time in range, on each biosystem.',
    image: `${TOUR}/tour-24h.webp`,
  },
  {
    title: 'Alert rules',
    text: 'Choose what counts as a problem, how serious it is and where it shows, with exceptions per enclosure.',
    image: `${TOUR}/tour-rules.webp`,
  },
  {
    title: 'Quick care log',
    text: 'Feeding, misting, cleaning: one tap to log it, so you can match care to the charts later.',
    image: `${TOUR}/tour-care.webp`,
  },
];

export const alsoIncluded = [
  'Heater thermostat on the device, with a safety cut-off',
  'Over-the-air firmware updates from the portal',
  'Camera quality and orientation controls',
  'Derived biosystems for offspring, splits and cultures',
  'Species list and target-range presets per biosystem',
  'Up to 20 API keys for your own integrations',
];

// `n` picks the illustration in PairingStepsSection; the displayed number is the position.
export const pairingSteps = [
  {
    n: '1',
    title: 'Assemble and flash',
    text: 'Plug the sensors into your controller and flash the Phasmida firmware over USB, following the README on GitHub.',
  },
  {
    n: '3',
    title: 'Add the device in Smart Cloud',
    text: 'Create a free account, click "Add device" and Smart Cloud gives you a pairing code.',
  },
  {
    n: '2',
    title: 'Connect Wi-Fi and pair',
    text: 'On first boot the device opens a setup hotspot. Join it with your phone, pick your Wi-Fi and type in the pairing code.',
  },
  {
    n: '4',
    title: 'Live in a minute',
    text: 'The device fetches its own key and appears in your dashboard with its first readings, then reports every 60 seconds.',
  },
];

export const openPoints = [
  {
    title: 'Today',
    text: 'Firmware is public on GitHub, free for personal and hobby use. Smart Cloud is free for everyone with compatible hardware.',
  },
  {
    title: 'Next',
    text: 'We are moving Phasmida towards a fully open-source stack, with more supported boards and sensors added together with the community.',
  },
  {
    title: 'What we need',
    text: 'Keepers who want to try it, makers who want to build on it, and sponsors who help keep the cloud free for everyone.',
  },
];
