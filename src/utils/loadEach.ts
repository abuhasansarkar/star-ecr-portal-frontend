import { getErrorStatus } from "@/utils/format";

/**
 * Loads the parts of a page independently: one list that fails, or that a role may not see (403),
 * does not leave the rest of the page empty.
 */
export function createLoader(isActive: () => boolean, onError: (err: unknown) => void) {
  return <T,>(call: Promise<T>, apply: (res: T) => void): Promise<void> =>
    call.then(
      (res) => {
        if (isActive()) apply(res);
      },
      (err: unknown) => {
        if (isActive() && getErrorStatus(err) !== 403) onError(err);
      }
    );
}
