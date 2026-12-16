import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { IsArray, IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { Response } from 'express';
import * as crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ExportsService } from '../common/services/exports.service';
import { DatabaseService } from '../database/database.service';

export class UpdateResumeSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  headline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsBoolean()
  showEmail?: boolean;

  @IsOptional()
  @IsBoolean()
  showPhone?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludedCertIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludedRepoNames?: string[];
}

@Injectable()
export class ResumeService {
  constructor(
    private readonly db: DatabaseService,
    private readonly exportsService: ExportsService,
  ) {}

  async getResumeData(studentId: string, applyPrivacyMask = false) {
    const stuRes = await this.db.query<{
      user_id: string;
      email: string;
      usn: string;
      full_name: string;
      branch: string;
      branch_name: string;
      year: number;
      current_semester: number;
      batch: number;
      bio: string;
    }>(
      `SELECT s.user_id, u.email, s.usn, s.full_name, d.code AS branch, d.name AS branch_name,
              s.year, s.current_semester, s.batch, s.bio
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       WHERE s.user_id = $1 AND u.status = 'active'`,
      [studentId],
    );
    const stu = stuRes.rows[0];
    if (!stu) {
      throw new NotFoundException('Student not found');
    }

    const [certsRes, ghRes, snapRes, linkRes, streakRes] = await Promise.all([
      this.db.query<{
        id: string;
        title: string;
        category: string;
        level: string;
        result: string;
        issue_date: string;
      }>(
        `SELECT id, title, category, level, result, TO_CHAR(issue_date, 'YYYY-MM-DD') AS issue_date
         FROM certificates
         WHERE student_id = $1 AND status = 'approved' AND submission_type = 'certificate'
         ORDER BY issue_date DESC`,
        [studentId],
      ),
      this.db.query<{
        username: string;
        public_repos: number;
        total_commits: number;
        languages: Array<{ name: string; count: number }>;
        repositories: Array<{
          name: string;
          url: string;
          description: string | null;
          language: string | null;
        }>;
      }>(
        `SELECT username, public_repos, total_commits, languages, repositories FROM github_stats WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ easy_count: number; medium_count: number; hard_count: number }>(
        `SELECT easy_count, medium_count, hard_count FROM leetcode_snapshots
         WHERE student_id = $1 ORDER BY snapshot_date DESC LIMIT 1`,
        [studentId],
      ),
      this.db.query<{
        share_token: string;
        is_enabled: boolean;
        show_email: boolean;
        show_phone: boolean;
        phone: string;
        headline: string;
        excluded_cert_ids: string[];
        excluded_repo_names: string[];
      }>(`SELECT * FROM resume_share_links WHERE student_id = $1`, [studentId]),
      this.db.query<{ current_streak: number; longest_streak: number }>(
        `SELECT current_streak, longest_streak FROM streaks WHERE student_id = $1`,
        [studentId],
      ),
    ]);

    const settings = linkRes.rows[0] ?? {
      share_token: '',
      is_enabled: false,
      show_email: false,
      show_phone: false,
      phone: '',
      headline: '',
      excluded_cert_ids: [],
      excluded_repo_names: [],
    };

    const excludedCerts = new Set(settings.excluded_cert_ids ?? []);
    const excludedRepos = new Set(settings.excluded_repo_names ?? []);
    const gh = ghRes.rows[0];

    const certificates = certsRes.rows.filter((c) => !excludedCerts.has(c.id));
    const projects = (gh?.repositories ?? []).filter((r) => !excludedRepos.has(r.name));

    return {
      student: {
        fullName: stu.full_name,
        usn: stu.usn,
        branch: stu.branch,
        branchName: stu.branch_name,
        year: stu.year,
        currentSemester: stu.current_semester,
        batch: stu.batch,
        bio: stu.bio,
        headline: settings.headline,
        email: !applyPrivacyMask || settings.show_email ? stu.email : null,
        phone: !applyPrivacyMask || settings.show_phone ? settings.phone || null : null,
      },
      codingStats: {
        easy: snapRes.rows[0]?.easy_count ?? 0,
        medium: snapRes.rows[0]?.medium_count ?? 0,
        hard: snapRes.rows[0]?.hard_count ?? 0,
        longestStreak: streakRes.rows[0]?.longest_streak ?? 0,
        githubUsername: gh?.username ?? null,
        languages: gh?.languages ?? [],
      },
      projects,
      certificates,
      ...(applyPrivacyMask
        ? {}
        : {
            allApprovedCertificates: certsRes.rows,
            allRepositories: gh?.repositories ?? [],
            shareSettings: {
              isEnabled: settings.is_enabled,
              shareToken: settings.is_enabled ? settings.share_token : null,
              showEmail: settings.show_email,
              showPhone: settings.show_phone,
              phone: settings.phone,
              headline: settings.headline,
              excludedCertIds: settings.excluded_cert_ids ?? [],
              excludedRepoNames: settings.excluded_repo_names ?? [],
            },
          }),
    };
  }

  async updateSettings(studentId: string, dto: UpdateResumeSettingsDto) {
    const token = crypto.randomBytes(24).toString('base64url');
    await this.db.query(
      `INSERT INTO resume_share_links (
         student_id, share_token, is_enabled, show_email, show_phone, phone, headline,
         excluded_cert_ids, excluded_repo_names, updated_at
       )
       VALUES ($1, $2, FALSE, COALESCE($3, FALSE), COALESCE($4, FALSE), COALESCE($5, ''), COALESCE($6, ''),
               COALESCE($7::jsonb, '[]'::jsonb), COALESCE($8::jsonb, '[]'::jsonb), NOW())
       ON CONFLICT (student_id)
       DO UPDATE SET show_email = COALESCE($3, resume_share_links.show_email),
                     show_phone = COALESCE($4, resume_share_links.show_phone),
                     phone = COALESCE($5, resume_share_links.phone),
                     headline = COALESCE($6, resume_share_links.headline),
                     excluded_cert_ids = COALESCE($7::jsonb, resume_share_links.excluded_cert_ids),
                     excluded_repo_names = COALESCE($8::jsonb, resume_share_links.excluded_repo_names),
                     updated_at = NOW()`,
      [
        studentId,
        token,
        dto.showEmail ?? null,
        dto.showPhone ?? null,
        dto.phone !== undefined ? dto.phone.trim() : null,
        dto.headline !== undefined ? dto.headline.trim() : null,
        dto.excludedCertIds ? JSON.stringify(dto.excludedCertIds) : null,
        dto.excludedRepoNames ? JSON.stringify(dto.excludedRepoNames) : null,
      ],
    );
  }

  async enableShareLink(studentId: string): Promise<{ shareToken: string }> {
    const shareToken = crypto.randomBytes(24).toString('base64url');
    await this.db.query(
      `INSERT INTO resume_share_links (student_id, share_token, is_enabled, updated_at)
       VALUES ($1, $2, TRUE, NOW())
       ON CONFLICT (student_id)
       DO UPDATE SET share_token = EXCLUDED.share_token, is_enabled = TRUE, updated_at = NOW()`,
      [studentId, shareToken],
    );
    return { shareToken };
  }

  async revokeShareLink(studentId: string): Promise<void> {
    await this.db.query(
      `UPDATE resume_share_links SET is_enabled = FALSE, updated_at = NOW() WHERE student_id = $1`,
      [studentId],
    );
  }

  async getPublicResumeByToken(token: string) {
    const res = await this.db.query<{ student_id: string }>(
      `SELECT r.student_id
       FROM resume_share_links r
       JOIN users u ON u.id = r.student_id
       WHERE r.share_token = $1 AND r.is_enabled = TRUE AND u.status = 'active'`,
      [token],
    );
    if (!res.rows[0]) {
      throw new NotFoundException('Shareable resume link is invalid or revoked');
    }

    return this.getResumeData(res.rows[0].student_id, true);
  }

  async buildResumePdf(studentId: string): Promise<Buffer> {
    const data = await this.getResumeData(studentId, false);
    return this.exportsService.buildPdfBuffer({
      title: `${data.student.fullName} (${data.student.usn})`,
      subtitle: `${data.student.branchName} · Batch ${data.student.batch}${
        data.student.headline ? ` · ${data.student.headline}` : ''
      }`,
      sections: [
        {
          heading: 'Contact & Summary',
          lines: [
            `Email: ${data.student.email ?? 'Hidden'}`,
            ...(data.student.phone ? [`Phone: ${data.student.phone}`] : []),
            ...(data.student.bio ? [`Bio: ${data.student.bio}`] : []),
          ],
        },
        {
          heading: 'Coding Statistics',
          lines: [
            `LeetCode Solved — Easy: ${data.codingStats.easy}, Medium: ${data.codingStats.medium}, Hard: ${data.codingStats.hard} | Longest Streak: ${data.codingStats.longestStreak} days`,
            ...(data.codingStats.githubUsername
              ? [`GitHub: @${data.codingStats.githubUsername}`]
              : []),
          ],
        },
        {
          heading: 'Projects',
          lines:
            data.projects.length === 0
              ? ['No GitHub repositories included yet.']
              : data.projects.map(
                  (p) =>
                    `• ${p.name}${p.language ? ` [${p.language}]` : ''}${p.description ? ` — ${p.description}` : ''}`,
                ),
        },
        {
          heading: 'Verified Achievements & Certificates',
          lines:
            data.certificates.length === 0
              ? ['No approved certificates included yet.']
              : data.certificates.map(
                  (c) =>
                    `• ${c.title} (${c.category} · ${c.level} · ${c.result} · ${c.issue_date})`,
                ),
        },
      ],
    });
  }
}

@Controller()
export class ResumeController {
  constructor(private readonly resumeService: ResumeService) {}

  @Get('resume/me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  getMyResume(@CurrentUser() user: AuthUser) {
    return this.resumeService.getResumeData(user.userId, false);
  }

  @Patch('resume/settings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  async updateSettings(@CurrentUser() user: AuthUser, @Body() dto: UpdateResumeSettingsDto) {
    await this.resumeService.updateSettings(user.userId, dto);
    return { message: 'Resume settings updated' };
  }

  @Post('resume/share-link')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  enableShareLink(@CurrentUser() user: AuthUser) {
    return this.resumeService.enableShareLink(user.userId);
  }

  @Delete('resume/share-link')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  async revokeShareLink(@CurrentUser() user: AuthUser) {
    await this.resumeService.revokeShareLink(user.userId);
    return { message: 'Shareable link revoked' };
  }

  @Get('resume/me/pdf')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  async downloadPdf(@CurrentUser() user: AuthUser, @Res() res: Response) {
    const buffer = await this.resumeService.buildResumePdf(user.userId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="resume.pdf"');
    res.send(buffer);
  }

  @Get('public/resume/:token')
  getPublicResume(@Param('token') token: string) {
    return this.resumeService.getPublicResumeByToken(token);
  }
}

@Module({
  controllers: [ResumeController],
  providers: [ResumeService, ExportsService],
  exports: [ResumeService],
})
export class ResumeModule {}
