import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
} from "@nestjs/common";
import { z } from "zod";
import {
  CurrentUser,
  CurrentUserOptional,
} from "src/common/decorators/currentuser.decorator";
import { Public } from "src/common/decorators/public.decorator";
import { ZodValidationPipe } from "src/common/pipes/zodvalidation.pipe";
import { NotFound } from "src/common/errors/domain.errors";
import {
  USERS_REPOSITORY,
  type UsersRepository,
} from "src/persistence/ports/users.repository";
import {
  LISTINGS_REPOSITORY,
  type ListingsRepository,
} from "src/persistence/ports/listings.repository";
import {
  CONVERSATIONS_REPOSITORY,
  type ConversationsRepository,
} from "src/persistence/ports/conversations.repository";
import {
  presentPublicUser,
  type PublicUserStats,
} from "src/modules/listings/listings.presenter";
import { policyFor } from "src/common/trustlevels";
import { AdminAlertsService } from "src/modules/adminalerts/adminalerts.service";
import type { User } from "src/domain/user.entity";

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  avatarUrl: z.string().url().nullable().optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")
    .nullable()
    .optional(),
});

@Controller("users")
export class UsersController {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    @Inject(LISTINGS_REPOSITORY) private readonly listings: ListingsRepository,
    @Inject(CONVERSATIONS_REPOSITORY)
    private readonly conversations: ConversationsRepository,
    private readonly alerts: AdminAlertsService,
  ) {}

  @Public()
  @Get("me")
  async me(@CurrentUserOptional() user: User | null) {
    if (!user) return null;
    return this.presentCurrentUser(user);
  }

  @Patch("me")
  async updateMe(
    @Body(new ZodValidationPipe(updateProfileSchema))
    dto: z.infer<typeof updateProfileSchema>,
    @CurrentUser() user: User,
  ) {
    const updated = await this.users.update(user.id, dto);
    return this.presentCurrentUser(updated);
  }

  @Delete("me")
  @HttpCode(204)
  async deleteMe(@CurrentUser() user: User) {
    await this.users.softDelete(user.id);
    // `user` still holds the name and email from before they were anonymised.
    this.alerts.notify({ kind: "selfdelete", user });
  }

  @Public()
  @Get(":id")
  async publicProfile(@Param("id") id: string) {
    const user = await this.users.findById(id);
    if (!user || user.deletedAt) throw new NotFound("User");

    return presentPublicUser(user, await this.statsFor(user.id));
  }

  private async statsFor(userId: string): Promise<PublicUserStats> {
    const [activeListingCount, typicalReplyHours] = await Promise.all([
      this.listings.countActiveByOwner(userId),
      this.conversations.medianReplyHours(userId),
    ]);

    return { activeListingCount, typicalReplyHours };
  }

  private async presentCurrentUser(user: User) {
    const [stats, unreadMessageCount] = await Promise.all([
      this.statsFor(user.id),
      this.conversations.countUnreadForUser(user.id),
    ]);

    return {
      ...presentPublicUser(user, stats),
      publicPhone: user.phone,
      publicPhoneVerifiedAt: user.phoneVerifiedAt,
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt,
      role: user.role,
      limits: policyFor(user.trustLevel),
      unreadMessageCount,
      unreadNotificationCount: 0,
    };
  }
}
