import { Body, Controller, Get, Inject, Param, Post } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { CurrentUser } from "src/common/decorators/currentuser.decorator";
import { SuperAdminOnly } from "src/common/decorators/superadmin.decorator";
import { NotFound } from "src/common/errors/domain.errors";
import { ZodValidationPipe } from "src/common/pipes/zodvalidation.pipe";
import type { User } from "src/domain/user.entity";
import {
  REPORTS_REPOSITORY,
  type ReportsRepository,
} from "src/persistence/ports/reports.repository";
import {
  USERS_REPOSITORY,
  type UsersRepository,
} from "src/persistence/ports/users.repository";
import { PrismaService } from "src/persistence/prisma/prisma.service";

const manualSchema = z.object({
  kind: z.enum(["phone", "email", "governmentid", "ownership"]),
  verified: z.boolean(),
  note: z.string().trim().max(500).optional(),
});

const decisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  note: z.string().trim().min(3).max(500),
});

@Controller("superadmin/verifications")
@SuperAdminOnly()
export class AdminVerificationController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    @Inject(REPORTS_REPOSITORY) private readonly reports: ReportsRepository,
  ) {}

  @Get()
  async list() {
    return this.prisma.userVerification.findMany({
      where: { status: "pending" },
      include: {
        user: { select: { id: true, name: true, email: true, trustLevel: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  /**
   * Super admins verify every account by hand: this marks one of the four
   * verifications as done (or takes it back) for a user, with an audit row.
   */
  @Post("users/:userId")
  async setManually(
    @Param("userId") userId: string,
    @Body(new ZodValidationPipe(manualSchema)) dto: z.infer<typeof manualSchema>,
    @CurrentUser() admin: User,
  ) {
    const user = await this.users.findById(userId);
    if (!user || user.deletedAt) throw new NotFound("User");

    const now = new Date();
    const status = dto.verified ? "approved" : "rejected";
    const note = dto.note || (dto.verified ? "Verified manually by super admin" : "Verification removed by super admin");

    await this.prisma.userVerification.upsert({
      where: { userId_kind: { userId, kind: dto.kind } },
      create: { userId, kind: dto.kind, status, reviewerNote: note, decidedAt: now },
      update: { status, reviewerNote: note, decidedAt: now },
    });

    // Keep the timestamp fields and trust level in step with the badge.
    if (dto.kind === "phone") {
      await this.prisma.user.update({
        where: { id: userId },
        data: { phoneVerifiedAt: dto.verified ? now : null },
      });
    }
    if (dto.kind === "email") {
      await this.prisma.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: dto.verified ? now : null },
      });
    }
    if (dto.kind === "governmentid") {
      if (dto.verified && user.trustLevel === "new") {
        await this.users.setTrustLevel(userId, "verified");
      }
      if (!dto.verified && user.trustLevel === "verified") {
        await this.users.setTrustLevel(userId, "new");
      }
    }

    await this.reports.recordAction({
      id: randomUUID(),
      moderatorId: admin.id,
      targetType: "user",
      targetId: userId,
      action: "updateuser",
      note: `${dto.verified ? "Verified" : "Removed"} ${dto.kind}: ${note}`,
      createdAt: now.toISOString(),
    });

    const updated = await this.users.findById(userId);
    return { verifications: updated?.verifications ?? [] };
  }

  @Get(":id")
  async detail(@Param("id") id: string) {
    const request = await this.prisma.userVerification.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, trustLevel: true } },
      },
    });
    if (!request) throw new NotFound("Verification request");
    return request;
  }

  @Post(":id/decision")
  async decide(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(decisionSchema))
    dto: z.infer<typeof decisionSchema>,
    @CurrentUser() admin: User,
  ) {
    const request = await this.prisma.userVerification.findUnique({ where: { id } });
    if (!request) throw new NotFound("Verification request");

    const decidedAt = new Date();
    const updated = await this.prisma.userVerification.update({
      where: { id },
      data: {
        status: dto.decision,
        reviewerNote: dto.note,
        decidedAt,
      },
    });

    if (dto.decision === "approved") {
      if (request.kind === "governmentid") {
        await this.users.setTrustLevel(request.userId, "verified");
      }
      if (request.kind === "email") {
        await this.prisma.user.update({
          where: { id: request.userId },
          data: { emailVerifiedAt: decidedAt },
        });
      }
    }

    await this.reports.recordAction({
      id: randomUUID(),
      moderatorId: admin.id,
      targetType: "user",
      targetId: request.userId,
      action: "updateuser",
      note: `${dto.decision} ${request.kind} verification: ${dto.note}`,
      createdAt: decidedAt.toISOString(),
    });

    return updated;
  }
}
