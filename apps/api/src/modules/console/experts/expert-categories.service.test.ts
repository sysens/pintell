import { describe, expect, it } from 'vitest';

import {
  actor,
  AuditRecorder,
  CacheRecorder,
  FakeTransactions,
  NOW,
} from '../testing/console-fakes.js';
import type { CategoryChange, CategoryRow } from './expert-categories.repository.js';
import { ExpertCategoriesService, type CategoryStore } from './expert-categories.service.js';

const ID = '99999999-9999-4999-8999-999999999999';

function row(overrides: Partial<CategoryRow> = {}): CategoryRow {
  return {
    id: ID,
    slug: 'mep-engineer',
    nameEn: 'MEP Engineer',
    nameUz: 'Muhandislik tizimlari (MEP) muhandisi',
    nameRu: 'Инженер по инженерным системам (MEP)',
    isActive: true,
    position: 3,
    expertCount: 0,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function setup(state: { inUse?: boolean; exists?: boolean; taken?: boolean } = {}) {
  let current: CategoryRow | null = state.exists === false ? null : row();
  const changes: CategoryChange[] = [];
  const inserted: { slug: string; name: string }[] = [];
  const transactions = new FakeTransactions();
  const store: CategoryStore = {
    transaction: transactions.run,
    list: () => Promise.resolve(current === null ? [] : [current]),
    find: () => Promise.resolve(current),
    nameTaken: () => Promise.resolve(state.taken === true),
    insert: (values) => {
      inserted.push(values);
      current = row({
        slug: values.slug,
        nameEn: values.name,
        nameUz: values.name,
        nameRu: values.name,
      });
      return Promise.resolve(ID);
    },
    update: (_id, change) => {
      changes.push(change);
      if (current !== null && change.isActive !== undefined) {
        current = { ...current, isActive: change.isActive };
      }
      return Promise.resolve();
    },
    deleteIfUnused: () => {
      if (current === null) {
        return Promise.resolve('missing' as const);
      }
      if (state.inUse === true) {
        return Promise.resolve('in_use' as const);
      }
      current = null;
      return Promise.resolve('deleted' as const);
    },
  };
  const audit = new AuditRecorder();
  const cache = new CacheRecorder();
  const service = new ExpertCategoriesService(store, audit, cache);
  return { service, changes, inserted, audit, cache };
}

describe('ExpertCategoriesService', () => {
  it('deletes an unused category', async () => {
    const { service, audit, cache } = setup();
    await expect(service.remove(ID, actor, 'en')).resolves.toEqual({ outcome: 'deleted' });
    expect(audit.actions()).toEqual(['expert_category.delete']);
    expect(cache.invalidated).toEqual([['experts']]);
  });

  it('deactivates a category an expert still carries, and says so', async () => {
    const { service, changes, audit } = setup({ inUse: true });
    const result = await service.remove(ID, actor, 'ru');
    expect(result).toMatchObject({
      outcome: 'deactivated',
      category: { id: ID, isActive: false, name: 'Инженер по инженерным системам (MEP)' },
    });
    expect(changes).toEqual([{ isActive: false }]);
    expect(audit.actions()).toEqual(['expert_category.deactivate']);
  });

  it('treats deleting a missing category as done, without an audit row', async () => {
    const { service, audit } = setup({ exists: false });
    await expect(service.remove(ID, actor, 'en')).resolves.toEqual({ outcome: 'deleted' });
    expect(audit.entries).toEqual([]);
  });

  it('creates with one name in every language and a slug; refuses a taken name', async () => {
    const { service, inserted } = setup({ exists: false });
    const created = await service.create(
      { name: 'Quantity Surveyor', isActive: true, position: 7 },
      actor,
      'uz',
    );
    expect(inserted[0]).toMatchObject({ slug: 'quantity-surveyor', name: 'Quantity Surveyor' });
    expect(created.name).toBe('Quantity Surveyor');

    const taken = setup({ taken: true });
    await expect(
      taken.service.create({ name: 'MEP engineer', isActive: true, position: 0 }, actor, 'en'),
    ).rejects.toMatchObject({ code: 'category_exists', status: 409 });
  });

  it('renames only the name in the operator language', async () => {
    const { service, changes } = setup();
    await service.update(ID, { name: 'Mechanical, Electrical and Plumbing' }, actor, 'en');
    expect(changes).toEqual([
      { name: { locale: 'en', value: 'Mechanical, Electrical and Plumbing' } },
    ]);
  });
});
