import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { CreateCertificateDto, ReviewCertificateDto } from './dto/certificates.dto';

@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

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
    @Res() res: Response,
  ) {
    const { buffer, mime } = await this.certificatesService.getFileBySignedToken(id, token);
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }
}
