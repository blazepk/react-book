# Chapter 14: Error Boundaries

## Prerequisites
- Chapters 3 (Lifecycle), 6 (Reconciliation)

## Knowledge Check (Before You Proceed)
- What happens when a component throws during render?
- How does React propagate errors up the fiber tree?

## How This Connects
Error boundaries are specialized components that catch errors in their subtree and render a fallback UI without crashing the whole app.

## Overview
- Class component APIs: static getDerivedStateFromError, componentDidCatch
- Render-time error handling: throwException/handleError
- Locating nearest error boundary

## Code Excerpt: handleError

```javascript
function handleError(root, thrownValue) {
  do {
    let erroredWork = workInProgress;
    try {
      resetContextDependencies();
      resetHooksAfterThrow();
      ReactCurrentOwner.current = null;
      throwException(
        root,
        erroredWork.return,
        erroredWork,
        thrownValue,
        workInProgressRootRenderLanes,
      );
      completeUnitOfWork(erroredWork);
    } catch (nextThrown) {
      thrownValue = nextThrown;
      if (workInProgress === erroredWork && erroredWork !== null) {
        erroredWork = erroredWork.return;
        workInProgress = erroredWork;
      } else {
        erroredWork = workInProgress;
      }
      continue;
    }
    return;
  } while (true);
}
```

## Algorithm: Error Capture
1. A render error is thrown
2. handleError calls throwException to mark fibers and find boundary
3. The nearest boundary with error handling capabilities is selected
4. Boundary's state is updated to render fallback

## Boundary API
```javascript
class ErrorBoundary extends React.Component {
  state = { hasError: false };
  static getDerivedStateFromError(error) { return { hasError: true }; }
  componentDidCatch(error, info) { log(error, info); }
  render() { return this.state.hasError ? <Fallback/> : this.props.children; }
}
```

## Visual: Propagation
```
Leaf (throws)
  C bubble up
Parent
  C bubble up
ErrorBoundary (catches)
```

## Debugging Strategies
- Place breakpoints in handleError and throwException
- Verify nearest boundary selection by walking return pointers

## Exercises
1. Build a custom ErrorBoundary and log component stack
2. Simulate an error in a child and verify fallback rendering



## Flags and Unwinding Details
- On throw, nearest boundary is marked ShouldCapture during render
- During unwind, flag flips to DidCapture and a state update is queued to render fallback
- throwException() walks up via return pointers to find the boundary; completeUnitOfWork continues after marking

### Sketch
```javascript
try {
  render();
} catch (e) {
  throwException(root, workInProgress.return, workInProgress, e, renderLanes);
}
```

### Debugging
- Log flags on boundary fibers (ShouldCapture → DidCapture)
- Verify re-render path commits fallback and schedules retry if needed


## From the Source
- content/jser.dev/react/how-error-boundaries-work-internally-*.content.md
- content/jser.dev/react/throwexception-handleerror-flag-transitions-*.content.md
