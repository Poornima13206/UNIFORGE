import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { DatabaseService } from '../database/database.service';

export class CreateAlumniPostDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  speakerName!: string;

  @IsOptional()
  @IsString()
  speakerBatch?: string;

  @IsOptional()
  @IsString()
  companyOrRole?: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  summary!: string;

  @IsOptional()
  @IsUrl()
  link?: string;
}

@Injectable()
export class AlumniService {
  constructor(
    private readonly db: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  async create(adminId: string, dto: CreateAlumniPostDto) {
    const res = await this.db.query<{ id: string }>(
      `INSERT INTO alumni_posts (author_id, title, speaker_name, speaker_batch, company_or_role, summary, link)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        adminId,
        dto.title.trim(),
        dto.speakerName.trim(),
        dto.speakerBatch?.trim() ?? null,
        dto.companyOrRole?.trim() ?? null,
        dto.summary.trim(),
        dto.link?.trim() ?? null,
      ],
    );
    await this.auditService.log({
      actorId: adminId,
      action: 'create_alumni_post',
      entity: 'alumni_posts',
      entityId: res.rows[0].id,
    });
    return { id: res.rows[0].id };
  }

  async list() {
    const res = await this.db.query(
      `SELECT id, title, speaker_name, speaker_batch, company_or_role, summary, link, posted_at
       FROM alumni_posts
       ORDER BY posted_at DESC`,
    );
    return res.rows;
  }

  async remove(id: string, adminId: string) {
    const res = await this.db.query(`DELETE FROM alumni_posts WHERE id = $1 RETURNING id`, [id]);
    if (res.rows.length === 0) {
      throw new NotFoundException('Alumni post not found');
    }
    await this.auditService.log({
      actorId: adminId,
      action: 'delete_alumni_post',
      entity: 'alumni_posts',
      entityId: id,
    });
  }
}

@Controller('alumni')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AlumniController {
  constructor(private readonly alumniService: AlumniService) {}

  @Get()
  list() {
    return this.alumniService.list();
  }

  @Post()
  @Roles('admin')
  create(@CurrentUser() admin: AuthUser, @Body() dto: CreateAlumniPostDto) {
    return this.alumniService.create(admin.userId, dto);
  }

  @Delete(':id')
  @Roles('admin')
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin: AuthUser) {
    await this.alumniService.remove(id, admin.userId);
    return { message: 'Alumni post deleted' };
  }
}

@Module({
  controllers: [AlumniController],
  providers: [AlumniService],
  exports: [AlumniService],
})
export class AlumniModule {}
