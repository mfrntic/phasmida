/**
 * Navigation configuration for public pages.
 * Single source of truth for route structure and labels.
 */

export const navigationConfig = [
  { label: 'Home', href: '/' },
  { label: 'Smart Cloud', href: '/smartcloud' },
  { label: 'For Developers', href: '/developers' },
  { label: 'Blog', href: '/blog' },
  // { label: 'Waitlist', href: '/waitlist' },
  { label: 'About Us', href: '/about' },
];

export const footerNavigation = {
  explore: [
    { label: 'Home', href: '/' },
    { label: 'Smart Cloud', href: '/smartcloud' },
    { label: 'For Developers', href: '/developers' },
    { label: 'Blog', href: '/blog' },
  ],
  company: [
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ],
};
