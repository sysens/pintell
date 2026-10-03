import { Injectable } from '@nestjs/common';
import type { AiUsage, AiUsageTotals } from '@pintell/contracts';

import { type ConsoleSettings, InjectConsoleSettings } from '../shared/console-settings.js';
import { AiUsageRepository, type AiTotalsRow } from './ai-usage.repository.js';

const DAY_MS = 86_400_000;

function money(value: number): number {
  return Math.round(Math.max(0, value) * 1_000_000) / 1_000_000;
}

function count(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

function toTotals(row: AiTotalsRow): AiUsageTotals {
  return {
    requests: count(row.requests),
    ok: count(row.ok),
    failed: count(row.failed),
    inputTokens: count(row.inputTokens),
    outputTokens: count(row.outputTokens),
    costUsd: money(row.costUsd),
    averageMs: row.averageMs === null ? null : count(row.averageMs),
  };
}

/**
 * The console's AI usage page (`GET /v1/console/ai-usage`): every model call
 * the API and the workers logged in the window, summed and sliced by feature,
 * model and day, with the failure reasons and the latest calls.
 */
@Injectable()
export class AiUsageService {
  constructor(
    private readonly repository: AiUsageRepository,
    @InjectConsoleSettings() private readonly settings: ConsoleSettings,
  ) {}

  async usage(days: number, now: Date = new Date()): Promise<AiUsage> {
    const since = new Date(now.getTime() - days * DAY_MS);
    const [totals, byFeature, byModel, byDay, failures, recent, spend] = await Promise.all([
      this.repository.totals(since),
      this.repository.byFeature(since),
      this.repository.byModel(since),
      this.repository.byDay(since),
      this.repository.failures(since),
      this.repository.recent(since),
      this.repository.spend(now),
    ]);
    return {
      checkedAt: now.toISOString(),
      windowDays: days,
      route: this.settings.aiRoute,
      gateway: this.settings.aiGateway,
      extraction: {
        automatic: this.settings.extractionEnabled,
        dailyCapUsd: money(this.settings.extractionDailyCapUsd),
        monthlyCapUsd: money(this.settings.extractionMonthlyCapUsd),
        spentTodayUsd: money(spend.todayUsd),
        spentMonthUsd: money(spend.monthUsd),
      },
      totals: toTotals(totals),
      byFeature: byFeature.map((row) => ({ feature: row.feature, ...toTotals(row) })),
      byModel: byModel.map((row) => ({ model: row.model, ...toTotals(row) })),
      byDay: byDay.map((row) => ({ day: row.day, ...toTotals(row) })),
      failures: failures.map((row) => ({
        reason: row.reason ?? 'unknown',
        count: count(row.count),
      })),
      recent: recent.map((row) => ({
        id: row.id,
        at: row.createdAt.toISOString(),
        feature: row.feature,
        model: row.model,
        status: row.status,
        failure: row.failure,
        detail: row.detail,
        inputTokens: count(row.inputTokens),
        outputTokens: count(row.outputTokens),
        costUsd: money(row.costUsd),
        durationMs: count(row.durationMs),
      })),
    };
  }
}
