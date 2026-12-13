import { Module } from "@nestjs/common";
import {
  LeadAdminsController,
  LeadAgentsController,
  RestaurantLeadsController,
} from "./restaurantleads.controller";
import { RestaurantLeadsService } from "./restaurantleads.service";

@Module({
  controllers: [RestaurantLeadsController, LeadAgentsController, LeadAdminsController],
  providers: [RestaurantLeadsService],
})
export class RestaurantLeadsModule {}
