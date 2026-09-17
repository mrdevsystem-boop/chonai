import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AiConversation } from "../database/entities/ai-conversation.entity";
import { AiMessage } from "../database/entities/ai-message.entity";
import { AiAction } from "../database/entities/ai-action.entity";
import { AiToolCall } from "../database/entities/ai-tool-call.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { Family } from "../database/entities/family.entity";
import { Task } from "../database/entities/task.entity";
import { CalendarEvent } from "../database/entities/calendar-event.entity";
import { Checklist } from "../database/entities/checklist.entity";
import { ShoppingList } from "../database/entities/shopping-list.entity";
import { AuthModule } from "../auth/auth.module";
import { TasksModule } from "../tasks/tasks.module";
import { CalendarModule } from "../calendar/calendar.module";
import { ChecklistsModule } from "../checklists/checklists.module";
import { ShoppingModule } from "../shopping/shopping.module";
import { ShoppingCatalogModule } from "../shopping-catalog/shopping-catalog.module";
import { BusinessModule } from "../business/business.module";
import { AiMemoryModule } from "../ai-memory/ai-memory.module";
import { ProductDiscoveryModule } from "../product-discovery/product-discovery.module";
import { AiController } from "./ai.controller";
import { AiService } from "./ai.service";
import { ContextBuilderService } from "./context-builder.service";
import { ToolRegistry } from "./tools/tool-registry";
import { LLM_PROVIDER } from "./llm/llm-provider.interface";
import { OpenAiLlmProvider } from "./llm/openai-llm.provider";
import { AiActionsProcessor } from "./queue/ai-actions.processor";
import { AI_ACTIONS_QUEUE } from "./queue/ai-actions.constants";

@Module({
  imports: [
    TypeOrmModule.forFeature([AiConversation, AiMessage, AiAction, AiToolCall, FamilyMember, Family, Task, CalendarEvent, Checklist, ShoppingList]),
    BullModule.registerQueue({ name: AI_ACTIONS_QUEUE }),
    AuthModule,
    TasksModule,
    CalendarModule,
    ChecklistsModule,
    ShoppingModule,
    ShoppingCatalogModule,
    BusinessModule,
    AiMemoryModule,
    ProductDiscoveryModule,
  ],
  controllers: [AiController],
  providers: [
    AiService,
    ContextBuilderService,
    ToolRegistry,
    AiActionsProcessor,
    { provide: LLM_PROVIDER, useClass: OpenAiLlmProvider },
  ],
  exports: [AiService],
})
export class AiModule {}
