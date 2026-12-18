import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  ApplyPlacementDto,
  CreatePlacementOpportunityDto,
  ReassignPlacementPublisherDto,
  ReviewAcademicVerificationDto,
  SubmitStudentPlacementProfileDto,
  UpdatePlacementApplicationStatusDto,
  UpdatePlacementOpportunityDto,
  VerifyStudentPlacementProfileDto,
} from './dto/placement.dto';
import { PlacementService } from './placement.service';

@Controller('placements')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PlacementController {
  constructor(private readonly placement: PlacementService) {}

  @Get('profile-submission')
  @Roles('student')
  getMyPlacementProfileSubmission(@CurrentUser() user: AuthUser) {
    return this.placement.getMyProfileSubmission(user.userId);
  }

  @Post('profile-submission')
  @Roles('student')
  submitMyPlacementProfile(
    @CurrentUser() user: AuthUser,
    @Body() dto: SubmitStudentPlacementProfileDto,
  ) {
    return this.placement.submitMyProfile(user.userId, dto);
  }

  @Get('profile-history')
  @Roles('student')
  getMyAcademicVerificationHistory(@CurrentUser() user: AuthUser) {
    return this.placement.getAcademicVerificationHistory(user.userId);
  }

  @Get('academic-verifications')
  @Roles('faculty', 'admin')
  listAcademicVerifications(@CurrentUser() user: AuthUser) {
    return this.placement.listAcademicVerifications(user);
  }

  @Patch('academic-verifications/:id/review')
  @Roles('faculty', 'admin')
  reviewAcademicVerification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ReviewAcademicVerificationDto,
  ) {
    return this.placement.reviewAcademicVerification(user, id, dto);
  }

  @Get('opportunities')
  @Roles('student')
  listStudentOpportunities(
    @CurrentUser() user: AuthUser,
    @Query('company') company?: string,
    @Query('batch') batch?: string,
    @Query('branch') branch?: string,
    @Query('status') status?: string,
  ) {
    return this.placement.listStudentOpportunities(user.userId, {
      company,
      batch,
      branch,
      status,
    });
  }

  @Get('opportunities/:id')
  @Roles('student')
  getStudentOpportunity(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.placement.getStudentOpportunity(user.userId, id);
  }

  @Get('my-applications')
  @Roles('student')
  listMyApplications(@CurrentUser() user: AuthUser) {
    return this.placement.listMyApplications(user.userId);
  }

  @Post('opportunities/:id/apply')
  @Roles('student')
  @UseInterceptors(FileInterceptor('resume', { limits: { fileSize: 5 * 1024 * 1024 } }))
  apply(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @UploadedFile() resume: Express.Multer.File,
    @Body() body: Record<string, string>,
  ) {
    let technicalSkills: string[] = [];
    if (typeof body.technicalSkills === 'string' && body.technicalSkills.trim()) {
      try {
        const parsed = JSON.parse(body.technicalSkills);
        technicalSkills = Array.isArray(parsed) ? parsed.map(String) : [body.technicalSkills];
      } catch {
        technicalSkills = body.technicalSkills
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean);
      }
    }
    const dto: ApplyPlacementDto = {
      technicalSkills,
      experienceProjects: body.experienceProjects || '',
      additionalInfo: body.additionalInfo || '',
    };
    return this.placement.apply(user.userId, id, dto, resume);
  }

  @Get('applications/:id/resume')
  @Roles('student')
  async downloadOwnResume(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const file = await this.placement.getApplicationResume(user, id);
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(file.buffer);
  }

  @Get('manage/opportunities')
  @Roles('faculty', 'admin')
  listManageOpportunities(@CurrentUser() user: AuthUser) {
    return this.placement.listManageOpportunities(user);
  }

  @Get('departments')
  @Roles('faculty', 'admin')
  listDepartments(@CurrentUser() user: AuthUser) {
    return this.placement.listDepartments(user);
  }

  @Post('opportunities')
  @Roles('faculty', 'admin')
  createOpportunity(@CurrentUser() user: AuthUser, @Body() dto: CreatePlacementOpportunityDto) {
    return this.placement.createOpportunity(user, dto);
  }

  @Patch('opportunities/:id')
  @Roles('faculty', 'admin')
  updateOpportunity(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdatePlacementOpportunityDto,
  ) {
    return this.placement.updateOpportunity(user, id, dto);
  }

  @Post('opportunities/:id/publish')
  @Roles('faculty', 'admin')
  publishOpportunity(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.placement.publishOpportunity(user, id);
  }

  @Post('opportunities/:id/close')
  @Roles('faculty', 'admin')
  closeOpportunity(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.placement.closeOpportunity(user, id);
  }

  @Patch('opportunities/:id/responsible-publisher')
  @Roles('admin')
  reassignResponsiblePublisher(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ReassignPlacementPublisherDto,
  ) {
    return this.placement.setResponsiblePublisher(user, id, dto.responsiblePublisherId);
  }

  @Get('manage/applications')
  @Roles('faculty', 'admin')
  listManageApplications(
    @CurrentUser() user: AuthUser,
    @Query('company') company?: string,
    @Query('role') role?: string,
    @Query('branch') branch?: string,
    @Query('batch') batch?: string,
    @Query('status') status?: string,
  ) {
    return this.placement.listManageApplications(user, {
      company,
      role,
      branch,
      batch,
      status,
    });
  }

  @Patch('manage/applications/:id/status')
  @Roles('faculty', 'admin')
  updateApplicationStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdatePlacementApplicationStatusDto,
  ) {
    return this.placement.updateApplicationStatus(user, id, dto);
  }

  @Get('manage/applications/:id/resume')
  @Roles('faculty', 'admin')
  async downloadManagedResume(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const file = await this.placement.getApplicationResume(user, id);
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(file.buffer);
  }

  @Get('manage/applications/export')
  @Roles('faculty', 'admin')
  async exportApplications(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
    @Query('company') company?: string,
    @Query('role') role?: string,
    @Query('branch') branch?: string,
    @Query('batch') batch?: string,
    @Query('status') status?: string,
  ) {
    const file = await this.placement.exportApplications(user, {
      company,
      role,
      branch,
      batch,
      status,
    });
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  }

  @Patch('students/:studentId/profile-verification')
  @Roles('faculty', 'admin')
  verifyStudentProfile(
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: VerifyStudentPlacementProfileDto,
  ) {
    return this.placement.verifyStudentProfile(user, studentId, dto);
  }
}
