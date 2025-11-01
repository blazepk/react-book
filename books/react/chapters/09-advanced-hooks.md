# Chapter 9: Advanced Hooks

## Prerequisites
- Completed Chapters 1–8 (Fiber, lifecycle, reconciliation, useState/useEffect)
- Comfortable with closures and immutability in JavaScript

## Knowledge Check (Before You Proceed)
- Can you explain why hooks must be called in the same order on every render?
- What is the difference between memoizedProps and pendingProps on a Fiber?

## How This Connects
Advanced hooks build directly on the Fiber + Hooks runtime you’ve learned:
- Context reads/writes integrate with the render phase
- Reducers reuse the same queue mechanics as useState
- Memoization APIs are advisory signals to reconciliation

## Overview
- useContext: reading context values from the fiber stack
- useReducer: reducer-based state with the same queue model as useState
- useMemo/useCallback: memoization hints based on dependency lists
- Custom hooks: composition of the primitives above

## useContext Internals

### Data Structures and Functions
- Context object
- Provider/Consumer fibers
- Stack operations: pushProvider(), popProvider()
- Read helpers: prepareToReadContext(), readContext()

### Key Call Flow
- During beginWork on a Provider, React pushes the value
- Descendants calling useContext read from the stack
- On updates, React propagates context changes via propagation utilities

### Code Excerpt (readContext)

```javascript
function readContext(context, observedBits) {
  const value = context._currentValue;
  // Track dependencies for propagation
  const contextItem = {
    context,
    observedBits: observedBits === undefined ? MAX_SIGNED_31_BIT_INT : observedBits,
    next: null,
  };
  if (lastContextDependency === null) {
    lastContextDependency = contextItem;
    currentlyRenderingFiber.dependencies = {
      lanes: NoLanes,
      firstContext: contextItem,
    };
  } else {
    lastContextDependency = lastContextDependency.next = contextItem;
  }
  return value;
}
```

### Implementation Notes
- Context dependencies are stored on the fiber to know which updates affect it
- Context change propagation sets childLanes so affected subtrees re-render

## useReducer Internals

### Relationship to useState
- useReducer uses the same update queue mechanics as useState
- The only difference is the reducer function applied to actions

### Code Excerpt (updateReducer)

```javascript
function updateReducer(reducer, initialArg, init) {
  const hook = updateWorkInProgressHook();
  const queue = hook.queue;
  queue.lastRenderedReducer = reducer;

  // Merge pending updates into base queue
  // ... (see Chapter 7 for full queue processing)

  // Apply updates by reducer(newState, action)
  // ...

  hook.memoizedState = newState;
  queue.lastRenderedState = newState;
  return [hook.memoizedState, queue.dispatch];
}
```

### Algorithmic Breakdown
1. Merge pending updates into a circular base queue
2. Iterate the queue and apply reducer to compute next state
3. Track skipped updates when priority (lanes) doesn’t match renderLanes
4. Update memoized state and queue’s lastRenderedState

## useMemo and useCallback

### Purpose
- Hint to React that an expensive computation or function identity can be reused
- Not a guarantee; correctness must not rely on memoization

### Comparison Logic
- Dependencies compared with Object.is semantics (see Chapter 8)

### Implementation Sketch
- Similar to effects: store previous deps and value
- If deps unchanged, return previous; else recompute and store

## Custom Hooks
- Functions that call other hooks to encapsulate behavior
- Must follow Rules of Hooks
- Debug by inspecting call stacks and verifying consistent call order

## Visual: Context Propagation
```
Provider(Fiber)
  ├─ Child A (uses useContext)
  └─ Child B

On provider value change:
- Mark provider fiber
- Propagate lanes to descendants
- Re-render fibers whose dependencies include the context
```

## Debugging Strategies
- Set breakpoints in readContext/prepareToReadContext
- Inspect fiber.dependencies to confirm context tracking
- Verify reducer identity stability to avoid stale lastRenderedReducer

## Performance Tips
- Keep context granularity small to minimize invalidations
- Prefer colocated providers for tighter update surfaces
- Memoize expensive selectors with useMemo under stable deps

## Exercises
1. Implement a tiny Context system with push/pop provider and readContext
2. Build useReducer using the queue from Chapter 7 and verify equivalence to useState
3. Measure re-renders before/after splitting a large context into multiple smaller ones

