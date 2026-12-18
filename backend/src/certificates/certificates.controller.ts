import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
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
import { PLATFORM_CONFIG } from '../config/platform.config';
import { CertificatesService } from './certificates.service';
import {
  CertificateAccessRequestDto,
  CreateCertificateDto,
  DecideCertificateAccessDto,
  ReviewCertificateDto,
} from './dto/certificates.dto';

@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get(':id/history')
  @UseGuards(JwtAuthGuard)
  getCertificateHistory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.certificatesService.getCertificateVerificationHistory(id, user);
  }

  @Get('repository')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  listRepository(
    @Query('branch') branch?: string,
    @Query('batch') batch?: string,
    @Query('semester') semester?: string,
    @Query('proctor') proctor?: string,
    @Query('student') student?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.certificatesService.listAdminCertificateRepository({
      branch,
      batch,
      semester,
      proctor,
      student,
      category,
      status,
      search,
    });
  }

  @Get('repository/export')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  async exportRepository(
    @Res() res: Response,
    @Query('format') format: 'xlsx' | 'csv' = 'xlsx',
    @Query('branch') branch?: string,
    @Query('batch') batch?: string,
    @Query('semester') semester?: string,
    @Query('proctor') proctor?: string,
    @Query('student') student?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    const file = await this.certificatesService.exportAdminCertificateRepository(
      { branch, batch, semester, proctor, student, category, status, search },
      format,
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  }

  @Post(':id/access-request')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('faculty')
  requestAccess(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CertificateAccessRequestDto,
  ) {
    return this.certificatesService.requestCertificateAccess(
      user,
      id,
      dto.reason ?? '',
    );
  }

  @Get('access-search')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('faculty')
  searchForAccess(@Query('search') search: string, @CurrentUser() user: AuthUser) {
    return this.certificatesService.searchCertificatesForAccess(user, search || '');
  }

  @Get('access-requests')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('faculty', 'admin')
  listAccessRequests(@CurrentUser() user: AuthUser) {
    return this.certificatesService.listCertificateAccessRequests(user);
  }

  @Patch('access-requests/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('faculty', 'admin')
  decideAccess(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: DecideCertificateAccessDto,
  ) {
    return this.certificatesService.decideCertificateAccess(
      user,
      id,
      dto.decision,
      dto.comment ?? '',
    );
  }

  @Get('reviewers')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  listReviewers(@CurrentUser() user: AuthUser) {
    return this.certificatesService.listFacultyReviewers(user.userId);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: PLATFORM_CONFIG.storage.maxFileSizeBytes + 1024 * 1024 },
    }),
  )
  uploadCertificate(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCertificateDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.certificatesService.uploadCertificate(user.userId, dto, file);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  listMine(@CurrentUser() user: AuthUser, @Query('status') status?: string) {
    return this.certificatesService.listOwnCertificates(user.userId, status);
  }

  @Get('queue')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('faculty', 'admin')
  listPendingQueue(@CurrentUser() user: AuthUser) {
    return this.certificatesService.listPendingQueue(user);
  }

  @Get('proctees')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('faculty')
  listProctees(@CurrentUser() user: AuthUser) {
    return this.certificatesService.listProcteesCertificates(user.userId);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  getDetails(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.certificatesService.getCertificateDetails(id, user);
  }

  @Post(':id/withdraw')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  async withdraw(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.certificatesService.withdrawCertificate(id, user.userId);
    return { message: 'Certificate withdrawn' };
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('student')
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.certificatesService.deleteOwnCertificate(id, user.userId);
    return { message: 'Certificate deleted' };
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('faculty', 'admin')
  async review(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ReviewCertificateDto,
  ) {
    await this.certificatesService.reviewCertificate(id, user, dto);
    return { message: `Certificate ${dto.decision}` };
  }

  @Get(':id/download-url')
  @UseGuards(JwtAuthGuard)
  getDownloadUrl(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.certificatesService.getSignedDownloadUrl(id, user);
  }

  @Get(':id/file')
  async serveSignedFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('token') token: string,
    @Query('download') download: string,
    @Res() res: Response,
  ) {
    const { buffer, mime } = await this.certificatesService.getFileBySignedToken(id, token);
    res.setHeader('Content-Type', mime);
    res.setHeader(
      'Content-Disposition',
      download === '1' ? 'attachment' : 'inline',
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }
}
