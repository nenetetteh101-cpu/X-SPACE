/** A minimal, explicit finite state machine. Illegal transitions throw. */
export type TransitionMap<S extends string> = Record<S, readonly S[]>;

export interface Machine<S extends string> {
  can(from: S, to: S): boolean;
  transition(from: S, to: S): S;
  nextStates(from: S): readonly S[];
}

export function createMachine<S extends string>(
  transitions: TransitionMap<S>,
): Machine<S> {
  return {
    can(from, to) {
      return (transitions[from] ?? []).includes(to);
    },
    transition(from, to) {
      if (!(transitions[from] ?? []).includes(to)) {
        throw new Error(`illegal transition: ${from} -> ${to}`);
      }
      return to;
    },
    nextStates(from) {
      return transitions[from] ?? [];
    },
  };
}
