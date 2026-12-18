import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { validateEnv } from "./config/env";
import { SessionGuard } from "./common/guards/session.guard";
import { HttpExceptionFilter } from "./common/filters/httpexception.filter";
import { SerializeInterceptor } from "./common/interceptors/serialize.interceptor";
import { RequestLoggingInterceptor } from "./common/interceptors/requestlogging.interceptor";
import { PrismaPersistenceModule } from "./persistence/prisma/prisma.module";
import { HealthModule } from "./modules/health/health.module";
import { AuthModule } from "./modules/auth/auth.module";
import { MailModule } from "./modules/mail/mail.module";
import { ListingsModule } from "./modules/listings/listings.module";
import { SearchModule } from "./modules/search/search.module";
import { SitemapModule } from "./modules/sitemap/sitemap.module";
import { GeographyModule } from "./modules/geography/geography.module";
import { UsersModule } from "./modules/users/users.module";
import { ConversationsModule } from "./modules/conversations/conversations.module";
import { SavedModule } from "./modules/saved/saved.module";
import { ReportsModule } from "./modules/reports/reports.module";
import { ModerationModule } from "./modules/moderation/moderation.module";
import { VerificationModule } from "./modules/verification/verification.module";
import { UploadsModule } from "./modules/uploads/uploads.module";
import { SuperAdminModule } from "./modules/superadmin/superadmin.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { AdminAlertsModule } from "./modules/adminalerts/adminalerts.module";
import { SupportModule } from "./modules/support/support.module";
import { ReviewsModule } from "./modules/reviews/reviews.module";
import { BlogModule } from "./modules/blog/blog.module";
import { RestaurantLeadsModule } from "./modules/restaurantleads/restaurantleads.module";
import { SocialModule } from "./modules/social/social.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),

    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),

    PrismaPersistenceModule,

    MailModule,
    AuthModule,
    HealthModule,
    ListingsModule,
    SearchModule,
    SitemapModule,
    GeographyModule,
    UsersModule,
    ConversationsModule,
    SavedModule,
    ReportsModule,
    ModerationModule,
    VerificationModule,
    UploadsModule,
    SuperAdminModule,
    NotificationsModule,
    AdminAlertsModule,
    SupportModule,
    ReviewsModule,
    BlogModule,
    RestaurantLeadsModule,
    SocialModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },

    { provide: APP_GUARD, useClass: SessionGuard },

    { provide: APP_INTERCEPTOR, useClass: RequestLoggingInterceptor },

    { provide: APP_INTERCEPTOR, useClass: SerializeInterceptor },

    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
