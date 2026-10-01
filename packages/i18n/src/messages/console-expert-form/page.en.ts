/** Page chrome of the expert form: headings, the category step, actions and save status. */
export const expertFormPageEn = {
  page: {
    createTitle: 'Add an expert',
    createDescription:
      'Fill in the CV as it should appear in the directory. Fields marked * are required.',
    editTitle: 'Edit {name}',
    editDescription: 'Saving replaces the whole profile with what this form shows.',
    directory: 'Experts',
    create: 'New expert',
    edit: 'Edit',
    notFound: 'This expert does not exist or has been deleted.',
    back: 'Back to the directory',
  },
  categoryStep: {
    title: 'Step 1 of 2: choose a category',
    description:
      'Every expert is filed under one category. Choose the one this person is added for; the CV form opens next.',
    listLabel: 'Active categories',
    experts: '{count, plural, one {# expert} other {# experts}}',
    empty: 'There are no active categories.',
    emptyHint: 'Create a category or reactivate one before adding experts.',
    manage: 'Manage categories',
    unavailable: 'The category in the link is not active. Choose another one.',
  },
  actions: {
    create: 'Add expert',
    save: 'Save changes',
    saving: 'Saving…',
    cancel: 'Cancel',
    discardTitle: 'Discard unsaved changes?',
    discardBody: 'The changes made in this form will be lost.',
    discard: 'Discard changes',
    keepEditing: 'Keep editing',
  },
  status: {
    created: 'Expert “{name}” added.',
    updated: 'Changes to “{name}” saved.',
    invalid: 'Some fields need attention. Fix the highlighted fields and save again.',
    blockedDuplicate: 'Saving is blocked while a matching expert exists.',
    blockedChecking: 'Checking for duplicates before saving…',
    blockedUpload: 'Saving is available once the photo upload finishes.',
    saveFailed: 'The expert was not saved.',
    photo: {
      unsupported: 'The photo must be a JPEG, PNG or WebP image.',
      too_big: 'The photo is too large: at most 5 MB and 8192 pixels a side.',
      upload_incomplete: 'The photo upload did not finish. Upload it again.',
      in_use: 'Another expert already uses this photo. Upload a new one.',
      changed: 'The photo changed while saving. Save again.',
    },
  },
} as const;
