# Appendix B: Performance Analysis

## Profiling Workflow
1. Reproduce the slow interaction
2. Record with React Profiler
3. Identify "hot" components and long commits
4. Investigate re-render causes (props, context, state)
5. Apply memoization/bailouts where beneficial

## Metrics to Watch
- Commit duration
- Render vs commit time distribution
- Number of renders per interaction
- Suspense fallback frequency

## Techniques
- Memoize expensive children (React.memo)
- Stabilize function props (useCallback) and derived values (useMemo)
- Split Contexts to reduce invalidation blast radius
- Use transitions for non-urgent updates
- Defer heavy derived rendering with useDeferredValue

## Checklist
- Are props identities stable for pure children?
- Are list items keyed stably?
- Are effects minimal and idempotent?
- Are large trees conditionally rendered behind Suspense/Offscreen?

