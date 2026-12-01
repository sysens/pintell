import type { TenderRadarResponse } from '@pintell/contracts';

import { STUB_DATABASE } from '../../member/testing/stubs.js';
import { RadarRepository } from '../radar.repository.js';
import { RadarService } from '../radar.service.js';

/**
 * A radar service that answers what the test sets: `pending` by default, as
 * for a notice the radar has not run on. `failing` makes the read throw.
 */
export class FixedRadar extends RadarService {
  response: TenderRadarResponse = { state: 'pending' };
  failing = false;
  readonly asked: string[] = [];

  constructor() {
    super(new RadarRepository(STUB_DATABASE));
  }

  override forNotice(noticeId: string): Promise<TenderRadarResponse> {
    this.asked.push(noticeId);
    return this.failing
      ? Promise.reject(new Error('radar store unavailable'))
      : Promise.resolve(this.response);
  }
}
