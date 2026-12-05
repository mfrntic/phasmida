export const PLAN_OPTIONS = [
  { value: 'free', label: 'Free', keys: 1 },
  { value: 'hobby', label: 'Hobby Keeper', keys: 3 },
  { value: 'pro', label: 'Pro Keeper', keys: 10 },
];

export const PLAN_LABELS = Object.fromEntries(PLAN_OPTIONS.map((o) => [o.value, o.label]));
