import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { CurrentUser } from "src/common/decorators/currentuser.decorator";
import {
  LeadAdminOrAbove,
  LeadTeam,
  SuperAdminOnly,
} from "src/common/decorators/superadmin.decorator";
import { ThrottleUpload } from "src/common/decorators/throttle.decorator";
import { ZodValidationPipe } from "src/common/pipes/zodvalidation.pipe";
import type { User } from "src/domain/user.entity";
import { RestaurantLeadsService } from "./restaurantleads.service";
import { LeadPlansService } from "./leadplans.service";
import {
  addActivitySchema,
  addProgressSchema,
  createLeadSchema,
  createTeamMemberSchema,
  listLeadsSchema,
  resetPasswordSchema,
  statsQuerySchema,
  updateLeadSchema,
  updatePlanSchema,
  updateTeamMemberSchema,
  uploadSignatureSchema,
  type AddActivityDto,
  type AddProgressDto,
  type CreateLeadDto,
  type CreateTeamMemberDto,
  type ListLeadsDto,
  type ResetPasswordDto,
  type StatsQueryDto,
  type UpdateLeadDto,
  type UpdatePlanDto,
  type UpdateTeamMemberDto,
  type UploadSignatureDto,
} from "./dto/restaurantleads.dto";

/** Restaurant leads: agents get their own, lead admins and super admins get all. */
@Controller("restaurant-leads")
@LeadTeam()
export class RestaurantLeadsController {
  constructor(private readonly leads: RestaurantLeadsService) {}

  @Get()
  list(
    @CurrentUser() user: User,
    @Query(new ZodValidationPipe(listLeadsSchema)) query: ListLeadsDto,
  ) {
    return this.leads.list(user, query);
  }

  // Declared before ":id" so these paths are not read as a lead id.
  @Get("summary")
  summary(@CurrentUser() user: User) {
    return this.leads.summary(user);
  }

  @Get("stats")
  stats(
    @CurrentUser() user: User,
    @Query(new ZodValidationPipe(statsQuerySchema)) query: StatsQueryDto,
  ) {
    return this.leads.stats(user, query);
  }

  /** One signed upload: a lead photo, a document or a payment receipt. */
  @ThrottleUpload()
  @Post("uploads/signature")
  @HttpCode(200)
  uploadSignature(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(uploadSignatureSchema)) dto: UploadSignatureDto,
  ) {
    return this.leads.uploadSignature(user, dto.purpose);
  }

  @Get(":id")
  detail(@CurrentUser() user: User, @Param("id") id: string) {
    return this.leads.detail(user, id);
  }

  @Post()
  @HttpCode(201)
  create(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(createLeadSchema)) dto: CreateLeadDto,
  ) {
    return this.leads.create(user, dto);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateLeadSchema)) dto: UpdateLeadDto,
  ) {
    return this.leads.update(user, id, dto);
  }

  /** Lead admins only; the service refuses agents. */
  @Delete(":id")
  @HttpCode(204)
  async remove(@CurrentUser() user: User, @Param("id") id: string) {
    await this.leads.remove(user, id);
  }

  @Post(":id/activities")
  @HttpCode(201)
  addActivity(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(addActivitySchema)) dto: AddActivityDto,
  ) {
    return this.leads.addActivity(user, id, dto);
  }

  /** A work update on an open lead: percent done and any deposit taken. */
  @Post(":id/progress")
  @HttpCode(201)
  addProgress(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(addProgressSchema)) dto: AddProgressDto,
  ) {
    return this.leads.addProgress(user, id, dto);
  }
}

/**
 * The Silver, Gold and Platinum website plans. Agents read them to sell;
 * lead admins edit what each includes, costs and pays in commission.
 */
@Controller("lead-plans")
@LeadTeam()
export class LeadPlansController {
  constructor(private readonly plans: LeadPlansService) {}

  @Get()
  list() {
    return this.plans.present();
  }

  /** The whole plan, as the edit form sends it. */
  @Put(":tier")
  @LeadAdminOrAbove()
  update(
    @CurrentUser() actor: User,
    @Param("tier") tier: string,
    @Body(new ZodValidationPipe(updatePlanSchema)) dto: UpdatePlanDto,
  ) {
    return this.plans.update(actor, tier, dto);
  }
}

/** Field agent accounts, run by a lead admin from the lead app. */
@Controller("lead-agents")
@LeadAdminOrAbove()
export class LeadAgentsController {
  constructor(private readonly leads: RestaurantLeadsService) {}

  @Get()
  list() {
    return this.leads.listTeam("agent");
  }

  @Post()
  @HttpCode(201)
  create(
    @CurrentUser() actor: User,
    @Body(new ZodValidationPipe(createTeamMemberSchema)) dto: CreateTeamMemberDto,
  ) {
    return this.leads.createTeamMember(actor, "agent", dto);
  }

  @Patch(":id")
  update(
    @CurrentUser() actor: User,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateTeamMemberSchema)) dto: UpdateTeamMemberDto,
  ) {
    return this.leads.updateTeamMember(actor, "agent", id, dto);
  }

  @Post(":id/password")
  @HttpCode(204)
  async resetPassword(
    @CurrentUser() actor: User,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(resetPasswordSchema)) dto: ResetPasswordDto,
  ) {
    await this.leads.resetTeamPassword(actor, "agent", id, dto.password);
  }
}

/** Lead admin accounts, created by a super admin from the management console. */
@Controller("superadmin/lead-admins")
@SuperAdminOnly()
export class LeadAdminsController {
  constructor(private readonly leads: RestaurantLeadsService) {}

  @Get()
  list() {
    return this.leads.listTeam("leadadmin");
  }

  @Post()
  @HttpCode(201)
  create(
    @CurrentUser() actor: User,
    @Body(new ZodValidationPipe(createTeamMemberSchema)) dto: CreateTeamMemberDto,
  ) {
    return this.leads.createTeamMember(actor, "leadadmin", dto);
  }

  @Patch(":id")
  update(
    @CurrentUser() actor: User,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateTeamMemberSchema)) dto: UpdateTeamMemberDto,
  ) {
    return this.leads.updateTeamMember(actor, "leadadmin", id, dto);
  }

  @Post(":id/password")
  @HttpCode(204)
  async resetPassword(
    @CurrentUser() actor: User,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(resetPasswordSchema)) dto: ResetPasswordDto,
  ) {
    await this.leads.resetTeamPassword(actor, "leadadmin", id, dto.password);
  }
}
