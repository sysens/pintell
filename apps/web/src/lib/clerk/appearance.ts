/**
 * Clerk components drawn with the design-system tokens. Values are CSS
 * variables, so the sign-in card, menus and dialogs follow the light and dark
 * themes with the rest of the page instead of carrying their own palette.
 *
 * Element overrides are style objects rather than utility classes: Clerk
 * injects its styles outside the cascade layers Tailwind writes into, so a
 * class would lose to them. The card, heading, fields and buttons take the
 * product's radius, hairline border, layered shadow and Onest headings.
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
    // A base colour, not a finished one: Clerk draws every border at 11–28% of
    // it. Given the pale `--border-strong`, field outlines came out at a
    // quarter of an already light grey, and the six boxes of a verification
    // code, which have no shadow of their own, were invisible until focused.
    colorBorder: 'var(--foreground)',
    colorDanger: 'var(--destructive)',
    colorSuccess: 'var(--success)',
    colorWarning: 'var(--warning)',
    colorRing: 'var(--ring)',
    borderRadius: '0.5rem',
    fontFamily: 'var(--font-sans)',
    fontSize: '0.875rem',
  },
  elements: {
    cardBox: {
      boxShadow: 'var(--card-shadow)',
      border: '1px solid var(--border)',
      borderRadius: 'calc(var(--radius) + 6px)',
    },
    headerTitle: {
      fontFamily: 'var(--font-display)',
      fontSize: '1.25rem',
      fontWeight: 700,
      letterSpacing: '-0.01em',
      color: 'var(--heading)',
    },
    headerSubtitle: { color: 'var(--muted-foreground)' },
    formFieldLabel: { fontWeight: 600, color: 'var(--foreground)' },
    formFieldInput: {
      height: '2.5rem',
      boxShadow: 'var(--shadow-xs)',
      transition: 'border-color 150ms ease-out, box-shadow 150ms ease-out',
    },
    formButtonPrimary: {
      height: '2.5rem',
      fontSize: '0.875rem',
      fontWeight: 600,
      textTransform: 'none',
      boxShadow: 'var(--shadow-xs)',
    },
    socialButtonsBlockButton: { height: '2.5rem', boxShadow: 'var(--shadow-xs)' },
    footerActionLink: { color: 'var(--link)', fontWeight: 600 },
    formFieldAction: { color: 'var(--link)', fontWeight: 600 },
    identityPreviewEditButton: { color: 'var(--link)' },
  },
} as const;
