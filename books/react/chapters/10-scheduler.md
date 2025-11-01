# Chapter 10: React Scheduler

## Prerequisites
- Completed Chapters 1–6 (Fiber, reconciliation)
- Familiar with event loop, microtasks vs macrotasks

## Knowledge Check (Before You Proceed)
- What is time slicing and why does React need it?
- How does shouldYield() influence the render loop?

## How This Connects
Scheduler determines when work runs. The reconciler (Chapter 6) decides what to do; the scheduler decides when.

## Overview
- Priority levels and task queues
- Scheduling entry points (scheduleCallback)
- Host callbacks and the work loop
- Yielding to the browser

## Priority and Tasks
- Tasks are enqueued with priority; deadlines inform yielding
- Integration with platform APIs (MessageChannel/ setImmediate/ setTimeout)

## Code Excerpt: scheduleCallback

```javascript
export function scheduleCallback(priorityLevel, callback, options) {
  const currentTime = getCurrentTime();
  const startTime = currentTime;
  const timeout = priorityTimeouts[priorityLevel];
  const expirationTime = startTime + timeout;

  const newTask = {
    id: taskIdCounter++,
    callback,
    priorityLevel,
    startTime,
    expirationTime,
    next: null,
    prev: null,
  };

  insertTaskIntoQueue(newTask);
  requestHostCallback(workLoop);
  return newTask;
}
```

## Code Excerpt: Host Callback and Work Loop

```javascript
function requestHostCallback(callback) {
  if (!isHostCallbackScheduled) {
    isHostCallbackScheduled = true;
    schedulePerformWorkUntilDeadline(callback);
  }
}

function schedulePerformWorkUntilDeadline(cb) {
  port.postMessage(null); // MessageChannel
  scheduledHostCallback = cb;
}

function performWorkUntilDeadline() {
  const currentTime = getCurrentTime();
  let hasTimeRemaining = true;
  try {
    if (scheduledHostCallback !== null) {
      const hasMoreWork = scheduledHostCallback(hasTimeRemaining, currentTime);
      if (!hasMoreWork) isHostCallbackScheduled = false;
    }
  } finally {
    if (isHostCallbackScheduled) schedulePerformWorkUntilDeadline(scheduledHostCallback);
  }
}
```

## Code Excerpt: shouldYield

```javascript
function shouldYieldToHost() {
  const timeElapsed = getCurrentTime() - startTime;
  return timeElapsed >= frameLength || navigator.scheduling?.isInputPending?.();
}
```

## Algorithm: Putting It Together
1. scheduleCallback enqueues a task with priority/expiration
2. requestHostCallback arranges a macrotask tick
3. performWorkUntilDeadline invokes the work loop until shouldYieldToHost()
4. If more work remains, reschedule next tick

## Visual: Time Slicing
```
Frame 1: [work..............] yield
Frame 2: [resume work.......] yield
Frame 3: [finish work]
```

## Debugging Strategies
- Log priorityLevel and expirationTime for tasks
- Breakpoints in performWorkUntilDeadline
- Verify shouldYieldToHost returns true periodically under heavy work

## Performance Tips
- Use transitions (Chapter 12) for non-urgent updates
- Keep long-running tasks chunked to allow yielding

## Exercises
1. Implement a tiny scheduler using MessageChannel and a task queue
2. Visualize yielding by logging timestamps within a long render

