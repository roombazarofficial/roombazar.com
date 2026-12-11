import { Module } from "@nestjs/common";
import { NotificationsModule } from "src/modules/notifications/notifications.module";
import { AdminSupportController, SupportController } from "./support.controller";
import { SupportService } from "./support.service";

@Module({
  imports: [NotificationsModule],
  controllers: [SupportController, AdminSupportController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
