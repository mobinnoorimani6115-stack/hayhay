import type { CatalogQuery } from "../contracts";
import type { ProductRecord } from "../domain/product";

/** Repository receives validated input and returns explicit, ORM-independent records. */
export interface CatalogRepository {
  list(query: CatalogQuery): Promise<ProductRecord[]>;
  findBySlug(slug: string): Promise<ProductRecord | null>;
}
