export function resolveAvatarUrl(avatarUrl, coreApiBaseUrl) {
  if (!avatarUrl) return '';
  if (avatarUrl.startsWith('data:image/')) return avatarUrl;
  if (/^https?:\/\//.test(avatarUrl)) return avatarUrl;
  if (!coreApiBaseUrl) return avatarUrl;
  return `${coreApiBaseUrl}${avatarUrl.startsWith('/') ? '' : '/'}${avatarUrl}`;
}

export function mapProfileToAuthUser(profile, previousUser) {
  return {
    ...(previousUser || {}),
    id: profile.id,
    email: profile.email,
    role: profile.role,
    display_name: profile.display_name ?? null,
    avatar_url: profile.avatar_url ?? null,
    locale: profile.locale ?? 'en',
    timezone: profile.timezone ?? 'Europe/Zagreb',
    phone: profile.phone ?? null,
    subscriptionTier: profile.subscriptionTier ?? 'free',
  };
}

export function getPlanMetaFromTier(tier) {
  if (tier === 'advanced') {
    return { key: 'advanced', label: 'Pro Keeper' };
  }

  if (tier === 'keeper') {
    return { key: 'keeper', label: 'Hobby Keeper' };
  }

  return { key: 'free', label: 'Free' };
}

