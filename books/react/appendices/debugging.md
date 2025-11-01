# Appendix A: Debugging Techniques

## Breakpoint Map
- Reconciler: beginWork, completeUnitOfWork, commitRoot
- Hooks: mountState/updateReducer/dispatchSetState
- Effects: flushPassiveEffects, commitHookEffectListMount/Unmount
- Suspense: throwException, pingSuspendedRoot
- Scheduler: performWorkUntilDeadline, shouldYieldToHost

## Strategies
- Use Chrome DevTools to step through call stacks across phases
- Inspect Fiber fields: tag, type, pendingProps, memoizedProps, lanes, childLanes
- Log lane bitmasks during updates to understand priority routing
- Instrument effect lists to see mount/unmount/cleanup ordering

## Common Issues & Diagnosis
- Stale closures: prefer updater functions in setState
- Excessive re-renders: compare props/state, add memoization selectively
- Missed effect deps: enable exhaustive-deps lint rule, reason about dependencies
- Suspense fallbacks flicker: wrap non-urgent updates in startTransition

## Tools
- React DevTools Profiler: record commit durations and flamecharts
- React DevTools Components: view props/state and hooks
- Performance tab: correlate browser tasks with React scheduling

