# Chapter 12: Concurrent Features

## Prerequisites
- Chapters 10 (Scheduler) and 11 (Lanes)

## Knowledge Check (Before You Proceed)
- How does React yield during rendering?
- What is a transition update?

## How This Connects
Concurrent features are the user-facing manifestation of lanes + scheduler. They allow non-urgent updates to defer without blocking urgent work.

## Overview
- useTransition: mark updates as non-urgent
- useDeferredValue: defer rendering of a derived value
- Start/stop signals and lane entanglement

## useTransition

### API
```javascript
const [isPending, startTransition] = useTransition();
```

### Behavior
- Updates inside startTransition run at transition lanes
- React may keep previous UI while rendering new state

### Internal Notes
- entangleTransitionUpdate(root, queue, lane) ties updates to a transition
- Pending state driven by whether transition lanes are pending on root

## useDeferredValue

### API
```javascript
const deferred = useDeferredValue(value);
```

### Behavior
- Returns either the current value or a previously rendered value
- Defers updates to new value until higher-priority work completes

## Visual: Transition Timeline
```
Time --->
User types (urgent update)  | paint | startTransition(...) (non-urgent) -> render in background -> commit
```

## Debugging Strategies
- Inspect pending lanes on the root to see if a transition is active
- Track isPending to show loading indicators for transitions

## Performance Tips
- Wrap expensive state updates in startTransition
- Defer derived heavy computations with useDeferredValue

## Exercises
1. Build a list filter that uses startTransition to keep input responsive
2. Use useDeferredValue to defer rendering an expensive list while typing



## Transitions Internals: requestUpdateLane and Entanglement

- Updates inside startTransition request lanes via internal requestUpdateLane()
- entangleTransitionUpdate(root, queue, lane) ties related updates so they complete consistently
- Root pending lanes reflect active transitions; isPending derives from them

### Sketch
```javascript
startTransition(fn) {
  const lane = requestUpdateLane(TransitionLane);
  currentTransitionLanes = mergeLanes(currentTransitionLanes, lane);
  try { fn(); } finally { /* mark transition pending on root */ }
}
```

### Debugging
- Log root.pendingLanes and root.suspendedLanes to understand whether transitions are pending
- Verify that urgent lanes preempt transition lanes (see Scheduler + Lanes)


## From the Source
- content/jser.dev/react/how-transitions-work-internally-*.content.md
- content/jser.dev/react/how-lanes-and-priorities-work-internally-*.content.md
- content/jser.dev/react/how-react-scheduler-works-internally-*.content.md
