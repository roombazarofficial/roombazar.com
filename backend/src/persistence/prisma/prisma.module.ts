import { Global, Module } from "@nestjs/common";
import { LISTINGS_REPOSITORY } from "src/persistence/ports/listings.repository";
import { USERS_REPOSITORY } from "src/persistence/ports/users.repository";
import { CONVERSATIONS_REPOSITORY } from "src/persistence/ports/conversations.repository";
import { GEOGRAPHY_REPOSITORY } from "src/persistence/ports/geography.repository";
import { REPORTS_REPOSITORY } from "src/persistence/ports/reports.repository";
import { SAVED_REPOSITORY } from "src/persistence/ports/saved.repository";
import { AUTH_REPOSITORY } from "src/persistence/ports/auth.repository";
import { NOTIFICATIONS_REPOSITORY } from "src/persistence/ports/notifications.repository";
import { LISTING_DRAFT_REPOSITORY } from "src/persistence/ports/listingdraft.repository";
import { REVIEWS_REPOSITORY } from "src/persistence/ports/reviews.repository";
import { SUPPORT_REPOSITORY } from "src/persistence/ports/support.repository";
import { PrismaService } from "./prisma.service";
import { PrismaListingDraftRepository } from "./listingdraft.prisma";
import { PrismaListingsRepository } from "./listings.prisma";
import { PrismaUsersRepository } from "./users.prisma";
import { PrismaConversationsRepository } from "./conversations.prisma";
import { PrismaGeographyRepository } from "./geography.prisma";
import { PrismaReportsRepository } from "./reports.prisma";
import { PrismaSavedRepository } from "./saved.prisma";
import { PrismaAuthRepository } from "./auth.prisma";
import { PrismaNotificationsRepository } from "./notifications.prisma";
import { PrismaReviewsRepository } from "./reviews.prisma";
import { PrismaSupportRepository } from "./support.prisma";
import { PrismaBlogRepository } from "./blog.prisma";
import { BLOG_REPOSITORY } from "src/persistence/ports/blog.repository";
import { RESTAURANT_LEADS_REPOSITORY } from "src/persistence/ports/restaurantleads.repository";
import { PrismaRestaurantLeadsRepository } from "./restaurantleads.prisma";
import { LEAD_PLANS_REPOSITORY } from "src/persistence/ports/leadplans.repository";
import { SOCIAL_REPOSITORY } from "src/persistence/ports/social.repository";
import { PrismaSocialRepository } from "./social.prisma";
import { PrismaLeadPlansRepository } from "./leadplans.prisma";

@Global()
@Module({
  providers: [
    PrismaService,
    { provide: LISTINGS_REPOSITORY, useClass: PrismaListingsRepository },
    { provide: USERS_REPOSITORY, useClass: PrismaUsersRepository },
    { provide: CONVERSATIONS_REPOSITORY, useClass: PrismaConversationsRepository },
    { provide: GEOGRAPHY_REPOSITORY, useClass: PrismaGeographyRepository },
    { provide: REPORTS_REPOSITORY, useClass: PrismaReportsRepository },
    { provide: SAVED_REPOSITORY, useClass: PrismaSavedRepository },
    { provide: AUTH_REPOSITORY, useClass: PrismaAuthRepository },
    {
      provide: NOTIFICATIONS_REPOSITORY,
      useClass: PrismaNotificationsRepository,
    },
    {
      provide: LISTING_DRAFT_REPOSITORY,
      useClass: PrismaListingDraftRepository,
    },
    { provide: REVIEWS_REPOSITORY, useClass: PrismaReviewsRepository },
    { provide: SUPPORT_REPOSITORY, useClass: PrismaSupportRepository },
    { provide: BLOG_REPOSITORY, useClass: PrismaBlogRepository },
    {
      provide: RESTAURANT_LEADS_REPOSITORY,
      useClass: PrismaRestaurantLeadsRepository,
    },
    { provide: LEAD_PLANS_REPOSITORY, useClass: PrismaLeadPlansRepository },
    { provide: SOCIAL_REPOSITORY, useClass: PrismaSocialRepository },
  ],
  exports: [
    PrismaService,
    LISTINGS_REPOSITORY,
    USERS_REPOSITORY,
    CONVERSATIONS_REPOSITORY,
    GEOGRAPHY_REPOSITORY,
    REPORTS_REPOSITORY,
    SAVED_REPOSITORY,
    AUTH_REPOSITORY,
    NOTIFICATIONS_REPOSITORY,
    LISTING_DRAFT_REPOSITORY,
    REVIEWS_REPOSITORY,
    SUPPORT_REPOSITORY,
    BLOG_REPOSITORY,
    RESTAURANT_LEADS_REPOSITORY,
    LEAD_PLANS_REPOSITORY,
    SOCIAL_REPOSITORY,
  ],
})
export class PrismaPersistenceModule {}
