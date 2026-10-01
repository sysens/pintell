import { Injectable } from '@nestjs/common';

/**
 * The current time, injected so every "is it stale / due / open" decision can
 * be tested at a fixed instant. Processors read it once per job and reuse the
 * value: a job that asks twice can see a notice open at the start and closed
 * at the end of the same run.
 */
export abstract class Clock {
  abstract now(): Date;
}

@Injectable()
export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
