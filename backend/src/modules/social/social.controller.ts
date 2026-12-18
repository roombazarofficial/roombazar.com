import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { CurrentUser } from "src/common/decorators/currentuser.decorator";
import { SuperAdminOnly } from "src/common/decorators/superadmin.decorator";
import { ZodValidationPipe } from "src/common/pipes/zodvalidation.pipe";
import type { User } from "src/domain/user.entity";
import { SocialService } from "./social.service";

const connectSchema = z.object({ returnTo: z.string().url() });

/**
 * Connecting the RoomBazar Facebook Page (and its Instagram account) and
 * sharing blog posts to them from the admin console.
 */
@Controller("superadmin/social")
@SuperAdminOnly()
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Get("meta")
  status() {
    return this.social.status();
  }

  /** Returns the Facebook login URL; the admin console then sends the browser there. */
  @Post("meta/connect")
  @HttpCode(200)
  connect(
    @CurrentUser() admin: User,
    @Body(new ZodValidationPipe(connectSchema)) dto: z.infer<typeof connectSchema>,
  ) {
    return { url: this.social.connectUrl(admin.id, dto.returnTo) };
  }

  /**
   * Facebook redirects the browser here after login. The session cookie comes
   * along (SameSite=Lax allows it on a top-level GET), and the signed state
   * ties the login to the admin who started it.
   */
  @Get("meta/callback")
  async callback(
    @CurrentUser() admin: User,
    @Res() response: Response,
    @Query("code") code?: string,
    @Query("state") state?: string,
    @Query("error") error?: string,
    @Query("error_description") errorDescription?: string,
  ) {
    const target = await this.social.finishConnect(admin.id, { code, state, error, errorDescription });
    response.redirect(302, target);
  }

  @Delete("meta")
  @HttpCode(204)
  async disconnect() {
    await this.social.disconnect();
  }

  @Get("blog-shares")
  async shares() {
    return { items: await this.social.listShares() };
  }

  @Post("blog/:postId/share")
  @HttpCode(200)
  share(@Param("postId") postId: string) {
    return this.social.shareBlogPost(postId);
  }
}
