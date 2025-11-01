# Chapter 5: Re-rendering and Updates

## Learning Objectives

By the end of this chapter, you will understand:
- How React handles state updates and re-renders
- The role of lanes and childLanes in tracking work
- How React reuses existing Fibers during updates
- The bailout mechanism and when React skips re-rendering
- How reconciliation differs between initial mount and updates
- The commit phase optimizations for updates

## Overview of Re-rendering

Re-rendering is React's process of updating an existing component tree in response to state changes, prop updates, or other triggers. Unlike initial mount, re-rendering must efficiently determine what has changed and minimize the work required to update the UI.

The key challenges React solves during re-rendering:

1. **Efficient Change Detection**: Determine what actually needs to update
2. **Fiber Reuse**: Reuse existing Fiber nodes when possible
3. **Bailout Optimization**: Skip unnecessary work when components haven't changed
4. **Minimal DOM Updates**: Only modify the DOM where necessary

## Phase 1: Trigger - State Updates and Scheduling

### State Update Triggers

Re-renders are most commonly triggered by state updates:

```javascript
function Counter() {
  const [count, setCount] = useState(0);
  
  const handleClick = () => {
    setCount(count + 1); // This triggers a re-render
  };
  
  return <button onClick={handleClick}>{count}</button>;
}
```

When `setCount` is called, React goes through the following process:

#### 1. **State Update Processing**
```javascript
// In useState implementation
function dispatchSetState(fiber, queue, action) {
  const lane = requestUpdateLane(fiber);
  
  const update = {
    lane,
    action,
    hasEagerState: false,
    eagerState: null,
    next: null,
  };
  
  // Add update to the queue
  enqueueUpdate(fiber, update, lane);
  
  // Schedule the work
  const root = scheduleUpdateOnFiber(fiber, lane);
  if (root !== null) {
    entangleTransitions(root, fiber, lane);
  }
}
```

#### 2. **Lane Assignment and Propagation**

React uses lanes to track what work needs to be done and at what priority:

```javascript
// Lane assignment based on event type
function requestUpdateLane(fiber: Fiber): Lane {
  const mode = fiber.mode;
  if ((mode & ConcurrentMode) === NoMode) {
    return SyncLane;
  }
  
  // Get current event priority
  const eventLane = getCurrentEventPriority();
  return eventLane;
}
```

**Lane Propagation**: When a state update occurs, React marks the path from the updated component to the root with appropriate lanes:

```
Root Fiber (childLanes: SyncLane)
├── App Fiber (childLanes: SyncLane)
├── Counter Fiber (lanes: SyncLane) ← State update here
└── button Fiber (no lanes)
```

This lane propagation tells React exactly which parts of the tree need attention during the next render.

### Event Priority and Lane Mapping

Different types of events get different priorities:

```javascript
// Event priorities
export const DiscreteEventPriority: EventPriority = SyncLane;        // Click, keydown
export const ContinuousEventPriority: EventPriority = InputContinuousLane; // Drag, scroll
export const DefaultEventPriority: EventPriority = DefaultLane;      // Network events
export const IdleEventPriority: EventPriority = IdleLane;           // Background work
```

This prioritization ensures that user interactions (clicks, typing) are processed before less urgent updates (data fetching, analytics).

## Phase 2: Schedule - Work Prioritization

The scheduling phase for re-renders is similar to initial mount, but with important differences:

### Priority-Based Scheduling

```javascript
function ensureRootIsScheduled(root: FiberRoot, currentTime: number) {
  const existingCallbackNode = root.callbackNode;
  
  // Determine the next lanes to work on
  const nextLanes = getNextLanes(root, workInProgressRootRenderLanes);
  
  if (nextLanes === NoLanes) {
    // No work to do
    if (existingCallbackNode !== null) {
      cancelCallback(existingCallbackNode);
    }
    return;
  }
  
  const newCallbackPriority = getHighestPriorityLane(nextLanes);
  const existingCallbackPriority = root.callbackPriority;
  
  // If priority hasn't changed, don't schedule new work
  if (existingCallbackPriority === newCallbackPriority) {
    return;
  }
  
  // Cancel existing work and schedule new work
  if (existingCallbackNode != null) {
    cancelCallback(existingCallbackNode);
  }
  
  // Schedule the new work
  scheduleCallback(newCallbackPriority, performConcurrentWorkOnRoot.bind(null, root));
}
```

### Concurrent vs Synchronous Rendering

Unlike initial mount, re-renders can often use concurrent rendering:

```javascript
function performConcurrentWorkOnRoot(root, didTimeout) {
  const lanes = getNextLanes(root, workInProgressRootRenderLanes);
  
  const shouldTimeSlice = 
    !includesBlockingLane(root, lanes) &&     // Not urgent work
    !includesExpiredLane(root, lanes) &&      // Not expired work
    !didTimeout;                              // Not timed out
  
  let exitStatus = shouldTimeSlice
    ? renderRootConcurrent(root, lanes)       // Interruptible
    : renderRootSync(root, lanes);            // Synchronous
}
```

## Phase 3: Render - Efficient Tree Updates

### Fiber Reuse Strategy

During re-renders, React tries to reuse existing Fiber nodes rather than creating new ones:

```javascript
function createWorkInProgress(current: Fiber, pendingProps: any): Fiber {
  let workInProgress = current.alternate;
  
  if (workInProgress === null) {
    // Create new work-in-progress fiber
    workInProgress = createFiber(current.tag, pendingProps, current.key, current.mode);
    workInProgress.elementType = current.elementType;
    workInProgress.type = current.type;
    workInProgress.stateNode = current.stateNode;
    
    // Connect the fibers
    workInProgress.alternate = current;
    current.alternate = workInProgress;
  } else {
    // Reuse existing work-in-progress fiber
    workInProgress.pendingProps = pendingProps;
    workInProgress.type = current.type;
    
    // Reset effect flags
    workInProgress.flags = NoFlags;
    workInProgress.subtreeFlags = NoFlags;
    workInProgress.deletions = null;
  }
  
  // Copy other properties
  workInProgress.child = current.child;
  workInProgress.memoizedProps = current.memoizedProps;
  workInProgress.memoizedState = current.memoizedState;
  workInProgress.updateQueue = current.updateQueue;
  
  return workInProgress;
}
```

### The Update Branch in `beginWork()`

When processing a Fiber during re-render, React follows the "update" branch:

```javascript
function beginWork(
  current: Fiber | null,
  workInProgress: Fiber,
  renderLanes: Lanes,
): Fiber | null {
  if (current !== null) {
    const oldProps = current.memoizedProps;
    const newProps = workInProgress.pendingProps;
    
    if (
      oldProps !== newProps ||
      hasLegacyContextChanged() ||
      (workInProgress.type !== current.type)
    ) {
      // Props or type changed, need to re-render
      didReceiveUpdate = true;
    } else {
      // Props haven't changed, check for scheduled work
      const hasScheduledUpdateOrContext = checkScheduledUpdateOrContext(
        current,
        renderLanes,
      );
      
      if (!hasScheduledUpdateOrContext) {
        // No updates needed, try to bailout
        didReceiveUpdate = false;
        return attemptEarlyBailoutIfNoScheduledUpdate(
          current,
          workInProgress,
          renderLanes,
        );
      }
    }
  }
  
  // Clear lanes that were processed
  workInProgress.lanes = NoLanes;
  
  // Process the component based on its type
  switch (workInProgress.tag) {
    case FunctionComponent:
      return updateFunctionComponent(current, workInProgress, renderLanes);
    case ClassComponent:
      return updateClassComponent(current, workInProgress, renderLanes);
    case HostComponent:
      return updateHostComponent(current, workInProgress, renderLanes);
    // ... other component types
  }
}
```

### Bailout Mechanism

One of React's most important optimizations is the bailout mechanism, which skips unnecessary work:

#### Conditions for Bailout

React can bailout (skip re-rendering) when:

1. **Props haven't changed**: `oldProps === newProps`
2. **No scheduled updates**: Component has no pending state updates
3. **No context changes**: Context values haven't changed
4. **Type hasn't changed**: Component type is the same

#### Early Bailout Process

```javascript
function attemptEarlyBailoutIfNoScheduledUpdate(
  current: Fiber,
  workInProgress: Fiber,
  renderLanes: Lanes,
) {
  // Perform necessary bookkeeping for this fiber type
  switch (workInProgress.tag) {
    case HostRoot:
      pushHostRootContext(workInProgress);
      break;
    case HostComponent:
      pushHostContext(workInProgress);
      break;
    // ... other cases
  }
  
  return bailoutOnAlreadyFinishedWork(current, workInProgress, renderLanes);
}

function bailoutOnAlreadyFinishedWork(
  current: Fiber | null,
  workInProgress: Fiber,
  renderLanes: Lanes,
): Fiber | null {
  // Check if children have any pending work
  if (!includesSomeLane(renderLanes, workInProgress.childLanes)) {
    // No work in subtree, skip entirely
    return null;
  }
  
  // This fiber doesn't need work, but children do
  // Clone child fibers and continue
  cloneChildFibers(current, workInProgress);
  return workInProgress.child;
}
```

#### Child Fiber Cloning

When a component bails out but its children need updates, React clones the child fibers:

```javascript
function cloneChildFibers(current: Fiber | null, workInProgress: Fiber): void {
  if (workInProgress.child === null) {
    return;
  }
  
  let currentChild = workInProgress.child;
  let newChild = createWorkInProgress(currentChild, currentChild.pendingProps);
  
  workInProgress.child = newChild;
  newChild.return = workInProgress;
  
  // Clone all siblings
  while (currentChild.sibling !== null) {
    currentChild = currentChild.sibling;
    newChild = newChild.sibling = createWorkInProgress(
      currentChild,
      currentChild.pendingProps,
    );
    newChild.return = workInProgress;
  }
  
  newChild.sibling = null;
}
```

### Props Comparison: memoizedProps vs pendingProps

React uses two sets of props to determine if a component needs to re-render:

- **`memoizedProps`**: Props from the last completed render
- **`pendingProps`**: New props for the current render

```javascript
function updateFunctionComponent(
  current: Fiber | null,
  workInProgress: Fiber,
  renderLanes: Lanes,
) {
  const nextProps = workInProgress.pendingProps;
  
  if (current !== null && !didReceiveUpdate) {
    // Props haven't changed and no updates scheduled
    // Try to reuse the existing result
    const prevProps = current.memoizedProps;
    if (prevProps === nextProps) {
      return bailoutOnAlreadyFinishedWork(current, workInProgress, renderLanes);
    }
  }
  
  // Re-render the component
  const nextChildren = renderWithHooks(
    current,
    workInProgress,
    Component,
    nextProps,
    context,
    renderLanes,
  );
  
  // Reconcile children
  reconcileChildren(current, workInProgress, nextChildren, renderLanes);
  return workInProgress.child;
}
```

### Reconciliation During Updates

Reconciliation during updates is more complex than initial mount because React must compare new elements with existing Fibers:

```javascript
function reconcileChildren(
  current: Fiber | null,
  workInProgress: Fiber,
  nextChildren: any,
  renderLanes: Lanes,
) {
  if (current === null) {
    // Initial mount
    workInProgress.child = mountChildFibers(
      workInProgress,
      null,
      nextChildren,
      renderLanes,
    );
  } else {
    // Update - reconcile with existing children
    workInProgress.child = reconcileChildFibers(
      workInProgress,
      current.child,
      nextChildren,
      renderLanes,
    );
  }
}
```

The `reconcileChildFibers` function handles:
- **Element type changes**: Replace the entire subtree
- **Key-based reconciliation**: Reorder, insert, or delete elements
- **Props updates**: Update existing elements with new props
- **Text content changes**: Update text nodes

## Phase 4: Commit - Applying Updates

### Optimized DOM Updates

During the commit phase of re-renders, React only applies the minimal set of DOM changes:

#### Mutation Effects

```javascript
function commitMutationEffects(
  root: FiberRoot,
  finishedWork: Fiber,
  committedLanes: Lanes,
) {
  commitMutationEffectsOnFiber(finishedWork, root, committedLanes);
}

function commitMutationEffectsOnFiber(
  finishedWork: Fiber,
  root: FiberRoot,
  lanes: Lanes,
) {
  const flags = finishedWork.flags;
  
  if (flags & ContentReset) {
    commitResetTextContent(finishedWork);
  }
  
  if (flags & Ref) {
    const current = finishedWork.alternate;
    if (current !== null) {
      commitDetachRef(current);
    }
  }
  
  // Process primary effects
  const primaryFlags = flags & (Placement | Update | Deletion | Hydrating);
  switch (primaryFlags) {
    case Placement:
      commitPlacement(finishedWork);
      finishedWork.flags &= ~Placement;
      break;
    case Update:
      commitWork(finishedWork.alternate, finishedWork);
      break;
    case Deletion:
      commitDeletion(root, finishedWork.alternate, finishedWork);
      break;
    // ... other cases
  }
}
```

#### Update Optimization

For updates, React only modifies the specific DOM properties that changed:

```javascript
function commitWork(current: Fiber | null, finishedWork: Fiber): void {
  switch (finishedWork.tag) {
    case HostComponent: {
      const instance = finishedWork.stateNode;
      if (instance != null) {
        const newProps = finishedWork.memoizedProps;
        const oldProps = current !== null ? current.memoizedProps : newProps;
        const type = finishedWork.type;
        
        // Calculate the diff and update only changed properties
        const updatePayload = finishedWork.updateQueue;
        finishedWork.updateQueue = null;
        
        if (updatePayload !== null) {
          commitUpdate(instance, updatePayload, type, oldProps, newProps);
        }
      }
      return;
    }
    case HostText: {
      const textInstance = finishedWork.stateNode;
      const newText = finishedWork.memoizedProps;
      const oldText = current !== null ? current.memoizedProps : newText;
      
      if (newText !== oldText) {
        commitTextUpdate(textInstance, oldText, newText);
      }
      return;
    }
  }
}
```

## Key Takeaways

1. **Lane-based tracking**: React uses lanes and childLanes to efficiently track what needs updating
2. **Fiber reuse**: Existing Fibers are reused when possible to minimize allocation
3. **Bailout optimization**: React skips unnecessary work when components haven't changed
4. **Props comparison**: React compares memoizedProps vs pendingProps to determine updates
5. **Minimal DOM updates**: Only changed DOM properties are updated during commit
6. **Priority-based scheduling**: Different types of updates get different priorities

## What's Next

Now that you understand how React handles updates efficiently, we'll dive deep into the reconciliation algorithm. This will show you exactly how React compares new elements with existing Fibers, how the diffing algorithm works, and how React handles complex scenarios like list reordering and key-based reconciliation.

Understanding reconciliation is crucial for writing performant React applications and understanding why certain patterns (like stable keys) are important for optimal performance.

---

**Chapter Navigation**
- **Previous**: [Chapter 4: Initial Mount Process](04-initial-mount.md)
- **Next**: [Chapter 6: Reconciliation Algorithm](06-reconciliation.md)
