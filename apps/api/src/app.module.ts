import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BullModule } from "@nestjs/bullmq";
import configuration, { AppConfig } from "./config/configuration";
import { RedisModule } from "./redis/redis.module";
import { RequestIdMiddleware } from "./common/middleware/request-id.middleware";
import { User } from "./database/entities/user.entity";
import { Family } from "./database/entities/family.entity";
import { FamilyMember } from "./database/entities/family-member.entity";
import { FamilyInvitation } from "./database/entities/family-invitation.entity";
import { Task } from "./database/entities/task.entity";
import { Notification } from "./database/entities/notification.entity";
import { AuditLog } from "./database/entities/audit-log.entity";
import { AdminUser } from "./database/entities/admin-user.entity";
import { AuthModule } from "./auth/auth.module";
import { FamiliesModule } from "./families/families.module";
import { TasksModule } from "./tasks/tasks.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { AdminModule } from "./admin/admin.module";
import { AuditModule } from "./audit/audit.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    TypeOrmModule.forRootAsync({
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const db = config.get("database", { infer: true });
        return {
          type: "postgres" as const,
          host: db.host,
          port: db.port,
          username: db.user,
          password: db.password,
          database: db.name,
          entities: [User, Family, FamilyMember, FamilyInvitation, Task, Notification, AuditLog, AdminUser],
          synchronize: false, // schema changes only via versioned migrations (§12)
          autoLoadEntities: false,
        };
      },
      inject: [ConfigService],
    }),
    BullModule.forRootAsync({
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const redis = config.get("redis", { infer: true });
        return { connection: { host: redis.host, port: redis.port } };
      },
      inject: [ConfigService],
    }),
    RedisModule,
    AuditModule,
    AuthModule,
    FamiliesModule,
    TasksModule,
    NotificationsModule,
    AdminModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes("*");
  }
}
