import { enGB, ruRU } from '@clerk/localizations';

import { getMessages } from './catalogues.js';
import type { Locale } from './locales.js';

/** The resource `ClerkProvider` takes as `localization`. */
export type ClerkLocalization = typeof enGB;

/**
 * Clerk's screens in the interface language, for both front ends. Russian and
 * English start from Clerk's own catalogues; Clerk ships no Uzbek, so Uzbek
 * starts from British English with every screen a visitor meets on the way in
 * (sign-in, sign-up, codes, account and organization menus) translated from
 * `webAuth.clerk`. The same keys override the Russian and English wording, so
 * the product speaks with one voice ("Pintell", not "the application").
 *
 * A separate entry point (`@pintell/i18n/clerk`), so the API and the worker,
 * which read the catalogues too, never load Clerk's.
 */
export function clerkLocalization(locale: Locale): ClerkLocalization {
  const base = locale === 'ru' ? ruRU : enGB;
  const label = getMessages(locale).webAuth.clerk;
  return {
    ...base,
    locale: locale === 'uz' ? 'uz-UZ' : base.locale,
    formButtonPrimary: label.continue,
    dividerText: label.or,
    backButton: label.back,
    formFieldLabel__emailAddress: label.emailLabel,
    formFieldLabel__emailAddress_username: label.emailOrUsernameLabel,
    formFieldInputPlaceholder__emailAddress: label.emailPlaceholder,
    formFieldInputPlaceholder__password: label.passwordPlaceholder,
    formFieldInputPlaceholder__signUpPassword: label.newPasswordPlaceholder,
    formFieldLabel__password: label.passwordLabel,
    formFieldLabel__phoneNumber: label.phoneLabel,
    formFieldLabel__firstName: label.firstNameLabel,
    formFieldLabel__lastName: label.lastNameLabel,
    formFieldLabel__organizationName: label.organizationNameLabel,
    formFieldLabel__organizationSlug: label.organizationSlugLabel,
    formFieldAction__forgotPassword: label.forgotPassword,
    signIn: {
      ...base.signIn,
      start: {
        ...base.signIn?.start,
        title: label.signInTitle,
        subtitle: label.signInSubtitle,
        actionText: label.signInActionText,
        actionLink: label.signInActionLink,
      },
      password: { ...base.signIn?.password, title: label.passwordTitle },
      emailCode: {
        ...base.signIn?.emailCode,
        title: label.emailCodeTitle,
        subtitle: label.emailCodeSubtitle,
        formTitle: label.verificationCode,
        resendButton: label.resendCode,
      },
      // The code asked after the password on a device Clerk has not seen
      // before: its own screen, with its own keys and a notice saying why.
      emailCodeMfa: {
        ...base.signIn?.emailCodeMfa,
        title: label.emailCodeTitle,
        subtitle: label.emailCodeSubtitle,
        formTitle: label.verificationCode,
        resendButton: label.resendCode,
      },
      newDeviceVerificationNotice: label.newDeviceNotice,
    },
    signUp: {
      ...base.signUp,
      start: {
        ...base.signUp?.start,
        title: label.signUpTitle,
        subtitle: label.signUpSubtitle,
        actionText: label.signUpActionText,
        actionLink: label.signUpActionLink,
      },
      emailCode: {
        ...base.signUp?.emailCode,
        title: label.emailCodeTitle,
        subtitle: label.emailCodeSubtitle,
        formTitle: label.verificationCode,
        resendButton: label.resendCode,
      },
    },
    userButton: {
      ...base.userButton,
      action__manageAccount: label.manageAccount,
      action__signOut: label.signOut,
    },
    organizationSwitcher: {
      ...base.organizationSwitcher,
      action__createOrganization: label.createOrganization,
      action__manageOrganization: label.manageOrganization,
      notSelected: label.noOrganizationSelected,
      personalWorkspace: label.personalAccount,
    },
    organizationProfile: organizationProfile(base, label.organization),
    badge__you: label.organization.you,
    membershipRole__admin: label.organization.roleAdmin,
    membershipRole__basicMember: label.organization.roleMember,
    createOrganization: {
      ...base.createOrganization,
      title: label.createOrganizationTitle,
      formButtonSubmit: label.createOrganization,
    },
    unstable__errors: {
      ...base.unstable__errors,
      form_identifier_not_found: label.errors.identifierNotFound,
      form_password_incorrect: label.errors.passwordIncorrect,
      form_code_incorrect: label.errors.codeIncorrect,
      form_identifier_exists__email_address: label.errors.emailTaken,
      form_param_format_invalid__email_address: label.errors.emailInvalid,
      form_password_pwned: label.errors.passwordPwned,
      passwordComplexity: {
        ...base.unstable__errors?.passwordComplexity,
        sentencePrefix: label.errors.passwordRulesPrefix,
        minimumLength: clerkTemplate(label.errors.passwordMinLength),
        maximumLength: clerkTemplate(label.errors.passwordMaxLength),
        requireLowercase: label.errors.passwordLowercase,
        requireUppercase: label.errors.passwordUppercase,
        requireNumbers: label.errors.passwordNumber,
        requireSpecialCharacter: label.errors.passwordSpecial,
      },
    },
  };
}

type OrganizationLabels = ReturnType<typeof getMessages>['webAuth']['clerk']['organization'];

/**
 * The organization panel members meet on the organization page: its menu, the
 * profile and leave/delete screens, the members, invitations and requests
 * tables and the invite form. The verified-domain screens keep Clerk's wording.
 */
function organizationProfile(
  base: ClerkLocalization,
  label: OrganizationLabels,
): ClerkLocalization['organizationProfile'] {
  const profile = base.organizationProfile;
  const danger = profile?.profilePage?.dangerSection;
  const members = profile?.membersPage;
  const typeName = clerkTemplate(label.typeName);
  return {
    ...profile,
    navbar: {
      ...profile?.navbar,
      title: label.title,
      description: label.description,
      general: label.general,
      members: label.members,
    },
    start: {
      ...profile?.start,
      headerTitle__general: label.general,
      headerTitle__members: label.members,
      profileSection: {
        ...profile?.start?.profileSection,
        title: label.profileTitle,
        primaryButton: label.updateProfile,
        uploadAction__title: label.logo,
      },
    },
    profilePage: {
      ...profile?.profilePage,
      title: label.updateProfile,
      successMessage: label.profileUpdated,
      dangerSection: {
        ...danger,
        title: label.danger,
        leaveOrganization: {
          ...danger?.leaveOrganization,
          title: label.leaveTitle,
          messageLine1: label.leaveConfirm,
          messageLine2: label.irreversible,
          actionDescription: typeName,
          successMessage: label.leaveDone,
        },
        deleteOrganization: {
          ...danger?.deleteOrganization,
          title: label.deleteTitle,
          messageLine1: label.deleteConfirm,
          messageLine2: label.irreversible,
          actionDescription: typeName,
          successMessage: label.deleteDone,
        },
      },
    },
    membersPage: {
      ...members,
      action__invite: label.invite,
      detailsTitle__emptyRow: label.noMembers,
      start: {
        ...members?.start,
        headerTitle__members: label.members,
        headerTitle__invitations: label.invitations,
        headerTitle__requests: label.requests,
      },
      activeMembersTab: {
        ...members?.activeMembersTab,
        tableHeader__user: label.user,
        tableHeader__joined: label.joined,
        tableHeader__role: label.role,
        tableHeader__actions: label.actions,
        menuAction__remove: label.removeMember,
      },
      invitedMembersTab: {
        ...members?.invitedMembersTab,
        tableHeader__invited: label.invited,
        menuAction__revoke: label.revokeInvitation,
      },
      invitationsTab: { ...members?.invitationsTab, table__emptyRow: label.noInvitations },
      requestsTab: {
        ...members?.requestsTab,
        tableHeader__requested: label.requested,
        menuAction__approve: label.approve,
        menuAction__reject: label.reject,
        table__emptyRow: label.noRequests,
      },
    },
    invitePage: {
      ...profile?.invitePage,
      title: label.inviteTitle,
      subtitle: label.inviteSubtitle,
      formButtonPrimary__continue: label.sendInvitations,
      selectDropdown__role: label.selectRole,
      successMessage: label.invitationsSent,
      detailsTitle__inviteFailed: clerkTemplate(label.inviteFailed),
    },
  };
}

/** Catalogues use ICU `{name}` arguments; Clerk interpolates `{{name}}`. */
function clerkTemplate(message: string): string {
  return message.replace(/\{(\w+)\}/g, '{{$1}}');
}
