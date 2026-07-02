import type { Registry } from "../types";
import { SqliteRegistryRepository } from "./sqliteRegistryRepository";

export interface RegistryRepository {
  getAll(): Registry[];
  getById(id: string): Registry | undefined;
  create(record: Registry): Registry;
  update(id: string, patch: Partial<Registry>): Registry | undefined;
  remove(id: string): boolean;
}

export const registryRepository: RegistryRepository = new SqliteRegistryRepository();
