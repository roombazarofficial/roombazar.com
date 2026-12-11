import { Global, Module } from "@nestjs/common";
import { NotificationsModule } from "src/modules/notifications/notifications.module";
import { AdminAlertsService } from "./adminalerts.service";

/**
 * Global so auth, users, listings and the super admin console can all raise
 * alerts without each importing this module.
 */
@Global()
@Module({
  imports: [NotificationsModule],
  providers: [AdminAlertsService],
  exports: [AdminAlertsService],
})
export class AdminAlertsModule {}
