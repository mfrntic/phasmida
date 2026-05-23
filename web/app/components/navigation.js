/**
 * Navigation configuration for public pages.
 * Single source of truth for route structure and labels.
 */

export const communityLinks = {
  discord: {
    label: 'Join Discord',
    href: 'https://discord.gg/grbpb8kGh',
  },
};

export const navigationConfig = [
  { label: 'Home', href: '/' },
  { label: 'Smart Cloud', href: '/smartcloud' },
  { label: 'Developers', href: '/developers' },
  { label: 'Blog', href: '/blog' },
  { label: 'Shop', href: '/shop' },
  // { label: 'Waitlist', href: '/waitlist' },
  { label: 'About', href: '/about' },
];

export const footerNavigation = {
  explore: [
    { label: 'Home', href: '/' },
    { label: 'Smart Cloud', href: '/smartcloud' },
    { label: 'Waitlist', href: '/waitlist' },
    { label: 'Blog', href: '/blog' },
  ],
  company: [
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ],
};
