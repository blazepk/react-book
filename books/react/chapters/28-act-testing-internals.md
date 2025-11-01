# Chapter 28: act() Testing Internals

## Prerequisites
- Familiarity with React Testing Library/Jest

## Knowledge Check
- What does act() wait for?

## How This Connects
act() flushes updates and effects so tests can assert on the "settled" UI. Internally it queues callbacks and ensures work/flush ordering reaches a consistent point before returning.

## Internals Overview
- Internal act queue
- Scheduling callbacks for flush
- Flushing microtasks/macrotasks until no more work is pending

## Sketch
```javascript
// Conceptual
act(() => {
  // enqueue state updates and effects
});
// Internally: drain queues until work and passive effects are flushed
```

## Debugging Strategies
- Avoid mixing act() with arbitrary timers without advancing them
- Wrap async interactions in async act(() => { ... })

## Exercises
1) Implement a mini act() that flushes microtasks and a passive-effects queue.



## From the Source
- content/jser.dev/react/how-react-act-works-internally-*.content.md
- content/jser.dev/react/how-tests-flush-effects-and-microtasks-*.content.md
