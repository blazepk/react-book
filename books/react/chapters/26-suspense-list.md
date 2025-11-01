# Chapter 26: SuspenseList Internals

## Prerequisites
- Chapter 13 (Suspense)
- Chapter 10 (Scheduler)

## Knowledge Check
- Why does SuspenseList perform two passes?

## How This Connects
SuspenseList coordinates multiple Suspense boundaries, ensuring consistent reveal order with sibling communication via SuspenseContext.

## Internals Overview
- shouldRemainOnFallback()
- SuspenseContext push/pop
- updateSuspenseListComponent()
- Two-pass strategy and completeWork magic

## Algorithm Sketch
1) First pass: inspect children boundaries, decide reveal policies
2) Second pass: apply chosen fallbacks/primary

## Visual
```
<SuspenseList revealOrder="forwards">
  <Suspense/>
  <Suspense/>
</SuspenseList>

pass1: collect -> pass2: reveal in order
```

### Traversal Diagram
```
Pass 1 (collect):
Parent
├─ Suspense A  (pending?) -> fallback?
└─ Suspense B  (pending?) -> fallback?

Pass 2 (reveal by policy):
forwards: A then B
backwards: B then A
together: both when ready
```

### Reveal Policies
- forwards | backwards | together
- tail: collapsed | hidden (how to treat not-yet-ready items)

## From the Source
- content/jser.dev/react/how-suspense-list-works-internally-*.content.md


## Debugging Strategies
- Log SuspenseContext values across siblings
- Inspect completeWork decisions for fallback vs primary

## Exercises
1) Build a SuspenseList demo and trace pass1/pass2 decisions with logs.

