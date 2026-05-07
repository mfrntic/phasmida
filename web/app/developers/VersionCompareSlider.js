'use client';

import { useState } from 'react';
import s from './developers.module.css';

const VERSIONS = [
  {
    tag: 'v1.1',
    title: 'User Auth & Admin RBAC',
    features: [
      'User registration with email verification',
      'JWT-based login sessions',
      'Role model: admin vs user',
      'RBAC guards on /admin/devices routes',
    ],
  },
  {
    tag: 'v1.2',
    title: 'Firmware RGB Soft Hotplug',
    features: [
      'Firmware-side RGB peripheral detection',
      'Publishes rgb-verification-result MQTT event',
      'Confirmed / rejected / timeout result states',
      'Graceful fallback when peripheral absent',
    ],
  },
  {
    tag: 'v1.3',
    title: 'Device Claim Flow',
    features: [
      'Claim token provisioning by admin',
      'User self-service claim endpoint',
      'Ownership transfer and audit trail',
      'Claim expiry and revocation',
    ],
  },
  {
    tag: 'v1.4',
    title: 'MQTT Broker Auth',
    features: [
      'Per-device MQTT credentials',
      'Broker auth hook validates device key',
      'ACL enforcement per topic pattern',
      'Credential rotation support',
    ],
  },
  {
    tag: 'v1.5',
    title: 'MQTT Ingestion',
    features: [
      'Telemetry event ingestion pipeline',
      'Structured telemetry schema validation',
      'Online/offline presence tracking',
      'Dead-letter queue for malformed events',
    ],
  },
  {
    tag: 'v1.6',
    title: 'MQTT Commands',
    features: [
      'Server-to-device command publishing',
      'Command acknowledgement tracking',
      'Command TTL and expiry cleanup',
      'Command log per device',
    ],
  },
  {
    tag: 'v1.7',
    title: 'Telemetry Read API',
    features: [
      'Time-series telemetry query endpoint',
      'Cursor-based pagination',
      'Per-field aggregation support',
      'Ownership-scoped access control',
    ],
  },
  {
    tag: 'v1.8',
    title: 'Alert System',
    features: [
      'Rule-based alert engine',
      'Threshold and presence conditions',
      'Alert state machine (open/resolved)',
      'Notification dispatch hooks',
    ],
  },
  {
    tag: 'v1.9',
    title: 'Care Log',
    features: [
      'Manual care event recording',
      'Feeding, cleaning, observation types',
      'Per-device care history query',
      'Owner-scoped log visibility',
    ],
  },
  {
    tag: 'v1.10',
    title: 'Alert Target Sync',
    features: [
      'Alert delivery target management',
      'Email and webhook target types',
      'Sync targets across alert rules',
      'Target verification flow',
    ],
  },
  {
    tag: 'v1.11',
    title: 'RGB Soft Hotplug',
    features: [
      'RGB verification start/cancel API',
      'Session state with TTL cleanup',
      'MQTT rgb-verification-result transitions',
      'Portal unlocks controls after confirmed state',
    ],
  },
];

function normalizeTag(tag) {
  if (!tag) return '';
  return String(tag).trim().toLowerCase().replace(/^v/, '');
}

function resolveIndexByTag(activeTag) {
  const normalized = normalizeTag(activeTag);
  const foundIndex = VERSIONS.findIndex((item) => normalizeTag(item.tag) === normalized);
  return foundIndex >= 0 ? foundIndex : 0;
}

export default function VersionCompareSlider({ activeTag }) {
  const [index, setIndex] = useState(() => resolveIndexByTag(activeTag));

  const version = VERSIONS[index];
  const pct = VERSIONS.length > 1 ? (index / (VERSIONS.length - 1)) * 100 : 0;

  return (
    <div className={s.versionCompareWrap}>
      <div className={s.versionCompareHead}>
        <p className={s.versionCompareLabel}>Device lifecycle · release history</p>
        <p className={s.versionCompareValue}>{version.tag}</p>
      </div>

      <div className={s.versionTimeline}>
        {VERSIONS.map((v, i) => (
          <button
            key={v.tag}
            className={`${s.versionDot} ${i === index ? s.versionDotActive : ''} ${i < index ? s.versionDotPast : ''}`}
            onClick={() => setIndex(i)}
            aria-label={`Jump to ${v.tag}`}
            title={v.tag}
            type="button"
          />
        ))}
        <div className={s.versionTimelineTrack}>
          <div className={s.versionTimelineFill} style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className={s.versionCard}>
        <span className={s.versionTag}>{version.tag}</span>
        <h3 className={s.versionCardTitle}>{version.title}</h3>
        <ul className={s.versionCardList}>
          {version.features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>

      <input
        className={s.versionRange}
        type="range"
        min="0"
        max={VERSIONS.length - 1}
        step="1"
        value={index}
        onChange={(event) => setIndex(Number(event.target.value))}
        aria-label="Browse release versions"
      />
    </div>
  );
}
