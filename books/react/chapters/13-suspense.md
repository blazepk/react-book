# Chapter 13: Suspense and Lazy Loading

## Learning Objectives

By the end of this chapter, you will understand:
- How Suspense works internally in React
- The promise-throwing mechanism for data fetching
- How Suspense boundaries catch and handle promises
- The relationship between Suspense and concurrent rendering
- Offscreen rendering and component hiding/showing
- How to implement data fetching with Suspense

## Introduction to Suspense

Suspense is React's declarative way to handle asynchronous operations like data fetching and code splitting. It allows components to "suspend" rendering while waiting for some asynchronous operation to complete, showing a fallback UI in the meantime.

```javascript
function App() {
  return (
    <Suspense fallback={<Loading />}>
      <UserProfile userId="123" />
    </Suspense>
  );
}

function UserProfile({ userId }) {
  const user = fetchUser(userId); // This might throw a promise
  return <div>{user.name}</div>;
}
```

When `fetchUser` is still loading, it throws a promise. Suspense catches this promise and shows the fallback until the promise resolves.

## The Promise-Throwing Pattern

Suspense works by catching thrown promises during rendering:

```javascript
// Simplified data fetching with Suspense
function fetchUser(userId) {
  if (cache.has(userId)) {
    return cache.get(userId);
  }
  
  if (pendingRequests.has(userId)) {
    throw pendingRequests.get(userId); // Throw the promise
  }
  
  const promise = api.getUser(userId).then(user => {
    cache.set(userId, user);
    pendingRequests.delete(userId);
    // Trigger re-render when promise resolves
    scheduleUpdate();
    return user;
  });
  
  pendingRequests.set(userId, promise);
  throw promise; // Suspend rendering
}
```

### Key Concepts:

1. **Throw promises, not errors**: Components throw promises to indicate they're waiting
2. **Cache results**: Once data is available, return it directly
3. **Trigger updates**: When promises resolve, schedule a re-render

## Suspense Component Implementation

### Suspense Fiber Structure

Suspense components have special handling in the Fiber tree:

```javascript
// Suspense component creates two child branches
function updateSuspenseComponent(
  current: Fiber | null,
  workInProgress: Fiber,
  renderLanes: Lanes,
) {
  const nextProps = workInProgress.pendingProps;
  const suspenseContext = suspenseStackCursor.current;
  
  let showFallback = false;
  const didSuspend = (workInProgress.flags & DidCapture) !== NoFlags;
  
  if (didSuspend || shouldRemainOnFallback(suspenseContext, current)) {
    showFallback = true;
    workInProgress.flags &= ~DidCapture;
  }
  
  if (showFallback) {
    // Show fallback UI
    return mountSuspenseFallbackChildren(
      workInProgress,
      nextProps.children,
      nextProps.fallback,
      renderLanes,
    );
  } else {
    // Show primary content
    return mountSuspensePrimaryChildren(
      workInProgress,
      nextProps.children,
      renderLanes,
    );
  }
}
```

### Primary vs Fallback Children

Suspense manages two sets of children:

#### Primary Children (Normal Content)
```javascript
function mountSuspensePrimaryChildren(
  workInProgress: Fiber,
  primaryChildren: any,
  renderLanes: Lanes,
) {
  const mode = workInProgress.mode;
  const primaryChildProps: OffscreenProps = {
    mode: 'visible',
    children: primaryChildren,
  };
  
  const primaryChildFragment = createFiberFromOffscreen(
    primaryChildProps,
    mode,
    renderLanes,
    null,
  );
  
  primaryChildFragment.return = workInProgress;
  workInProgress.child = primaryChildFragment;
  return primaryChildFragment;
}
```

#### Fallback Children (Loading UI)
```javascript
function mountSuspenseFallbackChildren(
  workInProgress: Fiber,
  primaryChildren: any,
  fallbackChildren: any,
  renderLanes: Lanes,
) {
  const mode = workInProgress.mode;
  const progressedPrimaryFragment = workInProgress.child;
  
  const primaryChildProps: OffscreenProps = {
    mode: 'hidden', // Hide primary content
    children: primaryChildren,
  };
  
  let primaryChildFragment;
  if ((mode & ConcurrentMode) === NoMode && progressedPrimaryFragment !== null) {
    // Legacy mode - reuse existing fragment
    primaryChildFragment = progressedPrimaryFragment;
    primaryChildFragment.childLanes = NoLanes;
    primaryChildFragment.pendingProps = primaryChildProps;
  } else {
    // Concurrent mode - create new fragment
    primaryChildFragment = createFiberFromOffscreen(
      primaryChildProps,
      mode,
      NoLanes,
      null,
    );
  }
  
  const fallbackChildFragment = createFiberFromFragment(
    fallbackChildren,
    mode,
    renderLanes,
    null,
  );
  
  primaryChildFragment.return = workInProgress;
  fallbackChildFragment.return = workInProgress;
  primaryChildFragment.sibling = fallbackChildFragment;
  workInProgress.child = primaryChildFragment;
  
  return fallbackChildFragment;
}
```

## Promise Catching and Error Handling

When a component throws a promise, React's error handling system catches it:

### Error Handling Flow

```javascript
function handleError(root: FiberRoot, thrownValue: any): void {
  do {
    let erroredWork = workInProgress;
    try {
      // Reset state after error
      resetContextDependencies();
      resetHooksAfterThrow();
      ReactCurrentOwner.current = null;
      
      // Handle the thrown value
      throwException(
        root,
        erroredWork.return,
        erroredWork,
        thrownValue,
        workInProgressRootRenderLanes
      );
      
      completeUnitOfWork(erroredWork);
    } catch (yetAnotherThrownValue) {
      // Handle nested errors
      thrownValue = yetAnotherThrownValue;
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

### Promise Detection and Handling

```javascript
function throwException(
  root: FiberRoot,
  returnFiber: Fiber,
  sourceFiber: Fiber,
  value: any,
  rootRenderLanes: Lanes,
) {
  // Mark the source fiber as incomplete
  sourceFiber.flags |= Incomplete;
  
  if (
    value !== null &&
    typeof value === 'object' &&
    typeof value.then === 'function'
  ) {
    // This is a promise (thenable) - component suspended
    const wakeable: Wakeable = value;
    
    // Find the nearest Suspense boundary
    const suspenseBoundary = getNearestSuspenseBoundaryToCapture(returnFiber);
    
    if (suspenseBoundary !== null) {
      // Mark Suspense boundary to capture this suspension
      suspenseBoundary.flags |= ShouldCapture;
      
      // Attach promise listeners
      const wakeables: Set<Wakeable> = suspenseBoundary.updateQueue;
      if (wakeables === null) {
        suspenseBoundary.updateQueue = new Set([wakeable]);
      } else {
        wakeables.add(wakeable);
      }
      
      // Attach ping listener to promise
      attachPingListener(root, wakeable, rootRenderLanes);
    } else {
      // No Suspense boundary found - this is an error
      throw new Error('A component suspended while rendering, but no fallback UI was specified.');
    }
  } else {
    // Regular error - not a promise
    // Handle with error boundaries
  }
}
```

### Promise Resolution and Updates

When a promise resolves, React schedules an update:

```javascript
function attachPingListener(
  root: FiberRoot,
  wakeable: Wakeable,
  lanes: Lanes,
) {
  let pingCache = root.pingCache;
  let threadIDs;
  
  if (pingCache === null) {
    pingCache = root.pingCache = new WeakMap();
    threadIDs = new Set();
    pingCache.set(wakeable, threadIDs);
  } else {
    threadIDs = pingCache.get(wakeable);
    if (threadIDs === undefined) {
      threadIDs = new Set();
      pingCache.set(wakeable, threadIDs);
    }
  }
  
  if (!threadIDs.has(lanes)) {
    threadIDs.add(lanes);
    
    const ping = pingSuspendedRoot.bind(null, root, wakeable, lanes);
    wakeable.then(ping, ping);
  }
}

function pingSuspendedRoot(
  root: FiberRoot,
  wakeable: Wakeable,
  pingedLanes: Lanes,
) {
  const pingCache = root.pingCache;
  if (pingCache !== null) {
    // Remove from ping cache since promise resolved
    pingCache.delete(wakeable);
  }
  
  // Schedule update to retry suspended work
  markRootPinged(root, pingedLanes);
  
  if (
    workInProgressRoot === root &&
    isSubsetOfLanes(workInProgressRootRenderLanes, pingedLanes)
  ) {
    // Currently rendering this root - interrupt and restart
    if (workInProgressRootExitStatus === RootSuspendedWithDelay) {
      markRootSuspended(root, workInProgressRootRenderLanes);
    }
  }
  
  ensureRootIsScheduled(root, eventTime);
}
```

## Offscreen Components and Visibility

Suspense uses Offscreen components to manage content visibility:

### Offscreen Component Types

```javascript
type OffscreenProps = {
  mode: 'hidden' | 'visible',
  children: ReactNodeList,
};

function updateOffscreenComponent(
  current: Fiber | null,
  workInProgress: Fiber,
  renderLanes: Lanes,
) {
  const nextProps: OffscreenProps = workInProgress.pendingProps;
  const nextChildren = nextProps.children;
  
  const prevState: OffscreenState | null = 
    current !== null ? current.memoizedState : null;
  
  if (nextProps.mode === 'hidden') {
    // Content should be hidden
    if ((workInProgress.mode & ConcurrentMode) === NoMode) {
      // Legacy mode - render normally but mark as hidden
      const nextState: OffscreenState = {
        baseLanes: NoLanes,
        cachePool: null,
        transitions: null,
      };
      workInProgress.memoizedState = nextState;
      pushRenderLanes(workInProgress, renderLanes);
    } else {
      // Concurrent mode - skip rendering if not included in render lanes
      if (!includesSomeLane(renderLanes, OffscreenLane)) {
        // Skip this subtree
        const nextState: OffscreenState = {
          baseLanes: mergeLanes(prevState?.baseLanes || NoLanes, renderLanes),
          cachePool: null,
          transitions: null,
        };
        workInProgress.memoizedState = nextState;
        return null;
      }
    }
  } else {
    // Content should be visible
    if (prevState !== null) {
      // Was hidden, now visible - include deferred lanes
      const prevBaseLanes = prevState.baseLanes;
      const nextState: OffscreenState = {
        baseLanes: NoLanes,
        cachePool: null,
        transitions: null,
      };
      workInProgress.memoizedState = nextState;
      pushRenderLanes(workInProgress, mergeLanes(renderLanes, prevBaseLanes));
    } else {
      // Was already visible
      workInProgress.memoizedState = null;
      pushRenderLanes(workInProgress, renderLanes);
    }
  }
  
  reconcileChildren(current, workInProgress, nextChildren, renderLanes);
  return workInProgress.child;
}
```

### Hiding and Showing Content

During the commit phase, Offscreen components control DOM visibility:

```javascript
function commitOffscreenPassiveMountEffects(
  current: Fiber | null,
  finishedWork: Fiber,
  instance: OffscreenInstance,
) {
  if (finishedWork.memoizedProps.mode === 'visible') {
    instance.isHidden = false;
    if (current !== null) {
      const prevProps = current.memoizedProps;
      if (prevProps.mode === 'hidden') {
        // Was hidden, now visible - show content
        recursivelyTraverseReconnectPassiveEffects(
          finishedRoot,
          finishedWork,
          committedLanes,
          committedTransitions,
        );
      }
    }
  } else {
    instance.isHidden = true;
    if (current === null || current.memoizedProps.mode === 'visible') {
      // Was visible, now hidden - hide content
      recursivelyTraverseDisconnectPassiveEffects(finishedWork);
    }
  }
}
```

## Suspense State Transitions

Suspense components go through several state transitions:

### 1. Initial Mount
- Renders primary children
- If promise is thrown, switches to fallback

### 2. Suspended State
- Shows fallback UI
- Primary content is rendered but hidden
- Waits for promises to resolve

### 3. Resolution
- Promise resolves and triggers update
- Switches from fallback to primary content
- Primary content becomes visible

### 4. Subsequent Updates
- If new promises are thrown, may suspend again
- Existing content remains visible during updates

## Data Fetching Patterns

### Basic Data Fetching

```javascript
// Resource-based approach
function createResource(promise) {
  let status = 'pending';
  let result;
  
  const suspender = promise.then(
    (data) => {
      status = 'success';
      result = data;
    },
    (error) => {
      status = 'error';
      result = error;
    }
  );
  
  return {
    read() {
      if (status === 'pending') {
        throw suspender;
      } else if (status === 'error') {
        throw result;
      } else if (status === 'success') {
        return result;
      }
    }
  };
}

function UserProfile({ userId }) {
  const userResource = createResource(fetchUser(userId));
  const user = userResource.read(); // May throw promise
  return <div>{user.name}</div>;
}
```

### Advanced Data Fetching with Cache

```javascript
const cache = new Map();

function fetchUserWithCache(userId) {
  if (cache.has(userId)) {
    const cached = cache.get(userId);
    if (cached.status === 'resolved') {
      return cached.data;
    } else if (cached.status === 'rejected') {
      throw cached.error;
    } else {
      throw cached.promise;
    }
  }
  
  const promise = api.getUser(userId)
    .then(
      (data) => {
        cache.set(userId, { status: 'resolved', data });
        return data;
      },
      (error) => {
        cache.set(userId, { status: 'rejected', error });
        throw error;
      }
    );
  
  cache.set(userId, { status: 'pending', promise });
  throw promise;
}
```

## Concurrent Features Integration

Suspense integrates deeply with React's concurrent features:

### Time Slicing
- Suspended work can be interrupted
- Higher priority updates can interrupt suspended rendering
- Fallbacks show immediately for urgent updates

### Transitions
- `useTransition` can mark updates as non-urgent
- Suspended transitions don't show fallbacks immediately
- Existing content remains visible during transitions

```javascript
function App() {
  const [isPending, startTransition] = useTransition();
  const [userId, setUserId] = useState('1');
  
  const handleUserChange = (newUserId) => {
    startTransition(() => {
      setUserId(newUserId); // Won't show fallback immediately
    });
  };
  
  return (
    <div>
      <UserSelector onChange={handleUserChange} />
      <Suspense fallback={<Loading />}>
        <UserProfile userId={userId} />
      </Suspense>
      {isPending && <div>Loading new user...</div>}
    </div>
  );
}
```

## Key Takeaways

1. **Promise-throwing pattern**: Components throw promises to suspend rendering
2. **Boundary-based**: Suspense boundaries catch promises from descendant components
3. **Offscreen rendering**: Content is rendered but hidden while suspended
4. **Automatic retries**: Promise resolution triggers automatic re-rendering
5. **Concurrent integration**: Works seamlessly with time slicing and transitions
6. **Declarative loading states**: Fallback UI is declared at the boundary level

## What's Next

Now that you understand how Suspense handles asynchronous operations, we'll explore Error Boundaries and how React handles errors in the component tree. This will show you how React's error handling system works, how errors propagate through the Fiber tree, and how to build resilient applications that gracefully handle failures.

Understanding error handling is crucial for building production-ready React applications that can recover from unexpected failures and provide good user experiences even when things go wrong.

---

**Chapter Navigation**
- **Previous**: [Chapter 12: Concurrent Features](12-concurrent-features.md)
- **Next**: [Chapter 14: Error Boundaries](14-error-boundaries.md)
