import { computeBestOutgoingScore } from '../achievers/achievers.service';
import { scoreContestSubmissions } from '../contests/contests.service';
import { computePlacementReadiness } from '../readiness/readiness.service';

describe('Phase 3 & 4 Composite Scoring & Contests', () => {
  it('rescales Best Outgoing Student weights provisionally when placement readiness is pending', () => {
    const provisional = computeBestOutgoingScore({
      certificatesScore: 80,
      codingScore: 60,
      projectsScore: 40,
      placementReadinessScore: null,
    });

    // Available weights: 0.35 + 0.25 + 0.20 = 0.80 -> (80*0.35 + 60*0.25 + 40*0.20) / 0.80 = 63.75
    expect(provisional.provisional).toBe(true);
    expect(provisional.missingComponents).toEqual(['placement_readiness']);
    expect(provisional.totalScore).toBe(63.75);

    const complete = computeBestOutgoingScore({
      certificatesScore: 80,
      codingScore: 60,
      projectsScore: 40,
      placementReadinessScore: 90,
    });
    expect(complete.provisional).toBe(false);
    expect(complete.missingComponents).toEqual([]);
    expect(complete.totalScore).toBe(69);
  });

  it('rescales Placement Readiness weights provisionally when AI interview is pending', () => {
    const provisional = computePlacementReadiness({
      dsaScore: 75,
      interviewScore: null,
      projectsScore: 60,
      certificatesScore: 50,
    });
    // Available weights: 0.35 + 0.25 + 0.15 = 0.75 -> (75*0.35 + 60*0.25 + 50*0.15) / 0.75 = 65
    expect(provisional.provisional).toBe(true);
    expect(provisional.missingComponents).toEqual(['interview']);
    expect(provisional.totalScore).toBe(65);
  });

  it('scores weekly contest submissions within window and tracks earliest finish', () => {
    const startsAtMs = Date.UTC(2026, 11, 1, 0, 0, 0);
    const endsAtMs = Date.UTC(2026, 11, 7, 23, 59, 59);
    const result = scoreContestSubmissions({
      problemSlugs: ['two-sum', 'valid-parentheses'],
      submissions: [
        { titleSlug: 'two-sum', solvedAtMs: startsAtMs - 1000 }, // before window -> ignored
        { titleSlug: 'two-sum', solvedAtMs: startsAtMs + 5000 },
        { titleSlug: 'two-sum', solvedAtMs: startsAtMs + 20000 }, // duplicate later solve
        { titleSlug: 'valid-parentheses', solvedAtMs: startsAtMs + 15000 },
        { titleSlug: 'unrelated-problem', solvedAtMs: startsAtMs + 8000 },
      ],
      startsAtMs,
      endsAtMs,
    });

    expect(result.problemsSolved).toBe(2);
    expect(result.solvedSlugs).toEqual(['two-sum', 'valid-parentheses']);
    expect(result.earliestFinishAt?.getTime()).toBe(startsAtMs + 15000);
  });
});
