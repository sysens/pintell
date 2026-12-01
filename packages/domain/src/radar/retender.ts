import type { RadarFinding, RadarResult } from '@pintell/contracts';

import { daysBetween, shiftYears } from './dates.js';
import { evidence } from './evidence.js';
import type { RadarNotice } from './inputs.js';
import { competitionRank, methodKind } from './methods.js';
import { awardDates, prepare, sameAssignment } from './retender-match.js';
import { clear, finding, notApplicable, notChecked, signal } from './types.js';

const PRE_AWARD = new Set([
  'Request for Expression of Interest',
  'Invitation for Bids',
  'Invitation for Prequalification',
]);

export { referenceBase } from './retender-match.js';

export interface NoticeFamily {
  readonly notices: readonly RadarNotice[];
  readonly methodDropped: boolean;
  readonly methodChanged: boolean;
}

/**
 * Pre-award notices of one project grouped into "the same assignment
 * advertised again". Notices less than ten days apart are the same round
 * (a notice and its copy), not a re-tender. The project's award notices
 * tell a failed round from a finished one.
 */
export function noticeFamilies(notices: readonly RadarNotice[]): NoticeFamily[] {
  const candidates = notices
    .filter((notice) => PRE_AWARD.has(notice.noticeType ?? '') && notice.noticeDate !== null)
    .sort((left, right) => (left.noticeDate ?? '').localeCompare(right.noticeDate ?? ''));
  const prepared = candidates.map(prepare);
  const awarded = awardDates(notices);
  const parent = candidates.map((_, index) => index);
  const root = (index: number): number => {
    let current = index;
    while (parent[current] !== current) {
      current = parent[current] ?? current;
    }
    return current;
  };
  prepared.forEach((left, i) => {
    for (let j = i + 1; j < prepared.length; j += 1) {
      const right = prepared[j];
      if (right !== undefined && sameAssignment(left, right, awarded)) {
        parent[root(j)] = root(i);
      }
    }
  });
  const groups = new Map<number, RadarNotice[]>();
  candidates.forEach((notice, index) => {
    const key = root(index);
    groups.set(key, [...(groups.get(key) ?? []), notice]);
  });
  return [...groups.values()].flatMap((group): NoticeFamily[] => {
    const first = group[0];
    const last = group[group.length - 1];
    if (
      first === undefined ||
      last === undefined ||
      (daysBetween(first.noticeDate ?? '', last.noticeDate ?? '') ?? 0) < 10
    ) {
      return [];
    }
    const kinds = group.map((notice) => methodKind(notice.methodCode));
    const [firstRank, lastRank] = [
      competitionRank(kinds[0] ?? 'unknown'),
      competitionRank(kinds[kinds.length - 1] ?? 'unknown'),
    ];
    return [
      {
        notices: group,
        methodChanged:
          new Set(group.map((notice) => (notice.methodCode ?? '').toUpperCase())).size > 1,
        methodDropped: lastRank > 0 && firstRank > lastRank,
      },
    ];
  });
}

function familyProof(family: NoticeFamily): ReturnType<typeof evidence>[] {
  return family.notices.map((notice) =>
    evidence(
      'notice_fields',
      `${notice.id} · ${notice.noticeDate ?? '—'} · ${notice.bidReference ?? '—'} · ${notice.methodCode ?? '—'} · ${notice.title ?? ''}`,
      {
        highlights: [notice.bidReference, notice.methodCode],
        noticeId: notice.id,
        url: notice.url,
      },
    ),
  );
}

function familyFacts(family: NoticeFamily): Record<string, string | number | boolean> {
  return {
    rounds: family.notices.length,
    notices: family.notices.map((notice) => notice.id).join(', '),
    methods: family.notices.map((notice) => notice.methodCode ?? '?').join(' → '),
    first: family.notices[0]?.noticeDate ?? '',
    last: family.notices[family.notices.length - 1]?.noticeDate ?? '',
  };
}

/** This notice's assignment advertised more than once, and whether competition was reduced. */
export function retender(notice: RadarNotice, families: readonly NoticeFamily[]): RadarResult {
  const code = 'retender';
  if (!PRE_AWARD.has(notice.noticeType ?? '')) {
    return notApplicable(code, 'not_opportunity');
  }
  const family = families.find((item) => item.notices.some((member) => member.id === notice.id));
  if (family === undefined) {
    return clear(code, {});
  }
  const kind = family.methodDropped ? 'retender_method_change' : 'retender_same_method';
  const severity = family.methodDropped ? 'medium' : family.methodChanged ? 'low' : 'info';
  return signal(code, [
    finding(kind, severity, 'verified', familyFacts(family), familyProof(family).slice(-6)),
  ]);
}

/** How often this buyer advertises the same assignment again: slow or failing procurement. */
export function retenderFrequency(
  projectNotices: readonly RadarNotice[],
  families: readonly NoticeFamily[],
  today: string,
): RadarResult {
  const code = 'retender_frequency';
  const since = shiftYears(today, -3) ?? today;
  const recent = families.filter(
    (family) => (family.notices[family.notices.length - 1]?.noticeDate ?? '') >= since,
  );
  const advertised = projectNotices.filter(
    (notice) => PRE_AWARD.has(notice.noticeType ?? '') && (notice.noticeDate ?? '') >= since,
  ).length;
  if (projectNotices.length === 0) {
    return notApplicable(code, 'no_project');
  }
  if (advertised === 0) {
    return notChecked(code, 'too_few_notices', { advertised });
  }
  const checked = { advertised, families: recent.length, since };
  if (recent.length === 0) {
    return clear(code, checked);
  }
  // One re-advertised assignment is context, and so are a few among many; a habit
  // (three or more, one in ten advertised), or competition cut on the way, is not.
  const dropped = recent.filter((family) => family.methodDropped).length;
  const share = Math.round((recent.length / advertised) * 100) / 100;
  const severity = dropped > 0 ? 'medium' : recent.length >= 3 && share >= 0.1 ? 'low' : 'info';
  const proof = recent.slice(0, 4).flatMap((family) => {
    const all = familyProof(family);
    return all.length > 2
      ? [all[0], all[all.length - 1]].filter((item) => item !== undefined)
      : all;
  });
  const findings: RadarFinding[] = [
    finding('retender_frequency', severity, 'verified', { ...checked, dropped, share }, proof),
  ];
  return signal(code, findings, checked);
}
