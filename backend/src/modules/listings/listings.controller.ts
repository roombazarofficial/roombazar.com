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
  Inject,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";

/** Crawlers, previews and HTTP tools: not people, so not views. */
const BOT_USER_AGENT =
  /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|headless|lighthouse|curl|wget|python|node-fetch|axios|postman/i;
import { Public } from "src/common/decorators/public.decorator";
import {
  CurrentUser,
  CurrentUserOptional,
} from "src/common/decorators/currentuser.decorator";
import { ZodValidationPipe } from "src/common/pipes/zodvalidation.pipe";
import { ThrottleListingCreate } from "src/common/decorators/throttle.decorator";
import type { User } from "src/domain/user.entity";
import { ListingsService } from "./listings.service";
import {
  createListingSchema,
  updateListingSchema,
  type CreateListingDto,
  type UpdateListingDto,
} from "./dto/createlisting.dto";
import {
  listingDraftSchema,
  type ListingDraftDto,
} from "./dto/listingdraft.dto";
import {
  LISTING_DRAFT_REPOSITORY,
  type ListingDraftRepository,
} from "src/persistence/ports/listingdraft.repository";

const renewSchema = z.object({
  rentPaise: z.number().int().min(50_000).max(100_000_000),
  availableFrom: z.string().date(),
});

type RenewDto = z.infer<typeof renewSchema>;

@Controller("listings")
export class ListingsController {
  constructor(
    private readonly listings: ListingsService,
    @Inject(LISTING_DRAFT_REPOSITORY)
    private readonly drafts: ListingDraftRepository,
  ) {}

  @Public()
  @Get("slug/:slug")
  async bySlug(
    @Param("slug") slug: string,
  ) {
    /*
      No view is counted here. This endpoint is called by the website's server
      (page render, metadata, cache refreshes), by crawlers and by previews, so
      counting it measured server traffic, not people. Views come from
      POST /listings/:id/view, which the visitor's browser sends.
    */
    await this.listings.getBySlug(slug);
    return this.listings.getDetailBySlug(slug);
  }

  /**
   * One view, sent by the visitor's browser when a room page opens. The
   * browser sends it at most once per listing per session; the owner's own
   * visits and bots are not counted.
   */
  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @Post(":id/view")
  @HttpCode(204)
  async view(
    @Param("id") id: string,
    @CurrentUserOptional() viewer: User | null,
    @Req() request: Request,
  ) {
    const agent = request.headers["user-agent"] ?? "";
    if (!agent || BOT_USER_AGENT.test(agent)) return;

    await this.listings.recordView(id, viewer);
  }

  @Get("mine")
  async mine(@CurrentUser() user: User) {
    return this.listings.listMineDetails(user);
  }

  @Get("draft")
  async draft(@CurrentUser() user: User) {
    return (await this.drafts.find(user.id)) ?? { data: null, updatedAt: null };
  }

  @Put("draft")
  async saveDraft(
    @Body(new ZodValidationPipe(listingDraftSchema)) dto: ListingDraftDto,
    @CurrentUser() user: User,
  ) {
    return this.drafts.save(user.id, dto);
  }

  @Delete("draft")
  @HttpCode(204)
  async discardDraft(@CurrentUser() user: User) {
    await this.drafts.discard(user.id);
  }

  @Get(":id")
  async byId(@Param("id") id: string, @CurrentUser() user: User) {
    return this.listings.getOwnedDetail(id, user);
  }

  @ThrottleListingCreate()
  @Post()
  async create(
    @Body(new ZodValidationPipe(createListingSchema)) dto: CreateListingDto,
    @CurrentUser() user: User,
  ) {
    return this.listings.create(dto, user);
  }

  @Patch(":id")
  async update(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateListingSchema)) dto: UpdateListingDto,
    @CurrentUser() user: User,
  ) {
    return this.listings.update(id, dto, user);
  }

  @Post(":id/taken")
  @HttpCode(200)
  async markTaken(@Param("id") id: string, @CurrentUser() user: User) {
    return this.listings.markTaken(id, user);
  }

  @Post(":id/paused")
  @HttpCode(200)
  async pause(@Param("id") id: string, @CurrentUser() user: User) {
    return this.listings.pause(id, user);
  }

  @Post(":id/renew")
  @HttpCode(200)
  async renew(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(renewSchema)) dto: RenewDto,
    @CurrentUser() user: User,
  ) {
    return this.listings.renew(id, user, dto);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@Param("id") id: string, @CurrentUser() user: User) {
    await this.listings.softDelete(id, user);
  }

@Get("search")
  async search(
    @CurrentUserOptional() user: User | null,
    @Query() query: {
      citySlug?: string;
      localitySlugs?: string[];
      roomTypes?: string[];
      furnishing?: string[];
      postedBy?: string[];
      amenitySlugs?: string[];
      minRentPaise?: number;
      maxRentPaise?: number;
      availableFrom?: string;
      occupancy?: number;
      sort?: "relevance" | "newest" | "rentlow" | "renthigh";
      page?: number;
    },
  ) {
    const filters = {
      citySlug: query.citySlug,
      localitySlugs: query.localitySlugs?.filter((v) => v),
      roomTypes: query.roomTypes?.filter((v) => v),
      furnishing: query.furnishing?.filter((v) => v),
      postedBy: query.postedBy?.filter((v) => v),
      amenitySlugs: query.amenitySlugs?.filter((v) => v),
      minRentPaise: query.minRentPaise,
      maxRentPaise: query.maxRentPaise,
      availableFrom: query.availableFrom,
      occupancy: query.occupancy,
      sort: query.sort,
      page: query.page,
    };

    const result = await this.listings.search(filters);
    return result;
  }
}
