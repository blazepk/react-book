# Chapter 16: Bailout Mechanisms

## Prerequisites
- Chapters 5 (Re-rendering), 6 (Reconciliation)

## Knowledge Check (Before You Proceed)
- When can React skip work on a subtree?
- What fields does React compare to determine bailout?

## How This Connects
Bailouts prevent unnecessary work, dramatically improving performance by skipping subtrees where nothing observable changed.

## Overview
- memoizedProps vs pendingProps
- lanes/childLanes checks
- PureComponent/React.memo and shallow compare
- Hook state equality and eager bailout (Chapter 7)

## Bailout in beginWork
```javascript
function beginWork(current, workInProgress, renderLanes) {
  if (current !== null) {
    const oldProps = current.memoizedProps;
    const newProps = workInProgress.pendingProps;
    if (oldProps === newProps && !hasContextChanged() && !includesSomeLane(renderLanes, workInProgress.lanes)) {
      // Skip this fiber, reuse existing child
      return bailoutOnAlreadyFinishedWork(current, workInProgress, renderLanes);
    }
  }
  // ... normal update path
}
```

## Bailout on Children
- If no childLanes intersect renderLanes, skip children

```javascript
if (!includesSomeLane(renderLanes, workInProgress.childLanes)) {
  // No work for children this render
  return null;
}
```

## React.memo / PureComponent
- Shallow props comparison prevents re-render when props identities are stable

## Hooks Eager Bailout
- dispatchSetState computes eagerState and bails if Object.is(eagerState, currentState)

## Visual: Skipping Work
```
Parent (no change)
  C bailout
Child (skipped)
  C bailout
Grandchild (skipped)
```

## Debugging Strategies
- Log memoizedProps vs pendingProps
- Inspect lanes/childLanes intersection with renderLanes

## Exercises
1. Implement shallowEqual and integrate into a mini React.memo
2. Instrument a demo to show when bailoutOnAlreadyFinishedWork triggers

