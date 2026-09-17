import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { AiService } from "./ai.service";
import { CreateConversationDto } from "./dto/create-conversation.dto";
import { SendMessageDto } from "./dto/send-message.dto";
import { AssessProductDto } from "./dto/assess-product.dto";
import { AssessBusinessDto } from "./dto/assess-business.dto";

/** Approved endpoints — IMPLEMENTATION_PLAN.md §16 AI (Family-scoped), C6. */
@Controller("ai")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class AiController {
  constructor(private readonly ai: AiService) {}

  private ctx(user: AuthenticatedUser, req: Request): RequestContext {
    return { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
  }

  @Post("conversations")
  createConversation(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateConversationDto) {
    return this.ai.createConversation(user.userId, dto.familyId);
  }

  @Get("conversations")
  listConversations(@CurrentUser() user: AuthenticatedUser, @Query("familyId") familyId?: string) {
    return this.ai.listConversations(user.userId, familyId);
  }

  @Get("conversations/:id")
  getConversation(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.ai.getConversation(user.userId, id);
  }

  @Post("conversations/:id/messages")
  sendMessage(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: SendMessageDto, @Req() req: Request) {
    return this.ai.sendMessage(user.userId, id, dto.content, this.ctx(user, req));
  }

  @Get("actions/:id")
  getAction(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.ai.getAction(user.userId, id);
  }

  @Post("actions/:id/confirm")
  confirmAction(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Req() req: Request) {
    return this.ai.confirmAction(user.userId, id, this.ctx(user, req));
  }

  @Post("actions/:id/cancel")
  cancelAction(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Req() req: Request) {
    return this.ai.cancelAction(user.userId, id, this.ctx(user, req));
  }

  @Get("suggestions")
  getSuggestions(@CurrentUser() user: AuthenticatedUser, @Query("familyId") familyId: string) {
    return this.ai.getSuggestions(user.userId, familyId);
  }

  /** Feature: ai-product-search (ARCHITECTURE.md Decision 3) — self-only, no familyId param. */
  @Get("products/for-you")
  getProductsForYou(@CurrentUser() user: AuthenticatedUser) {
    return this.ai.getProductsForYou(user.userId);
  }

  @Post("shopping/assess")
  assessProduct(@CurrentUser() user: AuthenticatedUser, @Body() dto: AssessProductDto) {
    return this.ai.assessProduct(user.userId, dto.productId);
  }

  @Post("business/advisor")
  assessBusinessNeeds(@CurrentUser() user: AuthenticatedUser, @Body() dto: AssessBusinessDto) {
    return this.ai.assessBusinessNeeds(user.userId, dto.needs);
  }
}
