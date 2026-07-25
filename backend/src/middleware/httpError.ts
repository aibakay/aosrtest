/**
 * An error carrying the exact response the client should get.
 *
 * Exists for validation that can only run deep inside a transaction: the
 * registry routes must re-read the registry at write time to stay race-free
 * (see RegistryRepository.mutate), and validating the *fresh* state means the
 * 400 is decided in there. Throwing rolls the transaction back and carries the
 * response out; errorHandler turns it into JSON.
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: Record<string, unknown>
  ) {
    super(`HTTP ${status}`);
    this.name = "HttpError";
  }
}

export function isHttpError(err: unknown): err is HttpError {
  return err instanceof HttpError;
}
