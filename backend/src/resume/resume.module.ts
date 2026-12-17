import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Response } from 'express';
import * as crypto from 'node:crypto';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ExportsService } from '../common/services/exports.service';
import { DatabaseService } from '../database/database.service';
import { ReadinessModule } from '../readiness/readiness.module';
import { ReadinessService } from '../readiness/readiness.service';

export const PORTFOLIO_CATEGORIES = [
  'project',
  'github_repo',
  'research_paper',
  'skill',
  'certification',
  'internship',
  'hackathon',
  'achievement',
  'workshop',
  'publication',
  'extracurricular',
] as const;

export type PortfolioCategory = (typeof PORTFOLIO_CATEGORIES)[number];

export class UpdateResumeSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  headline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  introduction?: string;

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
  @IsBoolean()
  publicProfileVisible?: boolean;

  @IsOptional()
  @IsIn(['classic', 'modern'])
  template?: 'classic' | 'modern';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludedCertIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludedRepoNames?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludedPortfolioIds?: string[];
}

export class CreatePortfolioItemDto {
  @IsIn(PORTFOLIO_CATEGORIES)
  category!: PortfolioCategory;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  subtitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  secondaryUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  itemDate?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class UpdatePortfolioItemDto {
  @IsOptional()
  @IsIn(PORTFOLIO_CATEGORIES)
  category?: PortfolioCategory;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  subtitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  secondaryUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  itemDate?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export interface PortfolioItemRow {
  id: string;
  student_id: string;
  category: PortfolioCategory;
  title: string;
  subtitle: string;
  description: string;
  url: string;
  secondary_url: string;
  item_date: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

function validateOptionalUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new BadRequestException('URLs must start with http:// or https://');
    }
    return parsed.toString();
  } catch (err) {
    if (err instanceof BadRequestException) throw err;
    throw new BadRequestException(`Invalid URL: ${trimmed}`);
  }
}

function validateOptionalDate(raw?: string): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new BadRequestException('Date must be formatted as YYYY-MM-DD');
  }
  return trimmed;
}

const PORTFOLIO_LABELS: Record<PortfolioCategory, string> = {
  project: 'Projects',
  github_repo: 'GitHub Repositories',
  research_paper: 'Research Papers',
  skill: 'Technical Skills',
  certification: 'Certifications',
  internship: 'Internships',
  hackathon: 'Hackathons',
  achievement: 'Achievements',
  workshop: 'Workshops',
  publication: 'Publications',
  extracurricular: 'Extracurricular Activities',
};

@Injectable()
export class ResumeService {
  constructor(
    private readonly db: DatabaseService,
    private readonly exportsService: ExportsService,
    private readonly readinessService: ReadinessService,
  ) {}

  async listPortfolio(studentId: string): Promise<PortfolioItemRow[]> {
    const res = await this.db.query<PortfolioItemRow>(
      `SELECT id, student_id, category, title, subtitle, description, url, secondary_url,
              TO_CHAR(item_date, 'YYYY-MM-DD') AS item_date, metadata, created_at, updated_at
       FROM student_portfolio_items
       WHERE student_id = $1
       ORDER BY COALESCE(item_date, created_at::date) DESC, created_at DESC`,
      [studentId],
    );
    return res.rows;
  }

  async addPortfolioItem(studentId: string, dto: CreatePortfolioItemDto) {
    const url = validateOptionalUrl(dto.url);
    const secondaryUrl = validateOptionalUrl(dto.secondaryUrl);
    const itemDate = validateOptionalDate(dto.itemDate);

    const res = await this.db.query<PortfolioItemRow>(
      `INSERT INTO student_portfolio_items (
         student_id, category, title, subtitle, description, url, secondary_url, item_date, metadata
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
       RETURNING id, student_id, category, title, subtitle, description, url, secondary_url,
                 TO_CHAR(item_date, 'YYYY-MM-DD') AS item_date, metadata, created_at, updated_at`,
      [
        studentId,
        dto.category,
        dto.title.trim(),
        (dto.subtitle ?? '').trim(),
        (dto.description ?? '').trim(),
        url,
        secondaryUrl,
        itemDate,
        JSON.stringify(dto.metadata ?? {}),
      ],
    );

    await this.readinessService.recomputeForStudent(studentId).catch(() => undefined);
    return res.rows[0];
  }

  async updatePortfolioItem(studentId: string, itemId: string, dto: UpdatePortfolioItemDto) {
    const existing = await this.db.query<PortfolioItemRow>(
      `SELECT id FROM student_portfolio_items WHERE id = $1 AND student_id = $2`,
      [itemId, studentId],
    );
    if (!existing.rows[0]) {
      throw new NotFoundException('Portfolio item not found');
    }

    const url = dto.url !== undefined ? validateOptionalUrl(dto.url) : null;
    const secondaryUrl =
      dto.secondaryUrl !== undefined ? validateOptionalUrl(dto.secondaryUrl) : null;
    const itemDate = dto.itemDate !== undefined ? validateOptionalDate(dto.itemDate) : undefined;

    const res = await this.db.query<PortfolioItemRow>(
      `UPDATE student_portfolio_items
       SET category = COALESCE($3, category),
           title = COALESCE($4, title),
           subtitle = COALESCE($5, subtitle),
           description = COALESCE($6, description),
           url = COALESCE($7, url),
           secondary_url = COALESCE($8, secondary_url),
           item_date = CASE WHEN $9::boolean THEN $10::date ELSE item_date END,
           metadata = COALESCE($11::jsonb, metadata),
           updated_at = NOW()
       WHERE id = $1 AND student_id = $2
       RETURNING id, student_id, category, title, subtitle, description, url, secondary_url,
                 TO_CHAR(item_date, 'YYYY-MM-DD') AS item_date, metadata, created_at, updated_at`,
      [
        itemId,
        studentId,
        dto.category ?? null,
        dto.title !== undefined ? dto.title.trim() : null,
        dto.subtitle !== undefined ? dto.subtitle.trim() : null,
        dto.description !== undefined ? dto.description.trim() : null,
        url,
        secondaryUrl,
        dto.itemDate !== undefined,
        itemDate ?? null,
        dto.metadata ? JSON.stringify(dto.metadata) : null,
      ],
    );

    await this.readinessService.recomputeForStudent(studentId).catch(() => undefined);
    return res.rows[0];
  }

  async deletePortfolioItem(studentId: string, itemId: string) {
    const res = await this.db.query<{ id: string }>(
      `DELETE FROM student_portfolio_items WHERE id = $1 AND student_id = $2 RETURNING id`,
      [itemId, studentId],
    );
    if (!res.rows[0]) {
      throw new NotFoundException('Portfolio item not found');
    }
    await this.readinessService.recomputeForStudent(studentId).catch(() => undefined);
  }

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
      skills: string[];
      interests: string[];
      github_url: string;
      linkedin_url: string;
      portfolio_url: string;
    }>(
      `SELECT s.user_id, u.email, s.usn, s.full_name, d.code AS branch, d.name AS branch_name,
              s.year, s.current_semester, s.batch, s.bio, s.skills, s.interests,
              s.github_url, s.linkedin_url, s.portfolio_url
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

    const [certsRes, ghRes, snapRes, linkRes, streakRes, portfolioRes] = await Promise.all([
      this.db.query<{
        id: string;
        title: string;
        issuing_organization: string;
        category: string;
        level: string;
        result: string;
        issue_date: string;
      }>(
        `SELECT id, title, issuing_organization, category, level, result, TO_CHAR(issue_date, 'YYYY-MM-DD') AS issue_date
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
          stars?: number;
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
        introduction: string;
        public_profile_visible: boolean;
        template: 'classic' | 'modern';
        excluded_cert_ids: string[];
        excluded_repo_names: string[];
        excluded_portfolio_ids: string[];
      }>(`SELECT * FROM resume_share_links WHERE student_id = $1`, [studentId]),
      this.db.query<{ current_streak: number; longest_streak: number }>(
        `SELECT current_streak, longest_streak FROM streaks WHERE student_id = $1`,
        [studentId],
      ),
      this.listPortfolio(studentId),
    ]);

    const settings = linkRes.rows[0] ?? {
      share_token: '',
      is_enabled: false,
      show_email: false,
      show_phone: false,
      phone: '',
      headline: '',
      introduction: '',
      public_profile_visible: false,
      template: 'classic' as const,
      excluded_cert_ids: [],
      excluded_repo_names: [],
      excluded_portfolio_ids: [],
    };

    const excludedCerts = new Set(settings.excluded_cert_ids ?? []);
    const excludedRepos = new Set(settings.excluded_repo_names ?? []);
    const excludedPortfolio = new Set(settings.excluded_portfolio_ids ?? []);
    const gh = ghRes.rows[0];

    const certificates = certsRes.rows.filter((c) => !excludedCerts.has(c.id));
    const projects = (gh?.repositories ?? []).filter((r) => !excludedRepos.has(r.name));
    const portfolioItems = portfolioRes.filter((item) => !excludedPortfolio.has(item.id));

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
        introduction: settings.introduction || stu.bio,
        skills: stu.skills ?? [],
        interests: stu.interests ?? [],
        githubUrl: stu.github_url || (gh?.username ? `https://github.com/${gh.username}` : ''),
        linkedinUrl: stu.linkedin_url || '',
        portfolioUrl: stu.portfolio_url || '',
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
      portfolioItems,
      template: settings.template ?? 'classic',
      ...(applyPrivacyMask
        ? {}
        : {
            allApprovedCertificates: certsRes.rows,
            allRepositories: gh?.repositories ?? [],
            allPortfolioItems: portfolioRes,
            shareSettings: {
              isEnabled: settings.is_enabled,
              shareToken: settings.is_enabled ? settings.share_token : null,
              showEmail: settings.show_email,
              showPhone: settings.show_phone,
              phone: settings.phone,
              headline: settings.headline,
              introduction: settings.introduction,
              publicProfileVisible: settings.public_profile_visible,
              template: settings.template ?? 'classic',
              excludedCertIds: settings.excluded_cert_ids ?? [],
              excludedRepoNames: settings.excluded_repo_names ?? [],
              excludedPortfolioIds: settings.excluded_portfolio_ids ?? [],
            },
          }),
    };
  }

  async updateSettings(studentId: string, dto: UpdateResumeSettingsDto) {
    const token = crypto.randomBytes(24).toString('base64url');
    await this.db.query(
      `INSERT INTO resume_share_links (
         student_id, share_token, is_enabled, show_email, show_phone, phone, headline,
         introduction, public_profile_visible, template,
         excluded_cert_ids, excluded_repo_names, excluded_portfolio_ids, updated_at
       )
       VALUES (
         $1, $2, FALSE, COALESCE($3, FALSE), COALESCE($4, FALSE), COALESCE($5, ''), COALESCE($6, ''),
         COALESCE($7, ''), COALESCE($8, FALSE), COALESCE($9, 'classic'),
         COALESCE($10::jsonb, '[]'::jsonb), COALESCE($11::jsonb, '[]'::jsonb),
         COALESCE($12::jsonb, '[]'::jsonb), NOW()
       )
       ON CONFLICT (student_id)
       DO UPDATE SET show_email = COALESCE($3, resume_share_links.show_email),
                     show_phone = COALESCE($4, resume_share_links.show_phone),
                     phone = COALESCE($5, resume_share_links.phone),
                     headline = COALESCE($6, resume_share_links.headline),
                     introduction = COALESCE($7, resume_share_links.introduction),
                     public_profile_visible = COALESCE($8, resume_share_links.public_profile_visible),
                     template = COALESCE($9, resume_share_links.template),
                     excluded_cert_ids = COALESCE($10::jsonb, resume_share_links.excluded_cert_ids),
                     excluded_repo_names = COALESCE($11::jsonb, resume_share_links.excluded_repo_names),
                     excluded_portfolio_ids = COALESCE($12::jsonb, resume_share_links.excluded_portfolio_ids),
                     updated_at = NOW()`,
      [
        studentId,
        token,
        dto.showEmail ?? null,
        dto.showPhone ?? null,
        dto.phone !== undefined ? dto.phone.trim() : null,
        dto.headline !== undefined ? dto.headline.trim() : null,
        dto.introduction !== undefined ? dto.introduction.trim() : null,
        dto.publicProfileVisible ?? null,
        dto.template ?? null,
        dto.excludedCertIds ? JSON.stringify(dto.excludedCertIds) : null,
        dto.excludedRepoNames ? JSON.stringify(dto.excludedRepoNames) : null,
        dto.excludedPortfolioIds ? JSON.stringify(dto.excludedPortfolioIds) : null,
      ],
    );
  }

  async enableShareLink(studentId: string): Promise<{ shareToken: string }> {
    const shareToken = crypto.randomBytes(24).toString('base64url');
    await this.db.query(
      `INSERT INTO resume_share_links (student_id, share_token, is_enabled, public_profile_visible, updated_at)
       VALUES ($1, $2, TRUE, TRUE, NOW())
       ON CONFLICT (student_id)
       DO UPDATE SET share_token = EXCLUDED.share_token, is_enabled = TRUE, public_profile_visible = TRUE, updated_at = NOW()`,
      [studentId, shareToken],
    );
    return { shareToken };
  }

  async revokeShareLink(studentId: string): Promise<void> {
    await this.db.query(
      `UPDATE resume_share_links
       SET is_enabled = FALSE, public_profile_visible = FALSE, updated_at = NOW()
       WHERE student_id = $1`,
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

    const groupedPortfolio = PORTFOLIO_CATEGORIES.map((category) => ({
      category,
      label: PORTFOLIO_LABELS[category],
      items: data.portfolioItems.filter((item) => item.category === category),
    })).filter((group) => group.items.length > 0);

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
            ...(data.student.githubUrl ? [`GitHub: ${data.student.githubUrl}`] : []),
            ...(data.student.linkedinUrl ? [`LinkedIn: ${data.student.linkedinUrl}`] : []),
            ...(data.student.introduction ? [`Summary: ${data.student.introduction}`] : []),
            ...(data.student.skills.length > 0
              ? [`Skills: ${data.student.skills.join(', ')}`]
              : []),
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
          heading: 'GitHub Repositories',
          lines:
            data.projects.length === 0
              ? ['No GitHub repositories included yet.']
              : data.projects.map(
                  (p) =>
                    `• ${p.name}${p.language ? ` [${p.language}]` : ''}${p.description ? ` — ${p.description}` : ''}`,
                ),
        },
        ...groupedPortfolio.map((group) => ({
          heading: group.label,
          lines: group.items.map((item) => {
            const parts = [
              `• ${item.title}${item.subtitle ? ` (${item.subtitle})` : ''}`,
              item.item_date ? `[${item.item_date}]` : '',
              item.description ? `— ${item.description}` : '',
              item.url ? `(${item.url})` : '',
            ].filter(Boolean);
            return parts.join(' ');
          }),
        })),
        {
          heading: 'Verified Achievements & Certificates',
          lines:
            data.certificates.length === 0
              ? ['No approved certificates included yet.']
              : data.certificates.map(
                  (c) =>
                    `• ${c.title}${c.issuing_organization ? ` by ${c.issuing_organization}` : ''} (${c.category} · ${c.level} · ${c.result} · ${c.issue_date})`,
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

  @Get('resume/portfolio')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  listPortfolio(@CurrentUser() user: AuthUser) {
    return this.resumeService.listPortfolio(user.userId);
  }

  @Post('resume/portfolio')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  addPortfolio(@CurrentUser() user: AuthUser, @Body() dto: CreatePortfolioItemDto) {
    return this.resumeService.addPortfolioItem(user.userId, dto);
  }

  @Patch('resume/portfolio/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  updatePortfolio(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePortfolioItemDto,
  ) {
    return this.resumeService.updatePortfolioItem(user.userId, id, dto);
  }

  @Delete('resume/portfolio/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  async deletePortfolio(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.resumeService.deletePortfolioItem(user.userId, id);
    return { message: 'Portfolio entry removed' };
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
  imports: [ReadinessModule],
  controllers: [ResumeController],
  providers: [ResumeService, ExportsService],
  exports: [ResumeService],
})
export class ResumeModule {}
