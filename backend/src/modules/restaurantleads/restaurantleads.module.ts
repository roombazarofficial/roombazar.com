import { Module } from "@nestjs/common";
import {
  LeadAdminsController,
  LeadAgentsController,
  LeadPlansController,
  RestaurantLeadsController,
} from "./restaurantleads.controller";
import { RestaurantLeadsService } from "./restaurantleads.service";
import { LeadPlansService } from "./leadplans.service";

@Module({
  controllers: [
    RestaurantLeadsController,
    LeadPlansController,
    LeadAgentsController,
    LeadAdminsController,
  ],
  providers: [RestaurantLeadsService, LeadPlansService],
})
export class RestaurantLeadsModule {}
