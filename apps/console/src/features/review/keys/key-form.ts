import {
  createRequirementKeyBodySchema,
  updateRequirementKeyBodySchema,
  type CreateRequirementKeyBody,
  type FieldError,
  type LocalizedText,
  type RequirementGroup,
  type RequirementKeyDefinition,
  type UpdateRequirementKeyBody,
} from '@pintell/contracts';

/**
 * The create/edit form of a vocabulary key, as plain values, and its translation into the
 * contract bodies. Validation is the contract's schema, plus one rule of this screen: every
 * label must be written, because an empty label shows vendors a requirement with no name.
 */
export interface KeyFormValues {
  key: string;
  en: string;
  uz: string;
  ru: string;
  description: string;
  group: RequirementGroup;
  active: boolean;
}

export type KeyFormField = 'key' | 'en' | 'uz' | 'ru' | 'description' | 'group';
export type KeyFormIssue = 'required' | 'keyFormat' | 'tooLong' | 'invalid' | 'exists';
export type KeyFormErrors = Partial<Record<KeyFormField, KeyFormIssue>>;

export const LABEL_FIELDS = ['en', 'uz', 'ru'] as const;

export const EMPTY_KEY_FORM: KeyFormValues = {
  key: '',
  en: '',
  uz: '',
  ru: '',
  description: '',
  group: 'other',
  active: true,
};

export function formFromDefinition(definition: RequirementKeyDefinition): KeyFormValues {
  return {
    key: definition.key,
    en: definition.labels.en,
    uz: definition.labels.uz,
    ru: definition.labels.ru,
    description: definition.description ?? '',
    group: definition.group,
    active: definition.active,
  };
}

function labelsOf(values: KeyFormValues): LocalizedText {
  return { en: values.en.trim(), uz: values.uz.trim(), ru: values.ru.trim() };
}

function descriptionOf(values: KeyFormValues): string | null {
  const text = values.description.trim();
  return text === '' ? null : text;
}

function requiredLabels(values: KeyFormValues): KeyFormErrors {
  const errors: KeyFormErrors = {};
  for (const field of LABEL_FIELDS) {
    if (values[field].trim() === '') {
      errors[field] = 'required';
    }
  }
  return errors;
}

/** Maps an issue path (`key`, `labels.en`, `description`) to the form field it belongs to. */
export function fieldOfPath(path: readonly PropertyKey[]): KeyFormField | null {
  const [head, next] = path;
  if (head === 'key' || head === 'description' || head === 'group') {
    return head;
  }
  if (head === 'labels' && (next === 'en' || next === 'uz' || next === 'ru')) {
    return next;
  }
  return null;
}

function issueFor(field: KeyFormField, code: string): KeyFormIssue {
  if (field === 'key') {
    return 'keyFormat';
  }
  return code === 'too_big' ? 'tooLong' : 'invalid';
}

function collect(
  errors: KeyFormErrors,
  issues: readonly { path: readonly PropertyKey[]; code: string }[],
): KeyFormErrors {
  const merged = { ...errors };
  for (const issue of issues) {
    const field = fieldOfPath(issue.path);
    if (field !== null && merged[field] === undefined) {
      merged[field] = issueFor(field, issue.code);
    }
  }
  return merged;
}

export type FormResult<Body> =
  { kind: 'ok'; body: Body } | { kind: 'invalid'; errors: KeyFormErrors } | { kind: 'unchanged' };

export function toCreateBody(values: KeyFormValues): FormResult<CreateRequirementKeyBody> {
  const parsed = createRequirementKeyBodySchema.safeParse({
    key: values.key.trim(),
    labels: labelsOf(values),
    description: descriptionOf(values),
    group: values.group,
  });
  const errors = collect(requiredLabels(values), parsed.success ? [] : parsed.error.issues);
  if (!parsed.success || Object.keys(errors).length > 0) {
    return { kind: 'invalid', errors };
  }
  return { kind: 'ok', body: parsed.data };
}

/**
 * Only what changed is sent. A canonical key's labels, description and group belong to
 * Pintell, so for those only `active` is ever part of the body.
 */
export function toUpdateBody(
  definition: RequirementKeyDefinition,
  values: KeyFormValues,
): FormResult<UpdateRequirementKeyBody> {
  const patch: UpdateRequirementKeyBody = {};
  let errors: KeyFormErrors = {};
  if (!definition.isCanonical) {
    const labels = labelsOf(values);
    if (LABEL_FIELDS.some((field) => labels[field] !== definition.labels[field])) {
      patch.labels = labels;
      errors = requiredLabels(values);
    }
    const description = descriptionOf(values);
    if (description !== definition.description) {
      patch.description = description;
    }
    if (values.group !== definition.group) {
      patch.group = values.group;
    }
  }
  if (values.active !== definition.active) {
    patch.active = values.active;
  }
  if (Object.keys(patch).length === 0) {
    return { kind: 'unchanged' };
  }
  const parsed = updateRequirementKeyBodySchema.safeParse(patch);
  errors = collect(errors, parsed.success ? [] : parsed.error.issues);
  if (!parsed.success || Object.keys(errors).length > 0) {
    return { kind: 'invalid', errors };
  }
  return { kind: 'ok', body: parsed.data };
}

/** Field errors the API reported for a refused body (`invalid` with `fields`). */
export function errorsFromApi(fields: readonly FieldError[]): KeyFormErrors {
  return collect(
    {},
    fields.map((field) => ({ path: field.path.split('.'), code: field.code })),
  );
}
