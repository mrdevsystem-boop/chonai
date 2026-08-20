import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { User } from "../database/entities/user.entity";
import { AuditService } from "../audit/audit.service";
import { RequestContext } from "../common/request-context";
import { UpdateMeDto } from "./dto/update-me.dto";

/**
 * C3 (APPROVED): PATCH /users/me, fields limited to displayName/avatar only.
 * No other user field (phone, role, etc.) is ever editable here.
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly audit: AuditService
  ) {}

  async updateMe(userId: string, dto: UpdateMeDto, ctx: RequestContext): Promise<User> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException("User not found");

    if (dto.displayName !== undefined) user.displayName = dto.displayName;
    if (dto.avatar !== undefined) user.avatar = dto.avatar === "" ? null : dto.avatar;

    const saved = await this.users.save(user);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "USER_PROFILE_UPDATE",
      resourceType: "user",
      resourceId: userId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { fieldsChanged: Object.keys(dto) },
    });
    return saved;
  }
}
