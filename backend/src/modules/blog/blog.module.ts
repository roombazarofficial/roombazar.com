import { Module } from "@nestjs/common";
import { AdminBlogController, BlogController } from "./blog.controller";

@Module({
  controllers: [BlogController, AdminBlogController],
})
export class BlogModule {}
