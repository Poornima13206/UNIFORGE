import { Injectable } from '@nestjs/common';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { calculatePoints } from '../leaderboards/leaderboard.scoring';

export function computePlacementReadiness(params: {
  dsaScore: number;
  interviewScore: number | null;
  projectsScore: number;
  certificatesScore: number;
}): { totalScore: number; provisional: boolean; missingComponents: string[] } {
  const weights = PLATFORM_CONFIG.compositeWeights.placementReadiness;
  const available: Array<{ value: number; weight: number }> = [
    { value: params.dsaScore, weight: weights.dsa },
    { value: params.projectsScore, weight: weights.projects },
    { value: params.certificatesScore, weight: weights.certificates },
  ];
  const missingComponents: string[] = [];

  if (params.interviewScore !== null) {
    available.push({ value: params.interviewScore, weight: weights.interview });
  } else {
    missingComponents.push('interview');
  }

  const totalWeight = available.reduce((acc, item) => acc + item.weight, 0);
  const weightedSum = available.reduce(
    (acc, item) => acc + item.value * (item.weight / totalWeight),
    0,
  );

  return {
    totalScore: Math.round(weightedSum * 100) / 100,
    provisional: missingComponents.length > 0,
    missingComponents,
  };
}

@Injectable()
export class ReadinessService {
  constructor(private readonly db: DatabaseService) {}

  async recomputeForStudent(studentId: string) {
    const [
      roadmapTotRes,
      roadmapDoneRes,
      snapRes,
      githubRes,
      certsRes,
      interviewTableRes,
      portfolioRes,
      projectRoadmapRes,
    ] = await Promise.all([
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM roadmap_items WHERE track = 'dsa_sde'`,
      ),
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM student_roadmap_progress WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ easy_count: number; medium_count: number; hard_count: number }>(
        `SELECT easy_count, medium_count, hard_count FROM leetcode_snapshots
         WHERE student_id = $1 ORDER BY snapshot_date DESC LIMIT 1`,
        [studentId],
      ),
      this.db.query<{ public_repos: number; total_commits: number }>(
        `SELECT public_repos, total_commits FROM github_stats WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ level: string; result: string }>(
        `SELECT level, result FROM certificates
         WHERE student_id = $1 AND status = 'approved' AND submission_type = 'certificate'`,
        [studentId],
      ),
      this.db.query<{ exists: boolean }>(
        `SELECT to_regclass('public.interview_reports') IS NOT NULL AS exists`,
      ),
      this.db.query<{ category: string }>(
        `SELECT category FROM student_portfolio_items WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM student_project_roadmap WHERE student_id = $1 AND status = 'completed'`,
        [studentId],
      ),
    ]);

    const totalRoadmap = Number(roadmapTotRes.rows[0]?.cnt ?? 0);
    const doneRoadmap = Number(roadmapDoneRes.rows[0]?.cnt ?? 0);
    const roadmapPct = totalRoadmap > 0 ? (doneRoadmap / totalRoadmap) * 100 : 0;

    const snap = snapRes.rows[0];
    const codingPts = snap
      ? calculatePoints({ easy: snap.easy_count, medium: snap.medium_count, hard: snap.hard_count })
      : 0;
    const codingPct = Math.min(100, (codingPts / 250) * 100);
    const dsaScore = Math.round((0.5 * roadmapPct + 0.5 * codingPct) * 100) / 100;

    const gh = githubRes.rows[0];
    const portfolioProjectsCount = portfolioRes.rows.filter(
      (item) => item.category === 'project' || item.category === 'github_repo',
    ).length;
    const portfolioCertsCount = portfolioRes.rows.filter(
      (item) => item.category === 'certification',
    ).length;
    const completedRoadmapProjects = Number(projectRoadmapRes.rows[0]?.cnt ?? 0);

    const githubProjectPts = gh ? gh.public_repos * 12 + Math.min(40, gh.total_commits) : 0;
    const projectsScore = Math.min(
      100,
      githubProjectPts + portfolioProjectsCount * 15 + completedRoadmapProjects * 20,
    );

    let rawCertPts = 0;
    for (const c of certsRes.rows) {
      const base =
        PLATFORM_CONFIG.compositeWeights.certificateLevelPoints[
          c.level as keyof typeof PLATFORM_CONFIG.compositeWeights.certificateLevelPoints
        ] ?? 10;
      const mult =
        PLATFORM_CONFIG.compositeWeights.certificateResultMultiplier[
          c.result as keyof typeof PLATFORM_CONFIG.compositeWeights.certificateResultMultiplier
        ] ?? 1;
      rawCertPts += base * mult;
    }
    const certificatesScore = Math.min(100, rawCertPts + portfolioCertsCount * 10);

    let interviewScore: number | null = null;
    if (interviewTableRes.rows[0]?.exists) {
      const intRes = await this.db.query<{ overall_score: number }>(
        `SELECT r.overall_score
         FROM interview_reports r
         JOIN interview_sessions s ON s.id = r.session_id
         WHERE s.student_id = $1
         ORDER BY r.created_at DESC
         LIMIT 1`,
        [studentId],
      );
      if (intRes.rows[0]) {
        interviewScore = Number(intRes.rows[0].overall_score);
      }
    }

    const result = computePlacementReadiness({
      dsaScore,
      interviewScore,
      projectsScore,
      certificatesScore,
    });

    await this.db.query(
      `INSERT INTO readiness_scores (
         student_id, dsa_score, interview_score, projects_score, certificates_score,
         total_score, provisional, missing_components, computed_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (student_id)
       DO UPDATE SET dsa_score = EXCLUDED.dsa_score,
                     interview_score = EXCLUDED.interview_score,
                     projects_score = EXCLUDED.projects_score,
                     certificates_score = EXCLUDED.certificates_score,
                     total_score = EXCLUDED.total_score,
                     provisional = EXCLUDED.provisional,
                     missing_components = EXCLUDED.missing_components,
                     computed_at = NOW()`,
      [
        studentId,
        dsaScore,
        interviewScore,
        projectsScore,
        certificatesScore,
        result.totalScore,
        result.provisional,
        JSON.stringify(result.missingComponents),
      ],
    );

    return {
      studentId,
      dsaScore,
      interviewScore,
      projectsScore,
      certificatesScore,
      ...result,
    };
  }

  async getMyReadiness(studentId: string) {
    const res = await this.db.query<{
      dsa_score: string;
      interview_score: string | null;
      projects_score: string;
      certificates_score: string;
      total_score: string;
      provisional: boolean;
      missing_components: string[];
      computed_at: string;
    }>(`SELECT * FROM readiness_scores WHERE student_id = $1`, [studentId]);

    if (res.rows.length === 0) {
      return this.recomputeForStudent(studentId);
    }

    const row = res.rows[0];
    return {
      studentId,
      dsaScore: Number(row.dsa_score),
      interviewScore: row.interview_score !== null ? Number(row.interview_score) : null,
      projectsScore: Number(row.projects_score),
      certificatesScore: Number(row.certificates_score),
      totalScore: Number(row.total_score),
      provisional: row.provisional,
      missingComponents: row.missing_components ?? [],
      computedAt: row.computed_at,
    };
  }

  async recomputeAll(): Promise<number> {
    const res = await this.db.query<{ user_id: string }>(
      `SELECT s.user_id FROM students s JOIN users u ON u.id = s.user_id WHERE u.status = 'active'`,
    );
    for (const r of res.rows) {
      await this.recomputeForStudent(r.user_id);
    }
    return res.rows.length;
  }
}
