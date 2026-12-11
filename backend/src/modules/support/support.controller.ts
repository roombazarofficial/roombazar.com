import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { CurrentUser } from "src/common/decorators/currentuser.decorator";
import { SuperAdminOnly } from "src/common/decorators/superadmin.decorator";
import { ZodValidationPipe } from "src/common/pipes/zodvalidation.pipe";
import type { User } from "src/domain/user.entity";
import { SupportService } from "./support.service";

const text = z.string().trim().min(1, "Write a message.").max(4000);

const openSchema = z.object({
  subject: z.string().trim().min(3, "Add a short subject.").max(140),
  category: z.enum(["listing", "booking", "payment", "account", "other"]),
  listingId: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{24}$/i, "Pick a valid listing.")
    .nullable()
    .default(null),
  message: text,
});

const replySchema = z.object({ text });

const adminReplySchema = z.object({
  text,
  channel: z.enum(["customer", "lister"]),
});

const involveSchema = z.object({ question: text });

const statusSchema = z
  .enum(["open", "inprogress", "closed"])
  .nullable()
  .default(null);

/** Customers and listers: their own tickets only. */
@Controller("support/tickets")
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post()
  @HttpCode(201)
  async open(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(openSchema)) dto: z.infer<typeof openSchema>,
  ) {
    const ticket = await this.support.open(user, dto);
    return { id: ticket.id };
  }

  @Get()
  async list(@CurrentUser() user: User) {
    return this.support.listMine(user);
  }

  @Get(":id")
  async get(@CurrentUser() user: User, @Param("id") id: string) {
    return this.support.getMine(user, id);
  }

  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Post(":id/messages")
  async reply(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(replySchema)) dto: z.infer<typeof replySchema>,
  ) {
    return this.support.replyAsParticipant(user, id, dto.text);
  }
}

/** Super admin console: every ticket. */
@Controller("superadmin/support/tickets")
@SuperAdminOnly()
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  async list(
    @Query("status", new ZodValidationPipe(statusSchema))
    status: z.infer<typeof statusSchema>,
  ) {
    return this.support.adminList(status);
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    return this.support.adminGet(id);
  }

  @Post(":id/messages")
  async reply(
    @CurrentUser() admin: User,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(adminReplySchema))
    dto: z.infer<typeof adminReplySchema>,
  ) {
    return this.support.adminReply(admin, id, dto.channel, dto.text);
  }

  @Post(":id/involve-lister")
  async involveLister(
    @CurrentUser() admin: User,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(involveSchema)) dto: z.infer<typeof involveSchema>,
  ) {
    return this.support.involveLister(admin, id, dto.question);
  }

  @Post(":id/close")
  async close(@CurrentUser() admin: User, @Param("id") id: string) {
    return this.support.close(admin, id);
  }

  @Post(":id/reopen")
  async reopen(@Param("id") id: string) {
    return this.support.reopen(id);
  }
}
