# Chapter 17: Memory Management

## Prerequisites
- Chapters 2 (Fiber), 5 (Re-rendering)

## Knowledge Check (Before You Proceed)
- What are alternate fibers and why do they exist?
- When does React reuse vs create new fibers?

## How This Connects
Understanding Fiber lifecycle and reuse patterns helps avoid memory leaks and explains React's object allocation behavior under load.

## Overview
- Fiber node lifecycle (mount, update, unmount)
- Alternate linkage and reuse
- Effect lists and cleanup
- GC pressure and object pooling considerations

## Fiber Lifecycle
- Mount: createFiber, assign dom/stateNode for host/class fibers
- Update: reuse alternate when possible, update fields, track effects
- Unmount: add Deletion effect, commit removes DOM and runs cleanups

## Effect Lists
- Circular singly-linked list on function components' updateQueue
- destroy functions cleared on unmount (see Chapter 8)

## Visual: Current vs WIP
```
current <-> alternate (wip)
   ^         |
   |_________|

On commit: wip becomes current; previous current becomes alternate
```

## Debugging Strategies
- Inspect fibers in DevTools to confirm alternates
- Track retained closures in effects to avoid leaks

## Exercises
1. Build a demo that mounts/unmounts many components and profile memory
2. Add/remove effects and confirm cleanups free resources

