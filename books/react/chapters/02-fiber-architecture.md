# Chapter 2: Fiber Architecture

## Learning Objectives

By the end of this chapter, you will understand:
- What Fiber is and why React needed this architecture
- The structure and properties of FiberNode and FiberRootNode
- How the Fiber tree represents your component hierarchy
- The relationship between current and work-in-progress trees
- How Fiber enables React's concurrent features

## What is Fiber?

Fiber is React's internal data structure that represents the component tree and manages the work that needs to be performed. Think of it as React's "to-do list" - each Fiber node contains information about:

- What component it represents
- What work needs to be done
- What changes need to be applied to the DOM
- How it connects to other components

### Why Was Fiber Created?

Before Fiber (React 15 and earlier), React used a simple recursive approach to render components. This had several limitations:

1. **No Interruption**: Once rendering started, it couldn't be paused
2. **No Prioritization**: All updates had the same priority
3. **Blocking**: Long renders would block the main thread
4. **No Concurrency**: Couldn't work on multiple updates simultaneously

Fiber solved these problems by:
- Making rendering **interruptible** and **resumable**
- Enabling **priority-based scheduling**
- Supporting **time-slicing** for better performance
- Laying the foundation for **concurrent features**

## Fiber Architecture Overview

The Fiber architecture consists of a tree-like structure with two main types of nodes:

```
FiberRootNode (Root)
    ↓
HostRoot (Fiber)
    ↓
App (Fiber)
    ↓
div (Fiber) → span (Fiber)
    ↓
"Hello" (Fiber)
```

### The Two-Tree System

React maintains two Fiber trees at any given time:

1. **Current Tree**: Represents what's currently displayed in the DOM
2. **Work-in-Progress Tree**: Represents what React is building for the next update

During updates:
1. React builds the work-in-progress tree
2. Once complete, it becomes the new current tree
3. The old current tree is discarded or reused

This double-buffering approach allows React to:
- Work on updates without affecting the current UI
- Abandon work if higher priority updates come in
- Implement features like time-slicing and Suspense

## FiberRootNode: The Application Root

The `FiberRootNode` is a special node that acts as the entry point to your React application. It's created when you call `createRoot()` and contains metadata about the entire app.

### Key Properties of FiberRootNode

```javascript
// Simplified FiberRootNode structure
{
  // Points to the current Fiber tree
  current: HostRootFiber,
  
  // Container DOM element (e.g., div with id="root")
  containerInfo: HTMLElement,
  
  // Tracks pending work and priorities
  pendingLanes: Lanes,
  finishedLanes: Lanes,
  
  // Scheduling and timing information
  timeoutHandle: number,
  callbackNode: SchedulerTask,
  
  // Error handling
  errorRecoveryDisabledLanes: Lanes,
  
  // Hydration (SSR) related
  isDehydrated: boolean,
}
```

### FiberRootNode Responsibilities

1. **Tree Management**: Maintains references to current and work-in-progress trees
2. **Scheduling**: Tracks what work needs to be done and when
3. **Priority Management**: Manages different update priorities using lanes
4. **Error Handling**: Coordinates error boundaries and recovery
5. **Hydration**: Manages server-side rendering integration

## FiberNode: The Building Blocks

Every component, DOM element, and piece of text in your React app is represented by a `FiberNode`. These nodes form the actual tree structure and contain all the information React needs to manage your application.

### Core FiberNode Properties

```javascript
// Simplified FiberNode structure
{
  // Node identification
  tag: WorkTag,              // Type of component (Function, Class, Host, etc.)
  key: string | null,        // React key for reconciliation
  elementType: any,          // Component function or HTML tag
  type: any,                 // Resolved component type
  
  // Tree structure
  return: Fiber | null,      // Parent fiber
  child: Fiber | null,       // First child fiber
  sibling: Fiber | null,     // Next sibling fiber
  index: number,             // Position among siblings
  
  // State and props
  pendingProps: any,         // New props for this update
  memoizedProps: any,        // Props from last completed update
  memoizedState: any,        // State from last completed update
  updateQueue: UpdateQueue,  // Queue of state updates
  
  // Effects and work
  flags: Flags,              // What effects need to be applied
  subtreeFlags: Flags,       // Effects in the subtree
  deletions: Array<Fiber>,   // Child fibers to delete
  
  // Scheduling
  lanes: Lanes,              // Priority of work on this fiber
  childLanes: Lanes,         // Priority of work in subtree
  
  // Connections
  stateNode: any,            // Reference to DOM node or component instance
  alternate: Fiber | null,   // Link to corresponding fiber in other tree
}
```

### Understanding Fiber Properties

#### 1. **Tree Structure Properties**
- **`return`**: Points to the parent fiber (called "return" because it's where we return after processing this node)
- **`child`**: Points to the first child fiber
- **`sibling`**: Points to the next sibling fiber
- **`index`**: Position among siblings (used for key-based reconciliation)

#### 2. **Component Information**
- **`tag`**: Identifies the type of component (FunctionComponent, ClassComponent, HostComponent, etc.)
- **`elementType`**: The original component function or HTML tag
- **`type`**: The resolved component type (may differ from elementType for lazy components)
- **`key`**: React key for reconciliation

#### 3. **State Management**
- **`memoizedState`**: For function components, this points to the hook list
- **`memoizedProps`**: Props from the last completed render
- **`pendingProps`**: New props for the current update
- **`updateQueue`**: Queue of pending state updates

#### 4. **Work Tracking**
- **`flags`**: Bitmask indicating what effects need to be applied (insertion, update, deletion, etc.)
- **`subtreeFlags`**: Aggregated flags from the entire subtree
- **`lanes`**: Priority lanes for work on this specific fiber
- **`childLanes`**: Priority lanes for work in the subtree

#### 5. **Connections**
- **`stateNode`**: For host components (DOM elements), points to the actual DOM node
- **`alternate`**: Points to the corresponding fiber in the other tree (current ↔ work-in-progress)

## Fiber Tree Structure

The Fiber tree uses a specific traversal pattern that enables efficient updates and interruption:

### Tree Traversal Example

```javascript
// Component structure:
function App() {
  return (
    <div>
      <span>Hello</span>
      <span>World</span>
    </div>
  );
}

// Resulting Fiber tree connections:
App.child = div
div.return = App
div.child = span1
span1.return = div
span1.sibling = span2
span2.return = div
span2.child = "Hello"
"Hello".return = span1
span2.child = "World"
"World".return = span2
```

### Traversal Algorithm

React traverses the Fiber tree using a depth-first pattern:

1. **Begin Work**: Process the current fiber (call component, create children)
2. **Go Deep**: Move to the first child if it exists
3. **Complete Work**: If no children, complete the current fiber
4. **Go Sideways**: Move to the next sibling
5. **Go Up**: If no siblings, return to parent and continue

This pattern allows React to:
- Pause at any point and resume later
- Skip subtrees that don't need updates
- Process high-priority work first

## Fiber Tags: Component Types

Fiber nodes are categorized by their `tag` property, which determines how React processes them:

```javascript
// Common Fiber tags
const WorkTag = {
  FunctionComponent: 0,        // function MyComponent() {}
  ClassComponent: 1,           // class MyComponent extends Component {}
  IndeterminateComponent: 2,   // Component type not yet determined
  HostRoot: 3,                 // Root of the tree
  HostPortal: 4,               // Portal to different DOM subtree
  HostComponent: 5,            // DOM elements (div, span, etc.)
  HostText: 6,                 // Text nodes
  Fragment: 7,                 // React.Fragment
  Mode: 8,                     // StrictMode, ConcurrentMode
  ContextConsumer: 9,          // Context.Consumer
  ContextProvider: 10,         // Context.Provider
  ForwardRef: 11,              // React.forwardRef
  Profiler: 12,                // React.Profiler
  SuspenseComponent: 13,       // React.Suspense
  MemoComponent: 14,           // React.memo
  SimpleMemoComponent: 15,     // Optimized memo component
  LazyComponent: 16,           // React.lazy
  IncompleteClassComponent: 17, // Class component that threw
  DehydratedFragment: 18,      // SSR dehydrated content
  SuspenseListComponent: 19,   // React.SuspenseList
  ScopeComponent: 21,          // Experimental scope component
  OffscreenComponent: 22,      // Hidden/offscreen content
  LegacyHiddenComponent: 23,   // Legacy hidden component
  CacheComponent: 24,          // React Cache
  TracingMarkerComponent: 25,  // React DevTools tracing
};
```

Each tag determines:
- How the fiber is processed during rendering
- What lifecycle methods are called
- How children are reconciled
- What effects are applied

## Flags: Tracking Changes

Fiber flags (also called "effects") are bitmasks that track what changes need to be applied during the commit phase:

```javascript
// Common Fiber flags
const Flags = {
  NoFlags: 0,                    // No changes needed
  PerformedWork: 1,              // Work was performed on this fiber
  Placement: 2,                  // Node needs to be inserted
  Update: 4,                     // Node needs to be updated
  Deletion: 8,                   // Node needs to be deleted
  ChildDeletion: 16,             // Child nodes need to be deleted
  ContentReset: 32,              // Text content needs to be reset
  Callback: 64,                  // Callback needs to be called
  DidCapture: 128,               // Error was captured
  Ref: 256,                      // Ref needs to be updated
  Snapshot: 512,                 // Snapshot needs to be taken
  Passive: 1024,                 // Passive effects need to run
  Hydrating: 2048,               // Node is being hydrated
  Visibility: 4096,              // Visibility changed
  StoreConsistency: 8192,        // Store consistency check needed
};
```

Flags enable React to:
- Batch similar operations together
- Skip unnecessary work
- Optimize DOM manipulation
- Handle effects efficiently

## Lanes: Priority System

Lanes represent the priority of work and enable React's concurrent features:

```javascript
// Lane priorities (simplified)
const Lanes = {
  NoLanes: 0,                    // No work
  SyncLane: 1,                   // Synchronous work (user input)
  InputContinuousLane: 2,        // Continuous input (drag, scroll)
  DefaultLane: 4,                // Normal updates
  TransitionLane: 8,             // Transition updates
  RetryLane: 16,                 // Retry after error
  IdleLane: 32,                  // Low priority work
  OffscreenLane: 64,             // Offscreen/hidden work
};
```

Lanes allow React to:
- Prioritize urgent updates (user input) over less urgent ones (data fetching)
- Interrupt low-priority work for high-priority updates
- Batch updates of similar priority
- Implement features like `useTransition` and `useDeferredValue`

## Putting It All Together

Here's how all these concepts work together in a simple example:

```javascript
function App() {
  const [count, setCount] = useState(0);
  return <div>{count}</div>;
}

// When setCount(1) is called:
// 1. Update is scheduled on the App fiber with appropriate lane
// 2. Work-in-progress tree is created (or reused)
// 3. App fiber is marked with Update flag
// 4. During render, useState hook updates memoizedState
// 5. div fiber is marked with Update flag (text content changed)
// 6. During commit, DOM text node is updated
```

## Key Takeaways

1. **Fiber is the foundation** - Everything in React is built on top of the Fiber architecture
2. **Two trees enable concurrency** - Current and work-in-progress trees allow non-blocking updates
3. **Properties have specific purposes** - Each Fiber property serves a specific role in React's operation
4. **Flags track changes** - React uses bitmasks to efficiently track what needs to be done
5. **Lanes enable prioritization** - The lane system allows React to prioritize different types of work
6. **Tree structure enables traversal** - The parent/child/sibling structure allows efficient tree walking

## What's Next

Now that you understand the Fiber architecture, we'll explore how React uses this foundation to manage the complete lifecycle of updates. In the next chapter, we'll trace through the entire flow from user interaction to DOM update, seeing how the four phases (Trigger, Schedule, Render, Commit) work together to create a responsive user interface.

Understanding this complete lifecycle is crucial because it shows how all the Fiber concepts we've learned work together in practice to deliver the React experience developers know and love.

---

**Chapter Navigation**
- **Previous**: [Chapter 1: Introduction to React Internals](01-introduction.md)
- **Next**: [Chapter 3: The React Lifecycle](03-react-lifecycle.md)
