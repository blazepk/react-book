# Chapter 8: useEffect Hook

## Learning Objectives

By the end of this chapter, you will understand:
- How useEffect is implemented internally in React
- The effect data structures and lifecycle
- When and how effects are executed and cleaned up
- The difference between passive and layout effects
- Effect dependency comparison and optimization
- Common useEffect patterns and pitfalls

## Introduction to useEffect

The `useEffect` hook is React's mechanism for handling side effects in function components. Unlike useState which manages state, useEffect manages side effects that occur after rendering - things like data fetching, subscriptions, timers, and DOM manipulation.

```javascript
function UserProfile({ userId }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    // Effect callback
    fetchUser(userId).then(setUser);

    // Cleanup function
    return () => {
      // Cancel any pending requests
    };
  }, [userId]); // Dependencies

  return user ? <div>{user.name}</div> : <div>Loading...</div>;
}
```

This simple example involves complex internal machinery for scheduling, executing, and cleaning up effects.

## Effect Data Structures

### Effect Object Structure

Each useEffect call creates an effect object:

```javascript
type Effect = {
  tag: HookFlags,              // Effect type flags
  create: () => (() => void) | void,  // Effect callback
  destroy: (() => void) | void,       // Cleanup function
  deps: Array<mixed> | null,          // Dependencies
  next: Effect,                       // Next effect in circular list
  inst: EffectInstance,              // Effect instance
};

type EffectInstance = {
  destroy: (() => void) | void,  // Current cleanup function
};

// Effect flags
const HookFlags = {
  NoFlags: 0,
  HasEffect: 1,      // Effect should run
  Insertion: 2,      // Effect is an insertion effect
  Layout: 4,         // Effect is a layout effect
  Passive: 8,        // Effect is a passive effect (useEffect)
};
```

### Effect List Structure

Effects are stored as a circular linked list on the component's update queue:

```
Component UpdateQueue
├── lastEffect → Effect3 → Effect1 → Effect2 → Effect3 (circular)
└── stores: [useEffect, useLayoutEffect, useInsertionEffect]
```

## Initial Mount: `mountEffect`

When a component first renders, `useEffect` calls `mountEffect`:

```javascript
function mountEffect(
  create: () => (() => void) | void,
  deps: Array<mixed> | void | null,
): void {
  return mountEffectImpl(
    PassiveEffect | PassiveStaticEffect,  // Passive flags
    HookPassive,                          // Hook type
    create,
    deps,
  );
}

function mountEffectImpl(
  fiberFlags: Flags,
  hookFlags: HookFlags,
  create: () => (() => void) | void,
  deps: Array<mixed> | void | null,
): void {
  const hook = mountWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;

  // Mark the fiber as having passive effects
  currentlyRenderingFiber.flags |= fiberFlags;

  // Create the effect object
  hook.memoizedState = pushEffect(
    HookHasEffect | hookFlags,  // Effect should run on mount
    create,
    undefined,                  // No cleanup yet
    nextDeps,
  );
}

function pushEffect(
  tag: HookFlags,
  create: () => (() => void) | void,
  destroy: (() => void) | void,
  deps: Array<mixed> | null,
): Effect {
  const effect: Effect = {
    tag,
    create,
    destroy,
    deps,
    next: null,
    inst: {
      destroy: undefined,
    },
  };

  let componentUpdateQueue: null | FunctionComponentUpdateQueue =
    currentlyRenderingFiber.updateQueue;

  if (componentUpdateQueue === null) {
    // First effect - create update queue
    componentUpdateQueue = createFunctionComponentUpdateQueue();
    currentlyRenderingFiber.updateQueue = componentUpdateQueue;
    componentUpdateQueue.lastEffect = effect.next = effect;
  } else {
    // Add to existing circular list
    const lastEffect = componentUpdateQueue.lastEffect;
    if (lastEffect === null) {
      componentUpdateQueue.lastEffect = effect.next = effect;
    } else {
      const firstEffect = lastEffect.next;
      lastEffect.next = effect;
      effect.next = firstEffect;
      componentUpdateQueue.lastEffect = effect;
    }
  }

  return effect;
}
```

### Key Points about Mounting:

1. **Effect Creation**: Each useEffect creates an effect object with callback and dependencies
2. **Fiber Marking**: Component fiber is marked with PassiveEffect flag
3. **Circular List**: Effects are stored in a circular linked list
4. **HasEffect Flag**: New effects are marked to run on mount

## Re-render: `updateEffect`

During re-renders, `useEffect` calls `updateEffect`:

```javascript
function updateEffect(
  create: () => (() => void) | void,
  deps: Array<mixed> | void | null,
): void {
  return updateEffectImpl(
    PassiveEffect,
    HookPassive,
    create,
    deps,
  );
}

function updateEffectImpl(
  fiberFlags: Flags,
  hookFlags: HookFlags,
  create: () => (() => void) | void,
  deps: Array<mixed> | void | null,
): void {
  const hook = updateWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;
  let destroy = undefined;

  if (currentHook !== null) {
    const prevEffect = currentHook.memoizedState;
    destroy = prevEffect.destroy;

    if (nextDeps !== null) {
      const prevDeps = prevEffect.deps;
      if (areHookInputsEqual(nextDeps, prevDeps)) {
        // Dependencies haven't changed - don't run effect
        hook.memoizedState = pushEffect(
          hookFlags,          // No HookHasEffect flag
          create,
          destroy,
          nextDeps,
        );
        return;
      }
    }
  }

  // Dependencies changed or no previous effect - run effect
  currentlyRenderingFiber.flags |= fiberFlags;
  hook.memoizedState = pushEffect(
    HookHasEffect | hookFlags,  // Effect should run
    create,
    destroy,
    nextDeps,
  );
}
```

### Dependency Comparison

React uses `Object.is` to compare each dependency:

```javascript
function areHookInputsEqual(
  nextDeps: Array<mixed>,
  prevDeps: Array<mixed> | null,
): boolean {
  if (prevDeps === null) {
    return false;
  }

  for (let i = 0; i < prevDeps.length && i < nextDeps.length; i++) {
    if (is(nextDeps[i], prevDeps[i])) {
      continue;
    }
    return false;
  }
  return true;
}

// Object.is comparison
function is(x: any, y: any): boolean {
  return (
    (x === y && (x !== 0 || 1 / x === 1 / y)) ||
    (x !== x && y !== y) // NaN === NaN
  );
}
```

## Effect Execution Lifecycle

Effects go through a specific lifecycle during the commit phase:

### 1. Commit Phase Scheduling

During `commitRoot()`, React schedules passive effects:

```javascript
function commitRootImpl(
  root: FiberRoot,
  recoverableErrors: null | Array<CapturedValue<mixed>>,
  transitions: Array<Transition> | null,
  renderPriorityLevel: EventPriority,
) {
  // Check if there are passive effects to flush
  if (
    (finishedWork.subtreeFlags & PassiveMask) !== NoFlags ||
    (finishedWork.flags & PassiveMask) !== NoFlags
  ) {
    if (!rootDoesHavePassiveEffects) {
      rootDoesHavePassiveEffects = true;
      pendingPassiveEffectsRemainingLanes = remainingLanes;
      pendingPassiveTransitions = transitions;

      // Schedule passive effects for next tick
      scheduleCallback(NormalSchedulerPriority, () => {
        flushPassiveEffects();
        return null;
      });
    }
  }
  // ... rest of commit phase
}
```

### 2. Passive Effect Flushing

Effects are flushed asynchronously after the commit phase:

```javascript
function flushPassiveEffectsImpl() {
  if (rootWithPendingPassiveEffects === null) {
    return false;
  }

  const root = rootWithPendingPassiveEffects;
  const lanes = pendingPassiveEffectsLanes;
  rootWithPendingPassiveEffects = null;
  pendingPassiveEffectsLanes = NoLanes;

  const prevExecutionContext = executionContext;
  executionContext |= CommitContext;

  // First: run all cleanup functions
  commitPassiveUnmountEffects(root.current);

  // Then: run all effect callbacks
  commitPassiveMountEffects(root, root.current, lanes, transitions);

  executionContext = prevExecutionContext;

  return true;
}
```

### 3. Effect Cleanup Phase

Cleanup functions run before new effects:

```javascript
function commitPassiveUnmountEffects(finishedWork: Fiber): void {
  commitPassiveUnmountOnFiber(finishedWork);
}

function commitPassiveUnmountOnFiber(finishedWork: Fiber): void {
  switch (finishedWork.tag) {
    case FunctionComponent:
    case ForwardRef:
    case SimpleMemoComponent: {
      // Process children first (depth-first cleanup)
      recursivelyTraversePassiveUnmountEffects(finishedWork);

      if (finishedWork.flags & Passive) {
        commitHookPassiveUnmountEffects(
          finishedWork,
          finishedWork.return,
          HookPassive | HookHasEffect,
        );
      }
      break;
    }
  }
}

function commitHookEffectListUnmount(
  flags: HookFlags,
  finishedWork: Fiber,
  nearestMountedAncestor: Fiber | null,
) {
  const updateQueue: FunctionComponentUpdateQueue | null =
    finishedWork.updateQueue;
  const lastEffect = updateQueue !== null ? updateQueue.lastEffect : null;

  if (lastEffect !== null) {
    const firstEffect = lastEffect.next;
    let effect = firstEffect;

    do {
      if ((effect.tag & flags) === flags) {
        // Run cleanup function
        const inst = effect.inst;
        const destroy = inst.destroy;
        if (destroy !== undefined) {
          inst.destroy = undefined;
          safelyCallDestroy(finishedWork, nearestMountedAncestor, destroy);
        }
      }
      effect = effect.next;
    } while (effect !== firstEffect);
  }
}

function safelyCallDestroy(
  current: Fiber,
  nearestMountedAncestor: Fiber | null,
  destroy: () => void,
) {
  try {
    destroy();
  } catch (error) {
    captureCommitPhaseError(current, nearestMountedAncestor, error);
  }
}
```

### 4. Effect Callback Phase

After cleanup, new effect callbacks run:

```javascript
function commitPassiveMountEffects(
  root: FiberRoot,
  finishedWork: Fiber,
  committedLanes: Lanes,
  committedTransitions: Array<Transition> | null,
): void {
  commitPassiveMountOnFiber(
    root,
    finishedWork,
    committedLanes,
    committedTransitions,
  );
}

function commitHookEffectListMount(flags: HookFlags, finishedWork: Fiber) {
  const updateQueue: FunctionComponentUpdateQueue | null =
    finishedWork.updateQueue;
  const lastEffect = updateQueue !== null ? updateQueue.lastEffect : null;

  if (lastEffect !== null) {
    const firstEffect = lastEffect.next;
    let effect = firstEffect;

    do {
      if ((effect.tag & flags) === flags) {
        // Run effect callback
        const create = effect.create;
        const inst = effect.inst;
        const destroy = create();  // Execute the effect
        inst.destroy = destroy;    // Store cleanup function
      }
      effect = effect.next;
    } while (effect !== firstEffect);
  }
}
```

## Effect Timing and Phases

### Passive Effects (useEffect)

- **When**: After DOM mutations, asynchronously
- **Purpose**: Non-blocking side effects
- **Examples**: Data fetching, subscriptions, timers

```javascript
useEffect(() => {
  // Runs after DOM is updated
  console.log('DOM is ready');

  return () => {
    // Cleanup before next effect or unmount
    console.log('Cleaning up');
  };
}, []);
```

### Layout Effects (useLayoutEffect)

- **When**: After DOM mutations, synchronously
- **Purpose**: DOM measurements, synchronous DOM updates
- **Examples**: Measuring elements, focus management

```javascript
useLayoutEffect(() => {
  // Runs synchronously after DOM mutations
  const rect = elementRef.current.getBoundingClientRect();
  setPosition(rect);
}, []);
```

### Insertion Effects (useInsertionEffect)

- **When**: Before DOM mutations, synchronously
- **Purpose**: CSS-in-JS libraries, DOM injection
- **Examples**: Injecting styles, modifying DOM before paint

```javascript
useInsertionEffect(() => {
  // Runs before DOM mutations
  injectStyles();
}, []);
```

## Effect Execution Order

React executes effects in a specific order:

### 1. Component Tree Traversal

Effects are processed depth-first:

```
Parent Component
├── Child A
│   ├── Grandchild A1
│   └── Grandchild A2
└── Child B

Cleanup Order: A1 → A2 → A → B → Parent
Effect Order:  A1 → A2 → A → B → Parent
```

### 2. Effect Type Priority

Within a component:

1. **Cleanup functions** (previous effects)
2. **Insertion effects** (useInsertionEffect)
3. **Layout effects** (useLayoutEffect)
4. **Passive effects** (useEffect)

### 3. Hook Declaration Order

Effects of the same type run in declaration order:

```javascript
function Component() {
  useEffect(() => {
    console.log('Effect 1');
  }, []);

  useEffect(() => {
    console.log('Effect 2');
  }, []);

  useEffect(() => {
    console.log('Effect 3');
  }, []);

  // Output: Effect 1, Effect 2, Effect 3
}
```

## Common useEffect Patterns

### 1. Data Fetching

```javascript
function UserProfile({ userId }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchUser() {
      try {
        const userData = await api.getUser(userId);
        if (!cancelled) {
          setUser(userData);
          setLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          setError(error);
          setLoading(false);
        }
      }
    }

    fetchUser();

    return () => {
      cancelled = true; // Prevent state updates after unmount
    };
  }, [userId]);

  return loading ? <Spinner /> : <UserCard user={user} />;
}
```

### 2. Subscriptions

```javascript
function ChatRoom({ roomId }) {
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    const subscription = chatAPI.subscribe(roomId, (message) => {
      setMessages(prev => [...prev, message]);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [roomId]);

  return <MessageList messages={messages} />;
}
```

### 3. Timers

```javascript
function Timer() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCount(prev => prev + 1);
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, []); // Empty deps - timer runs once

  return <div>{count}</div>;
}
```

## Common Pitfalls and Solutions

### 1. Missing Dependencies

```javascript
// ❌ Missing dependency
function Component({ userId }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    fetchUser(userId).then(setUser);
  }, []); // Missing userId dependency

  return <div>{user?.name}</div>;
}

// ✅ Include all dependencies
useEffect(() => {
  fetchUser(userId).then(setUser);
}, [userId]);
```

### 2. Stale Closures

```javascript
// ❌ Stale closure
function Counter() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCount(count + 1); // Always adds 1 to initial value
    }, 1000);
    return () => clearInterval(timer);
  }, []); // Empty deps cause stale closure

  return <div>{count}</div>;
}

// ✅ Use updater function
useEffect(() => {
  const timer = setInterval(() => {
    setCount(prev => prev + 1); // Always adds 1 to current value
  }, 1000);
  return () => clearInterval(timer);
}, []);
```

### 3. Infinite Loops

```javascript
// ❌ Infinite loop
function Component() {
  const [data, setData] = useState([]);

  useEffect(() => {
    fetchData().then(result => {
      setData(result.map(item => ({ ...item, processed: true })));
    });
  }, [data]); // data changes every render

  return <List data={data} />;
}

// ✅ Stable dependencies
function Component() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData().then(result => {
      setData(result.map(item => ({ ...item, processed: true })));
      setLoading(false);
    });
  }, []); // Run once on mount

  return loading ? <Spinner /> : <List data={data} />;
}
```

## Key Takeaways

1. **Effects are scheduled asynchronously**: useEffect callbacks run after DOM updates
2. **Cleanup runs before new effects**: Previous cleanup functions execute before new callbacks
3. **Dependencies control execution**: Effects only run when dependencies change
4. **Order matters**: Effects execute in declaration order within components
5. **Depth-first traversal**: Child effects run before parent effects
6. **Error boundaries catch effect errors**: Errors in effects are handled gracefully

## See Also
- Chapter 21: useLayoutEffect Internals (synchronous, pre-paint work)
- Chapter 22: useInsertionEffect Internals (pre-mutation style injection)

## From the Source
- content/jser.dev/2023-07-08-how-does-useeffect-work/how-does-useeffect-work-internally-in-react-3.1-flushing-of-passive-effects-are-triggered-in-c.content.md
- content/jser.dev/2023-07-08-how-does-useeffect-work/how-does-useeffect-work-internally-in-react-3.2-flushpassiveeffects()#.content.md
- content/jser.dev/2023-07-08-how-does-useeffect-work/how-does-useeffect-work-internally-in-react-3.3-commitpassiveunmounteffects()#.content.md
- content/jser.dev/2023-07-08-how-does-useeffect-work/how-does-useeffect-work-internally-in-react-3.4-commitpassivemounteffects()#.content.md


## What's Next

Now that you understand how useEffect manages side effects, we'll explore advanced hooks like useContext, useReducer, and custom hooks. This will show you how React's hook system enables complex state management patterns and how you can build your own reusable stateful logic.

Understanding advanced hooks is crucial for building scalable React applications and creating reusable abstractions that encapsulate complex behavior.

---

**Chapter Navigation**
- **Previous**: [Chapter 7: useState Hook](07-usestate-hook.md)
- **Next**: [Chapter 9: Advanced Hooks](09-advanced-hooks.md)
