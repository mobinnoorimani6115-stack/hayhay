import "server-only";
export { checkoutLines } from "./infrastructure/checkout";
import { getDb } from "../../db";
import { createCatalog } from "./application/catalog";
import { createPrismaCatalogRepository } from "./infrastructure/prisma-catalog";

// Lazy composition: importing the module does not connect or create a client.
const catalog = createCatalog(createPrismaCatalogRepository(getDb));

export function listProducts(query: URLSearchParams) {
  return catalog.list(query);
}

export function getProductBySlug(slug: unknown) {
  return catalog.findBySlug(slug);
}

export type { ProductDTO, CatalogPage } from "./contracts";
