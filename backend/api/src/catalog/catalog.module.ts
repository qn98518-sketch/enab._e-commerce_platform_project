import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { ProductsController } from "./products.controller";
import { CategoriesController } from "./categories.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [ProductsController, CategoriesController],
})
export class CatalogModule {}
