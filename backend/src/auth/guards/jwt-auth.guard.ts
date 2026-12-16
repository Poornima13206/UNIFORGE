import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { AppConfigService } from '../../config/app-config.service';
import { DatabaseService } from '../../database/database.service';
import { AuthUser, ExtraPermission, JwtPayload, UserRole, UserStatus } from '../auth.types';

interface UserAuthRow {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  hod_flag: boolean | null;
  permissions: ExtraPermission[] | null;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
    private readonly db: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = request.cookies?.[this.config.cookieName] as string | undefined;

    if (!token) {
      throw new UnauthorizedException('Not logged in');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.config.jwtSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }

    const res = await this.db.query<UserAuthRow>(
      `SELECT u.id, u.email, u.role, u.status, f.hod_flag, u.permissions
       FROM users u
       LEFT JOIN faculty f ON f.user_id = u.id
       WHERE u.id = $1`,
      [payload.sub],
    );

    const userRow = res.rows[0];
    if (!userRow) {
      throw new UnauthorizedException('Session user no longer exists');
    }

    if (userRow.status === 'blocked') {
      throw new ForbiddenException('Account is blocked');
    }

    request.user = {
      userId: userRow.id,
      email: userRow.email,
      role: userRow.role,
      hodFlag: Boolean(userRow.hod_flag),
      permissions: Array.isArray(userRow.permissions) ? userRow.permissions : [],
    };

    return true;
  }
}
