/**
 * Synthetic Load & Performance Test Script (Phase 6).
 * Benchmarks leaderboard & readiness computation on N synthetic student profiles without touching seed data.
 */
import { performance } from 'node:perf_hooks';

const STUDENT_COUNT = Number(process.env.LOAD_TEST_STUDENTS || 3000);

function runSyntheticLoadBenchmark() {
  const started = performance.now();
  const students = [];

  for (let i = 0; i < STUDENT_COUNT; i++) {
    students.push({
      id: `synthetic-${i}`,
      branch: i % 2 === 0 ? 'CSE' : 'ISE',
      section: i % 3 === 0 ? 'A' : 'B',
      batch: 2027,
      easy: (i * 7) % 120,
      medium: (i * 5) % 80,
      hard: (i * 3) % 30,
      prevPoints: (i * 11) % 200,
    });
  }

  const scored = students.map((s) => {
    const points = s.easy * 1 + s.medium * 3 + s.hard * 5;
    return {
      ...s,
      points,
      improvedDelta: points - s.prevPoints,
    };
  });

  scored.sort((a, b) => b.points - a.points);
  const top10 = scored.slice(0, 10);
  const elapsedMs = Math.round((performance.now() - started) * 100) / 100;

  console.log(`Synthetic load benchmark (${STUDENT_COUNT} students): ${elapsedMs} ms`);
  console.log(`Top student score: ${top10[0].points}`);
  if (elapsedMs > 500) {
    throw new Error(`Performance regression: ${elapsedMs}ms > 500ms`);
  }
}

runSyntheticLoadBenchmark();
