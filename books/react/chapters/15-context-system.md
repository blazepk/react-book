# Chapter 15: Context System

## Prerequisites
- Chapters 2 (Fiber), 6 (Reconciliation), 9 (Advanced Hooks)

## Knowledge Check (Before You Proceed)
- How are dependencies tracked on a Fiber?
- What triggers a re-render when a context value changes?

## How This Connects
Context provides a way to pass data through the component tree without prop drilling, powered by a stack and dependency tracking in the reconciler.

## Overview
- Context object and Provider/Consumer semantics
- Provider stack: pushProvider/popProvider
- Reading context: prepareToReadContext/readContext
- Propagation when values change

## Code Excerpt: Provider Mount
```javascript
function mountContextProvider(workInProgress, nextProps) {
  const context = workInProgress.type._context;
  pushProvider(workInProgress, context, nextProps.value);
}
```

## Code Excerpt: readContext
```javascript
function readContext(context, observedBits) {
  const item = { context, observedBits: observedBits ?? MAX_SIGNED_31_BIT_INT, next: null };
  if (lastContextDependency === null) {
    lastContextDependency = item;
    currentlyRenderingFiber.dependencies = { lanes: NoLanes, firstContext: item };
  } else {
    lastContextDependency = lastContextDependency.next = item;
  }
  return context._currentValue;
}
```

## Propagation
- On Provider update, React determines which consumers are affected
- Affected fibers receive lanes via childLanes marking

## Visual: Provider Stack
```
Provider A (value a1)
  \_ Provider B (value b1)
      \_ Consumer (reads A, B)

pushProvider(A) -> pushProvider(B) -> readContext(A/B)
```

## Debugging Strategies
- Log currentlyRenderingFiber.dependencies during reads
- Inspect provider values and ensure correct nesting

## Exercises
1. Implement a minimal Provider/Consumer stack and read logic
2. Split a large global context into narrower ones and measure updates

