import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import * as bcrypt from "bcrypt";
import { Repository } from "typeorm";
import { AppConfig } from "../config/configuration";
import { AdminUser } from "../database/entities/admin-user.entity";

@Injectable()
export class AdminAuthService {
  constructor(
    @InjectRepository(AdminUser) private readonly adminUsers: Repository<AdminUser>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>
  ) {}

  async login(email: string, password: string): Promise<{ accessToken: string }> {
    const admin = await this.adminUsers.findOne({ where: { email } });
    if (!admin) {
      throw new UnauthorizedException("Invalid credentials");
    }
    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) {
      throw new UnauthorizedException("Invalid credentials");
    }
    const auth = this.config.get("auth", { infer: true });
    const accessToken = this.jwt.sign(
      { sub: admin.id, role: admin.role, type: "admin-access" },
      { expiresIn: auth.accessTokenTtlSeconds }
    );
    return { accessToken };
  }
}
