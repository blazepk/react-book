# Chapter 11: Lanes and Priorities

## Prerequisites
- Completed Chapters 5	10
- Comfortable with bitmasks and bitwise operations

## Knowledge Check (Before You Proceed)
- What are lanes used for in React?
- How do lanes propagate through the fiber tree?

## How This Connects
Lanes give React a rich, bitmask-based priority system that enables concurrent features and granular scheduling.

## Overview
- Lane bitmasks and groups
- Marking updates with lanes
- Propagation from source fiber to root
- Rendering with renderLanes and skipping work

## Lane Bitmasks
- Each lane is a bit in a 31-bit mask
- Groups of lanes (SyncLane, DefaultLane, TransitionLanes, etc.)

## Code Excerpt: Mark Lane From Fiber to Root

```javascript
function markUpdateLaneFromFiberToRoot(sourceFiber, update, lane) {
  // mark source fiber
  sourceFiber.lanes = mergeLanes(sourceFiber.lanes, lane);
  const alt = sourceFiber.alternate;
  if (alt !== null) alt.lanes = mergeLanes(alt.lanes, lane);

  // bubble childLanes up to the root
  let parent = sourceFiber.return;
  while (parent !== null) {
    parent.childLanes = mergeLanes(parent.childLanes, lane);
    const parentAlt = parent.alternate;
    if (parentAlt !== null) parentAlt.childLanes = mergeLanes(parentAlt.childLanes, lane);
    parent = parent.return;
  }
}
```

## Rendering with Lanes
- workLoop picks work based on renderLanes
- isSubsetOfLanes(renderLanes, updateLane) determines if an update is processed now

## Skipping and Base Queues
- Updates whose lanes are not included are cloned into baseQueue for a later render
- See Chapter 7: updateReducer queue logic

## Visual: Lane Propagation
```
Leaf (setState) [lane 0x04]
  C childLanes += 0x04
Parent [childLanes = 0x04]
  C childLanes += 0x04
Root [pendingLanes = 0x04]
```

## Debugging Strategies
- Log fiber.lanes/childLanes during updates
- Track renderLanes in work loops to understand which work is being processed

## Performance Tips
- Use transitions to move non-urgent updates to transition lanes
- Avoid starving high-priority lanes by managing long renders (see Scheduler)

## Exercises
1. Instrument a demo app to print lanes through a state update
2. Build a toy lane model and verify skipping/processing with isSubsetOfLanes

