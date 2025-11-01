# Chapter 21: useLayoutEffect Internals

## Prerequisites
- Chapter 8 (useEffect)
- Chapter 4 (Commit phase basics)

## Knowledge Check
- When do layout effects run relative to DOM mutations and paint?
- When are layout effect cleanups invoked?

## How This Connects
useLayoutEffect runs synchronously after DOM mutations but before the browser paints. It is crucial for measuring layout and synchronously mutating layout-sensitive DOM. It leverages the commit phase’s layout effects step.

## Mount/Update/Unmount Order
- Commit phase sub-steps (simplified):
  1) Mutation effects (insert/update/delete DOM)
  2) Layout effects (run layout cleanups, then layout mounts)
  3) Passive effects are scheduled (flushed later)

## Internal Flow (high level)
- During render, hooks record effect tags for layout
- In commit phase, React runs layout effect unmounts first, then mounts

## Key Internals
- commitLayoutEffects()
- commitHookEffectListUnmount(Layout)
- commitHookEffectListMount(Layout)

## Code Sketch (ordering)
```javascript
// Pseudocode reflecting ordering
function commitRootImpl(root) {
  // 1. Mutation phase: apply DOM changes
  commitMutationEffects(root, finishedWork);
  // 2. Layout phase: run layout effects
  commitLayoutEffects(root, finishedWork);
  // 3. Passive effects: scheduled to flush later
  schedulePassiveEffects();
}
```

## Behavior Notes
- Layout cleanups run before next layout mounts on re-render
- Layout effects run synchronously; use with care to avoid blocking frames
- Prefer useEffect for non-layout work

## Visual
```
Render -> Commit(Mutation) -> Commit(Layout cleanup) -> Commit(Layout mount) -> Paint -> Passive effects flush later
```

## Debugging Strategies
- Breakpoints in commitLayoutEffects and effect list runners
- Verify ordering by logging from layout vs passive effects

## Exercises
1) Build a component that measures element size in useLayoutEffect and compare to useEffect timings.
2) Add a layout cleanup that repositions elements and observe synchronous effect.

## From the Source
- content/jser.dev/react/how-uselayouteffect-works-internally-*.content.md
- content/jser.dev/react/how-effects-are-committed-layout-vs-passive-*.content.md


