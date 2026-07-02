import type { OrderDirective } from "../types";
import { SqliteOrderDirectiveRepository } from "./sqliteOrderDirectiveRepository";

/**
 * Storage abstraction for order/directive records. Backed by SQLite
 * (see sqliteOrderDirectiveRepository.ts). To swap storage engines again,
 * add a new class implementing this interface and change the export below —
 * the service/route layers only ever depend on this interface.
 */
export interface OrderDirectiveRepository {
  getAll(): OrderDirective[];
  getById(id: string): OrderDirective | undefined;
  create(record: OrderDirective): OrderDirective;
  update(id: string, patch: Partial<OrderDirective>): OrderDirective | undefined;
  remove(id: string): boolean;
}

// Single shared instance used across the app.
export const orderDirectiveRepository: OrderDirectiveRepository =
  new SqliteOrderDirectiveRepository();
