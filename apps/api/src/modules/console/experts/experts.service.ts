import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import {
  type ConsoleExpert,
  ensureError,
  type ExpertInput,
  type ExpertPhotoUploadBody,
  type ExpertPhotoUploadTicket,
  type Locale,
} from '@pintell/contracts';
import type { Executor } from '@pintell/db';

import { AppError, notFound } from '../../../common/errors/app-error.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { isUniqueViolation } from '../shared/errors.js';
import { type ExpertWritePlan, planExpertWrite } from './expert-input.js';
import { ExpertPhotos } from './expert-photos.js';
import { ExpertWriterRepository } from './expert-writer.repository.js';
import { ExpertsQueryService } from './experts-query.service.js';
import { ExpertsRepository } from './experts.repository.js';

export type ExpertWriter = Pick<
  ExpertWriterRepository,
  | 'transaction'
  | 'category'
  | 'terms'
  | 'roleSlugs'
  | 'insertExpert'
  | 'updateExpert'
  | 'replaceProfile'
  | 'deleteExpert'
  | 'photoHolders'
>;
export type ExpertLookup = Pick<ExpertsRepository, 'find' | 'matching'>;
export type PhotoKeeper = Pick<ExpertPhotos, 'ticket' | 'verify' | 'adopt' | 'discard'>;
export type ExpertReader = Pick<ExpertsQueryService, 'detail'>;
export type AuditWriter = Pick<AuditService, 'record'>;
export type CacheInvalidator = Pick<CacheService, 'invalidateTags'>;

function duplicate(field: 'fullName' | 'linkedinUrl', existingId: string): AppError {
  const what = field === 'fullName' ? 'An expert with this name' : 'This LinkedIn profile';
  return new AppError('duplicate_expert', 409, `${what} already exists (${existingId}).`, {
    fields: [{ path: field, code: 'duplicate' }],
  });
}

/**
 * Expert profile writes (L-53, L-55): create, full replace, delete, photo
 * upload tickets. Duplicates are refused before writing and, for a race the
 * check cannot close, by the unique indexes on the name key and LinkedIn URL.
 */
@Injectable()
export class ExpertsService {
  constructor(
    @Inject(ExpertWriterRepository) private readonly writer: ExpertWriter,
    @Inject(ExpertsRepository) private readonly experts: ExpertLookup,
    @Inject(ExpertPhotos) private readonly photos: PhotoKeeper,
    @Inject(ExpertsQueryService) private readonly reader: ExpertReader,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @Inject(CacheService) private readonly cache: CacheInvalidator,
  ) {}

  photoTicket(
    body: ExpertPhotoUploadBody,
    expertId: string | null,
  ): Promise<ExpertPhotoUploadTicket> {
    return this.photos.ticket(body, expertId);
  }

  async create(input: ExpertInput, actor: ConsoleActor, locale: Locale): Promise<ConsoleExpert> {
    const plan = await planExpertWrite(input, this.writer, null);
    await this.assertUnique(plan, null);
    const id = randomUUID();
    const photoKey = await this.takePhoto(input.photoKey, null, id, null);
    await this.writeWithPhoto(input.photoKey, photoKey, async (tx) => {
      await this.writer.insertExpert(id, { ...plan.fields, photoKey }, actor.userId, tx);
      await this.writer.replaceProfile(id, plan.profile, tx);
      await this.audit.record(
        auditEntry(actor, {
          action: 'expert.create',
          targetType: 'expert',
          targetId: id,
          metadata: { categoryId: plan.fields.categoryId, roles: [...plan.profile.typeSlugs] },
        }),
        tx,
      );
    });
    await this.cache.invalidateTags(['experts']);
    return this.reader.detail(id, locale);
  }

  async replace(
    id: string,
    input: ExpertInput,
    actor: ConsoleActor,
    locale: Locale,
  ): Promise<ConsoleExpert> {
    const current = await this.experts.find(id);
    if (current === null) {
      throw notFound('The expert does not exist.');
    }
    const plan = await planExpertWrite(input, this.writer, { categoryId: current.categoryId });
    await this.assertUnique(plan, id);
    const photoKey = await this.takePhoto(input.photoKey, current.photoKey, id, id);
    const photoChanged = photoKey !== current.photoKey;
    await this.writeWithPhoto(input.photoKey, photoKey, async (tx) => {
      await this.writer.updateExpert(id, { ...plan.fields, photoKey }, tx);
      await this.writer.replaceProfile(id, plan.profile, tx);
      await this.audit.record(
        auditEntry(actor, {
          action: 'expert.update',
          targetType: 'expert',
          targetId: id,
          metadata: {
            renamed: current.fullName !== plan.fields.fullName,
            category: { before: current.categoryId, after: plan.fields.categoryId },
            photoChanged,
            roles: [...plan.profile.typeSlugs],
          },
        }),
        tx,
      );
    });
    if (photoChanged && current.photoKey !== null) {
      await this.discardUnshared(current.photoKey);
    }
    await this.cache.invalidateTags(['experts']);
    return this.reader.detail(id, locale);
  }

  /** Idempotent: an expert already gone is a success. */
  async remove(id: string, actor: ConsoleActor): Promise<void> {
    const removed = await this.writer.transaction(async (tx) => {
      const deleted = await this.writer.deleteExpert(id, tx);
      if (deleted !== undefined) {
        await this.audit.record(
          auditEntry(actor, {
            action: 'expert.delete',
            targetType: 'expert',
            targetId: id,
            metadata: { hadPhoto: deleted.photoKey !== null },
          }),
          tx,
        );
      }
      return deleted;
    });
    if (removed !== undefined && removed.photoKey !== null) {
      await this.discardUnshared(removed.photoKey);
    }
    await this.cache.invalidateTags(['experts']);
  }

  /**
   * The photo key the expert will keep. A new choice must be an uploaded
   * image in a slot this expert may use (`scope`: its id, or null before it
   * exists) that no other expert holds; a staged upload is copied into the
   * expert's own folder (see `ExpertPhotos`).
   */
  private async takePhoto(
    requested: string | null,
    current: string | null,
    expertId: string,
    scope: string | null,
  ): Promise<string | null> {
    if (requested === null || requested === current) {
      return requested;
    }
    await this.photos.verify(requested, scope);
    const others = (await this.writer.photoHolders(requested)).filter(
      (holder) => holder !== expertId,
    );
    if (others.length > 0) {
      throw new AppError(
        'conflict',
        409,
        'This photo belongs to another expert; upload it again.',
        {
          fields: [{ path: 'photoKey', code: 'in_use' }],
        },
      );
    }
    return this.photos.adopt(requested, expertId);
  }

  /**
   * Runs the write; afterwards the staged original of a copied photo is
   * deleted, and on failure the copy nobody points at is deleted instead.
   */
  private async writeWithPhoto(
    requested: string | null,
    kept: string | null,
    work: (tx: Executor) => Promise<void>,
  ): Promise<void> {
    const copied = requested !== null && kept !== null && kept !== requested;
    try {
      await this.write(work);
    } catch (error) {
      if (copied) {
        await this.photos.discard(kept);
      }
      throw error;
    }
    if (copied) {
      await this.photos.discard(requested);
    }
  }

  /** Never deletes a photo another expert still points at (rows saved before photos were copied). */
  private async discardUnshared(photoKey: string): Promise<void> {
    if ((await this.writer.photoHolders(photoKey)).length === 0) {
      await this.photos.discard(photoKey);
    }
  }

  private async assertUnique(plan: ExpertWritePlan, excludeId: string | null): Promise<void> {
    const matches = await this.experts.matching(
      plan.fields.identityKey,
      plan.fields.linkedinUrl,
      excludeId,
    );
    const sameName = matches.find((row) => row.identityKey === plan.fields.identityKey);
    if (sameName !== undefined) {
      throw duplicate('fullName', sameName.id);
    }
    const sameLink = matches.find(
      (row) => plan.fields.linkedinUrl !== null && row.linkedinUrl === plan.fields.linkedinUrl,
    );
    if (sameLink !== undefined) {
      throw duplicate('linkedinUrl', sameLink.id);
    }
  }

  /** A unique violation here is the race the pre-check could not close. */
  private async write<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    try {
      return await this.writer.transaction(work);
    } catch (error) {
      const failure = ensureError(error);
      if (isUniqueViolation(failure, 'experts_identity_key_key')) {
        throw new AppError('duplicate_expert', 409, 'An expert with this name already exists.');
      }
      if (isUniqueViolation(failure, 'experts_linkedin_url_key')) {
        throw new AppError('duplicate_expert', 409, 'This LinkedIn profile already exists.');
      }
      if (isUniqueViolation(failure, 'expert_languages_expert_language_key')) {
        throw new AppError('invalid', 400, 'A language is listed more than once.');
      }
      throw failure;
    }
  }
}
