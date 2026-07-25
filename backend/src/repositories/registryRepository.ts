import type { Registry } from "../types";
import { SqliteRegistryRepository } from "./sqliteRegistryRepository";

/**
 * Outcome of a transactional mutation:
 *  - "missing"  — no registry with that id
 *  - "aborted"  — the mutator declined to change anything (e.g. act not found)
 *  - "ok"       — committed, carries the stored registry
 */
export type MutateResult =
  | { status: "missing" }
  | { status: "aborted" }
  | { status: "ok"; registry: Registry };

export interface RegistryRepository {
  getAll(): Registry[];
  getById(id: string): Registry | undefined;
  create(record: Registry): Registry;
  update(id: string, patch: Partial<Registry>): Registry | undefined;
  remove(id: string): boolean;
  /**
   * Read-modify-write in a single transaction. A registry's acts live in one
   * JSON column, so "add an act" is read the whole list → append → write the
   * whole list back. Doing that as two separate calls loses one of two
   * concurrent additions; the mutator must therefore see the row as it is at
   * write time, not as some earlier handler read it.
   *
   * Return null from the mutator to abort without writing.
   */
  mutate(id: string, mutator: (current: Registry) => Partial<Registry> | null): MutateResult;
}

export const registryRepository: RegistryRepository = new SqliteRegistryRepository();
