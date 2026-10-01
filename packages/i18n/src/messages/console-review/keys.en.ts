/** The requirement-key vocabulary (`/review/keys`, R9). */
export const keysEn = {
  keys: {
    title: 'Requirement keys',
    description:
      'The vocabulary requirements are filed under. Canonical keys come with Pintell and can only be deactivated; “other:” keys are criteria the model found outside the vocabulary, waiting to be merged into a key.',
    caption: 'Requirement keys',
    count: '{count, plural, one {# key} other {# keys}}',
    filter: {
      search: 'Search keys',
      searchPlaceholder: 'Key or label',
      group: 'Group',
      pendingOnly: 'Only “other:” keys awaiting promotion',
      includeInactive: 'Include inactive keys',
    },
    column: {
      key: 'Key',
      labels: 'Labels',
      group: 'Group',
      description: 'Description',
      status: 'Status',
      usage: 'Requirements',
      updated: 'Updated',
      actions: 'Actions',
    },
    language: { en: 'EN', uz: 'UZ', ru: 'RU' },
    canonical: 'Canonical',
    awaitingPromotion: 'Awaiting promotion',
    active: 'Active',
    inactive: 'Inactive',
    empty: 'No key matches these filters.',
    form: {
      key: 'Key',
      keyHint:
        'snake_case: lowercase Latin letters, digits and underscores, starting with a letter; 2 to 57 characters.',
      labelEn: 'Label in English',
      labelUz: 'Label in Uzbek',
      labelRu: 'Label in Russian',
      description: 'Description',
      descriptionHint: 'Optional. What the requirement covers, in a sentence or two.',
      group: 'Group',
      active: 'Active',
      activeHint: 'Inactive keys are no longer offered to the extraction model.',
      canonicalNote: 'Canonical keys come with Pintell: only whether they are active can change.',
      error: {
        required: 'Fill in this field.',
        keyFormat:
          'Use snake_case: lowercase Latin letters, digits and underscores, starting with a letter.',
        tooLong: 'Keep it to 1000 characters or fewer.',
        invalid: 'This value is not accepted.',
        exists: 'A key with this name already exists.',
      },
    },
    create: {
      button: 'New key',
      title: 'New requirement key',
      description: 'The key joins the vocabulary the extraction model is offered.',
      submit: 'Create key',
      created: 'Key {key} created.',
    },
    edit: {
      button: 'Edit',
      label: 'Edit {key}',
      title: 'Edit {key}',
      description: 'Changes apply to every requirement filed under this key.',
      submit: 'Save changes',
      saved: 'Key {key} saved.',
      unchanged: 'Nothing has changed yet.',
    },
    remove: {
      button: 'Delete',
      title: 'Delete {key}?',
      body: 'No requirement uses this key. It leaves the vocabulary for good.',
      deleted: 'Key {key} deleted.',
      inUse:
        'Requirements use this key, so it cannot be deleted. Merge it into another key instead.',
    },
    merge: {
      button: 'Merge into…',
      label: 'Merge {key} into another key',
      title: 'Merge {key} into another key',
      body: 'Every requirement filed under {key} moves to the key you choose, and {key} is deleted.',
      target: 'Target key',
      targetHint: 'To promote it into a new key, create that key first, then merge into it.',
      moves:
        '{count, plural, one {# requirement moves into {target}.} other {# requirements move into {target}.}}',
      choose: 'Choose the key to merge into.',
      submit: 'Merge',
      merged:
        '{count, plural, one {Moved # requirement into {key}.} other {Moved # requirements into {key}.}}',
    },
  },
} as const;
