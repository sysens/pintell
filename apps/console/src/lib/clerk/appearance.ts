/**
 * Clerk components drawn with the design-system tokens, as on the public site. Values
 * are CSS variables, so the sign-in card and the account menu follow the light and dark
 * themes instead of carrying their own palette.
 */
export const clerkAppearance = {
  variables: {
    colorPrimary: 'var(--primary)',
    colorPrimaryForeground: 'var(--primary-foreground)',
    colorForeground: 'var(--foreground)',
    colorMutedForeground: 'var(--muted-foreground)',
    colorMuted: 'var(--muted)',
    colorBackground: 'var(--card)',
    colorInput: 'var(--background)',
    colorInputForeground: 'var(--foreground)',
    colorNeutral: 'var(--foreground)',
    // A base colour: Clerk draws borders at 11–28% of it, so a pale token here
    // leaves the verification-code boxes invisible (see the public site's theme).
    colorBorder: 'var(--foreground)',
    colorDanger: 'var(--destructive)',
    colorSuccess: 'var(--success)',
    colorWarning: 'var(--warning)',
    colorRing: 'var(--ring)',
    borderRadius: '0.5rem',
    fontFamily: 'var(--font-sans)',
    fontSize: '0.875rem',
  },
} as const;
