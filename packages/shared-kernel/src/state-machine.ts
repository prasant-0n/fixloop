import { InvalidStateTransitionError } from './errors.js';

export type TransitionGraph<TState extends string> = Readonly<
  Record<TState, ReadonlyArray<TState>>
>;

export function canTransition<TState extends string>(
  graph: TransitionGraph<TState>,
  from: TState,
  to: TState,
): boolean {
  const allowed = graph[from] ?? [];
  return allowed.includes(to);
}

export function assertTransition<TState extends string>(
  entityName: string,
  graph: TransitionGraph<TState>,
  from: TState,
  to: TState,
): void {
  if (!canTransition(graph, from, to)) {
    throw new InvalidStateTransitionError(entityName, from, to);
  }
}
