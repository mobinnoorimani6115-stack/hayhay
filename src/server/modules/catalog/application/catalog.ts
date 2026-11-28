import type { CatalogPage, ProductDTO } from "../contracts";
import { toProductDTO } from "../domain/product";
import { ApplicationError } from "../../../shared/errors";
import { parseCatalogQuery, parseProductSlug } from "./query";
import type { CatalogRepository } from "./repository";

export function createCatalog(repository: CatalogRepository) {
  return {
    async list(input: URLSearchParams): Promise<CatalogPage> {
      const query = parseCatalogQuery(input);
      const products = await repository.list(query);
      const hasMore = products.length > query.limit;
      const items = products.slice(0, query.limit).map(toProductDTO);
      return { items, nextCursor: hasMore ? items.at(-1)!.id : null };
    },
    async findBySlug(input: unknown): Promise<ProductDTO> {
      const product = await repository.findBySlug(parseProductSlug(input));
      if (!product) throw new ApplicationError("NOT_FOUND", "محصول پیدا نشد.");
      return toProductDTO(product);
    },
  };
}
