import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BusinessLead } from "../database/entities/business-lead.entity";
import { BusinessSolution } from "../database/entities/business-solution.entity";
import { AuthModule } from "../auth/auth.module";
import { BusinessController } from "./business.controller";
import { BusinessService } from "./business.service";
import { LEAD_ROUTING_PORT } from "./lead-routing.port";
import { StubLeadRoutingProvider } from "./stub-lead-routing.provider";

@Module({
  imports: [TypeOrmModule.forFeature([BusinessLead, BusinessSolution]), AuthModule],
  controllers: [BusinessController],
  providers: [BusinessService, { provide: LEAD_ROUTING_PORT, useClass: StubLeadRoutingProvider }],
  exports: [BusinessService],
})
export class BusinessModule {}
