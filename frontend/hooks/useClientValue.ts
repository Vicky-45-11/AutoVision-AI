import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** A browser-only value that never changes during a visit (feature detection). Renders `server` during SSR. */
export function useClientValue<T>(read: () => T, server: T): T {
  return useSyncExternalStore(noop, read, () => server);
}
