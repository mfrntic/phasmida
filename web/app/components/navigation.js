/**
 * Navigation configuration for public pages.
 * Single source of truth for route structure and labels.
 */

export const communityLinks = {
  discord: {
    label: 'Discord',
    href: 'https://discord.gg/grbpb8kGh',
  },
};

export const navigationConfig = [
  { label: 'Home', href: '/' },
  { label: 'Smart Cloud', href: '/smartcloud' },
  { label: 'Blog', href: '/blog' },
  { label: 'Shop', href: '/shop' },
  // { label: 'Waitlist', href: '/waitlist' },
  { label: 'About Us', href: '/about' },
  { label: 'For Developers', href: '/developers' },
];

export const footerNavigation = {
  explore: [
    { label: 'Home', href: '/' },
    { label: 'Smart Cloud', href: '/smartcloud' },
    { label: 'Blog', href: '/blog' },
    { label: 'Shop', href: '/shop' },
  ],
  company: [
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ],
};
