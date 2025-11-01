# Chapter 4: Initial Mount Process

## Learning Objectives

By the end of this chapter, you will understand:
- How React creates the initial Fiber tree from scratch
- The detailed flow from `createRoot()` to DOM insertion
- How components are instantiated and processed during initial mount
- The role of reconciliation in building the component tree
- How DOM nodes are created and connected to Fibers

## Overview of Initial Mount

The initial mount is React's process of taking your component tree and creating the corresponding DOM structure for the first time. This is fundamentally different from updates because React starts with nothing and must build everything from scratch.

The initial mount follows the same four-phase pattern we learned about, but with specific behaviors unique to first-time rendering:

1. **Trigger**: `createRoot().render()` initiates the process
2. **Schedule**: Work is scheduled with appropriate priority
3. **Render**: Fiber tree is built and DOM nodes are created (but not inserted)
4. **Commit**: DOM nodes are inserted and effects are executed

## Phase 1: Trigger - Creating the React Root

### Creating the Root Structure

When you call `createRoot()`, React sets up the foundational data structures:

```javascript
// Your code
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);

// What happens internally
createRoot(container) → createContainer() → createFiberRoot()
```

### Step-by-Step Root Creation

#### 1. `createRoot()` - Entry Point
```javascript
export function createRoot(
  container: Element | Document | DocumentFragment,
  options?: CreateRootOptions,
): RootType {
  // Configuration setup
  let isStrictMode = false;
  let concurrentUpdatesByDefaultOverride = false;
  let identifierPrefix = '';
  let onRecoverableError = defaultOnRecoverableError;
  let transitionCallbacks = null;

  // Create the internal root structure
  const root = createContainer(
    container,
    ConcurrentRoot,
    null,
    isStrictMode,
    concurrentUpdatesByDefaultOverride,
    identifierPrefix,
    onRecoverableError,
    transitionCallbacks,
  );

  // Set up DOM integration
  markContainerAsRoot(root.current, container);
  listenToAllSupportedEvents(container);

  return new ReactDOMRoot(root);
}
```

#### 2. `createContainer()` - Container Setup
```javascript
export function createContainer(
  containerInfo: Container,
  tag: RootTag,
  // ... other parameters
): OpaqueRoot {
  const hydrate = false;
  const initialChildren = null;
  
  return createFiberRoot(
    containerInfo,
    tag,
    hydrate,
    initialChildren,
    // ... other parameters
  );
}
```

#### 3. `createFiberRoot()` - Fiber Structure Creation
```javascript
export function createFiberRoot(
  containerInfo: Container,
  tag: RootTag,
  // ... other parameters
): FiberRoot {
  // Create the FiberRootNode
  const root: FiberRoot = new FiberRootNode(
    containerInfo,
    tag,
    hydrate,
    identifierPrefix,
    onRecoverableError,
  );

  // Create the initial HostRoot Fiber
  const uninitializedFiber = createHostRootFiber(
    tag,
    isStrictMode,
    concurrentUpdatesByDefaultOverride,
  );

  // Connect them together
  root.current = uninitializedFiber;
  uninitializedFiber.stateNode = root;

  // Initialize the update queue
  initializeUpdateQueue(uninitializedFiber);

  return root;
}
```

### Result of Root Creation

After `createRoot()` completes, you have:

```
FiberRootNode
├── current → HostRoot Fiber
├── containerInfo → DOM container element
├── pendingLanes → NoLanes (no work yet)
└── callbackNode → null (no scheduled work)

HostRoot Fiber
├── tag → HostRoot
├── stateNode → FiberRootNode (circular reference)
├── updateQueue → empty queue
└── child → null (no children yet)
```

### Triggering the Initial Render

When you call `root.render(<App />)`, React schedules the initial update:

```javascript
ReactDOMRoot.prototype.render = function(children: ReactNodeList): void {
  const root = this._internalRoot;
  updateContainer(children, root, null, null);
};

export function updateContainer(
  element: ReactNodeList,
  container: OpaqueRoot,
  parentComponent: ?React$Component<any, any>,
  callback: ?Function,
): Lane {
  const current = container.current; // HostRoot Fiber
  const lane = requestUpdateLane(current); // Get priority lane

  // Create the update object
  const update = createUpdate(lane);
  update.payload = {element}; // Your <App /> component

  // Enqueue the update
  const root = enqueueUpdate(current, update, lane);
  
  // Schedule the work
  if (root !== null) {
    scheduleUpdateOnFiber(root, current, lane);
  }

  return lane;
}
```

## Phase 2: Schedule - Prioritizing Initial Work

Initial mount updates are typically scheduled with `DefaultLane` priority, which is considered a blocking lane. This means:

1. **No time-slicing**: Initial mounts run synchronously
2. **High priority**: They cannot be interrupted by other work
3. **Immediate execution**: They are processed as soon as possible

The scheduling process:
1. `scheduleUpdateOnFiber()` marks the root as having pending work
2. `ensureRootIsScheduled()` schedules the work with the Scheduler
3. `scheduleCallback()` creates a task for `performConcurrentWorkOnRoot()`

## Phase 3: Render - Building the Fiber Tree

### Entry Point: `performConcurrentWorkOnRoot()`

Despite the name "concurrent," initial mounts often run synchronously:

```javascript
function performConcurrentWorkOnRoot(root, didTimeout) {
  // Determine what work needs to be done
  let lanes = getNextLanes(root, workInProgressRootRenderLanes);

  // Check if we should time-slice
  const shouldTimeSlice = 
    !includesBlockingLane(root, lanes) &&
    !includesExpiredLane(root, lanes) &&
    !didTimeout;

  // Choose rendering mode
  let exitStatus = shouldTimeSlice
    ? renderRootConcurrent(root, lanes)  // Interruptible
    : renderRootSync(root, lanes);       // Synchronous (initial mount)
}
```

Since `DefaultLane` is a blocking lane, initial mounts use `renderRootSync()`.

### Render Coordination: `renderRootSync()`

```javascript
function renderRootSync(root: FiberRoot, lanes: Lanes) {
  // Prepare for rendering
  if (workInProgressRoot !== root || workInProgressRootRenderLanes !== lanes) {
    prepareFreshStack(root, lanes);
  }

  // Main work loop
  do {
    try {
      workLoopSync();
      break;
    } catch (thrownValue) {
      handleError(root, thrownValue);
    }
  } while (true);

  // Finish the render
  workInProgressRoot = null;
  workInProgressRootRenderLanes = NoLanes;

  return workInProgressRootExitStatus;
}
```

### Work Loop: Processing Fibers

```javascript
function workLoopSync() {
  while (workInProgress !== null) {
    performUnitOfWork(workInProgress);
  }
}

function performUnitOfWork(unitOfWork: Fiber): void {
  const current = unitOfWork.alternate;

  // Begin work on this fiber
  let next = beginWork(current, unitOfWork, renderLanes);

  // Update props
  unitOfWork.memoizedProps = unitOfWork.pendingProps;

  if (next === null) {
    // No child, complete this fiber
    completeUnitOfWork(unitOfWork);
  } else {
    // Continue with child
    workInProgress = next;
  }
}
```

### Building the Component Tree

The render process follows this pattern for each component:

#### 1. **HostRoot Processing**
- Processes the update queue
- Extracts the `<App />` element from the update payload
- Creates a Fiber for the App component

#### 2. **Function Component Processing**
- Calls the component function
- Processes hooks (useState, useEffect, etc.)
- Returns JSX elements for reconciliation

#### 3. **Host Component Processing**
- Creates Fibers for DOM elements (div, span, etc.)
- Processes props and children
- Marks elements for DOM creation

#### 4. **Text Node Processing**
- Creates Fibers for text content
- Stores text content for DOM insertion

### Reconciliation During Initial Mount

During initial mount, reconciliation is simpler because there are no existing Fibers to compare against:

```javascript
function reconcileChildren(
  current: Fiber | null,
  workInProgress: Fiber,
  nextChildren: any,
  renderLanes: Lanes,
) {
  if (current === null) {
    // Initial mount - no existing children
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

### DOM Node Creation: `completeWork()`

As React completes work on each Fiber, it creates the corresponding DOM nodes:

```javascript
function completeWork(
  current: Fiber | null,
  workInProgress: Fiber,
  renderLanes: Lanes,
): Fiber | null {
  switch (workInProgress.tag) {
    case HostComponent: {
      // Create DOM element
      const type = workInProgress.type;
      const props = workInProgress.pendingProps;
      
      const instance = createInstance(type, props, rootContainerInstance);
      
      // Append children to this element
      appendAllChildren(instance, workInProgress);
      
      // Store reference to DOM node
      workInProgress.stateNode = instance;
      
      // Process props (attributes, event listeners)
      finalizeInitialChildren(instance, type, props);
      
      return null;
    }
    
    case HostText: {
      // Create text node
      const newText = workInProgress.pendingProps;
      const textInstance = createTextInstance(newText);
      workInProgress.stateNode = textInstance;
      return null;
    }
  }
}
```

### Fiber Tree After Render Phase

After the render phase completes, you have a complete work-in-progress Fiber tree with:

- All components processed
- All DOM nodes created (but not inserted)
- All effects collected
- All flags set for the commit phase

```
HostRoot Fiber
├── child → App Fiber
├── flags → NoFlags
└── stateNode → FiberRootNode

App Fiber
├── child → div Fiber
├── flags → NoFlags
├── memoizedState → hook list
└── stateNode → null

div Fiber
├── child → text Fiber
├── flags → Placement (needs insertion)
└── stateNode → <div> DOM element

text Fiber
├── flags → Placement
└── stateNode → text node
```

## Phase 4: Commit - Inserting into DOM

The commit phase takes the completed Fiber tree and applies all changes to the DOM. For initial mount, this primarily involves inserting all the created DOM nodes.

### Commit Coordination

```javascript
function commitRoot(root: FiberRoot) {
  const finishedWork = root.finishedWork;
  const lanes = root.finishedLanes;

  // Three sub-phases of commit
  commitBeforeMutationEffects(root, finishedWork);
  commitMutationEffects(root, finishedWork, lanes);
  commitLayoutEffects(finishedWork, root, lanes);

  // Schedule passive effects (useEffect)
  if (rootDoesHavePassiveEffects) {
    scheduleCallback(NormalSchedulerPriority, flushPassiveEffects);
  }
}
```

### DOM Insertion

During the mutation phase, React traverses the Fiber tree and inserts DOM nodes:

```javascript
function commitPlacement(finishedWork: Fiber): void {
  // Find the parent DOM node
  const parentFiber = getHostParentFiber(finishedWork);
  const parent = parentFiber.stateNode;

  // Find the correct insertion point
  const before = getHostSibling(finishedWork);

  // Insert the DOM node
  if (before) {
    insertBefore(parent, finishedWork.stateNode, before);
  } else {
    appendChild(parent, finishedWork.stateNode);
  }
}
```

## Key Takeaways

1. **Root creation is foundational** - `createRoot()` sets up all the necessary data structures
2. **Initial mount is synchronous** - No time-slicing for first renders
3. **Reconciliation is simpler** - No existing Fibers to compare against
4. **DOM nodes are created during render** - But not inserted until commit
5. **Effects are scheduled** - useEffect callbacks run after DOM insertion

## What's Next

Now that you understand how React creates everything from scratch, we'll explore how React handles updates and re-renders. This will show you how React efficiently updates existing Fiber trees, performs reconciliation with existing components, and minimizes DOM changes.

Understanding re-rendering is crucial because it's where React's performance optimizations really shine, and it's the foundation for understanding advanced features like concurrent rendering and Suspense.

---

**Chapter Navigation**
- **Previous**: [Chapter 3: The React Lifecycle](03-react-lifecycle.md)
- **Next**: [Chapter 5: Re-rendering and Updates](05-re-rendering.md)
