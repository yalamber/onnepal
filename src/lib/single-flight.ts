/**
 * Run at most one task per id at a time. A call for an id that is already
 * running does nothing and resolves false: this is what stops a double
 * click from sending a request twice (React state is too slow for that,
 * since both clicks see the same render).
 *
 * `onChange` hears the ids in flight whenever they change, for disabling
 * buttons.
 */
export function singleFlight(onChange?: (ids: string[]) => void) {
  const inFlight = new Set<string>();
  return async function run(id: string, task: () => Promise<void>): Promise<boolean> {
    if (inFlight.has(id)) return false;
    inFlight.add(id);
    onChange?.([...inFlight]);
    try {
      await task();
      return true;
    } finally {
      inFlight.delete(id);
      onChange?.([...inFlight]);
    }
  };
}
