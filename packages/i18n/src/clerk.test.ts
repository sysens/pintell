import { describe, expect, it } from 'vitest';

import { getMessages } from './catalogues.js';
import { clerkLocalization } from './clerk.js';
import { LOCALES } from './locales.js';

describe('clerkLocalization', () => {
  it('titles the sign-in screen from the product catalogue in every locale', () => {
    for (const locale of LOCALES) {
      const label = getMessages(locale).webAuth.clerk;
      const localization = clerkLocalization(locale);
      expect(localization.signIn?.start?.title).toBe(label.signInTitle);
      expect(localization.formButtonPrimary).toBe(label.continue);
      expect(localization.userButton?.action__signOut).toBe(label.signOut);
    }
  });

  it('words the code asked on a new device like the first code, and says why', () => {
    for (const locale of LOCALES) {
      const label = getMessages(locale).webAuth.clerk;
      const signIn = clerkLocalization(locale).signIn;
      expect(signIn?.emailCodeMfa?.title).toBe(label.emailCodeTitle);
      expect(signIn?.emailCodeMfa?.subtitle).toBe(label.emailCodeSubtitle);
      expect(signIn?.emailCodeMfa?.resendButton).toBe(label.resendCode);
      expect(signIn?.newDeviceVerificationNotice).toBe(label.newDeviceNotice);
    }
    // Uzbek starts from Clerk's English: left alone, this screen stayed English.
    expect(clerkLocalization('uz').signIn?.newDeviceVerificationNotice).toContain('yangi qurilma');
  });

  it('tags Uzbek as uz-UZ and keeps Clerk’s own tag elsewhere', () => {
    expect(clerkLocalization('uz').locale).toBe('uz-UZ');
    expect(clerkLocalization('ru').locale).toBe('ru-RU');
    expect(clerkLocalization('en').locale).toBe('en-GB');
  });

  it('translates the common sign-in errors and password rules into Uzbek', () => {
    const errors = clerkLocalization('uz').unstable__errors;
    expect(errors?.form_password_incorrect).toBe(
      getMessages('uz').webAuth.clerk.errors.passwordIncorrect,
    );
    // Clerk interpolates `{{length}}`; the catalogue keeps valid ICU `{length}`.
    expect(errors?.passwordComplexity?.minimumLength).toBe('kamida {{length}} ta belgi');
    expect(clerkLocalization('uz').formFieldInputPlaceholder__signUpPassword).toBe(
      'Parol oʻylab toping',
    );
  });

  it('puts the organization panel in Uzbek, with Clerk’s placeholders', () => {
    const panel = clerkLocalization('uz').organizationProfile;
    expect(panel?.navbar?.title).toBe('Tashkilot');
    expect(panel?.membersPage?.activeMembersTab?.tableHeader__role).toBe('Roli');
    expect(clerkLocalization('uz').membershipRole__admin).toBe('Administrator');
    expect(panel?.profilePage?.dangerSection?.leaveOrganization?.actionDescription).toBe(
      'Davom etish uchun quyida «{{organizationName}}» deb yozing.',
    );
    // Screens the catalogue leaves alone keep Clerk's own entries.
    expect(panel?.verifyDomainPage?.title).toBeTypeOf('string');
  });

  it('keeps Clerk’s wording for screens the catalogue does not override', () => {
    const russian = clerkLocalization('ru');
    expect(russian.signIn?.start?.actionLink__use_phone).toBeTypeOf('string');
    expect(russian.signIn?.start?.actionLink__use_phone).not.toBe(
      clerkLocalization('en').signIn?.start?.actionLink__use_phone,
    );
  });
});
