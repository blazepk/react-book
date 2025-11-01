# Chapter 6: Reconciliation Algorithm

## Learning Objectives

By the end of this chapter, you will understand:
- How React's reconciliation algorithm efficiently compares trees
- The role of keys in optimizing list updates
- How React decides when to reuse vs recreate Fibers
- The diffing strategies for different element types
- How React handles insertions, deletions, and moves
- Performance implications of reconciliation decisions

## What is Reconciliation?

Reconciliation is React's process of comparing the new element tree with the existing Fiber tree to determine the minimal set of changes needed to update the UI. It's the heart of React's efficiency - the algorithm that makes React fast by avoiding unnecessary DOM operations.

### The Challenge

When your component re-renders and returns new JSX, React faces a fundamental question: "What's the most efficient way to transform the current UI into the new UI?"

Consider this simple example:
```javascript
// Before
<div>
  <span>Hello</span>
  <span>World</span>
</div>

// After  
<div>
  <span>Hello</span>
  <b>World</b>
</div>
```

React needs to figure out:
- The `div` can be reused (same type)
- The first `span` can be reused (same type, same content)
- The second `span` should be replaced with `b` (different type)

## Reconciliation Strategies

React uses different reconciliation strategies based on the situation:

### 1. Single Element Reconciliation

When a component returns a single element, React uses `reconcileSingleElement()`:

```javascript
function reconcileSingleElement(
  returnFiber: Fiber,
  currentFirstChild: Fiber | null,
  element: ReactElement,
  lanes: Lanes,
): Fiber {
  const key = element.key;
  let child = currentFirstChild;
  
  // Try to find a matching child
  while (child !== null) {
    if (child.key === key) {
      const elementType = element.type;
      
      if (child.elementType === elementType) {
        // Same type and key - reuse the fiber
        deleteRemainingChildren(returnFiber, child.sibling);
        const existing = useFiber(child, element.props);
        existing.ref = coerceRef(returnFiber, child, element);
        existing.return = returnFiber;
        return existing;
      } else {
        // Same key but different type - delete all children
        deleteRemainingChildren(returnFiber, child);
        break;
      }
    } else {
      // Different key - delete this child and continue
      deleteChild(returnFiber, child);
    }
    child = child.sibling;
  }
  
  // No matching child found - create new fiber
  const created = createFiberFromElement(element, returnFiber.mode, lanes);
  created.ref = coerceRef(returnFiber, currentFirstChild, element);
  created.return = returnFiber;
  return created;
}
```

#### Key Insights from Single Element Reconciliation:

1. **Key Matching First**: React first checks if keys match
2. **Type Checking Second**: If keys match, React checks if types match
3. **Reuse When Possible**: Matching key + type = reuse existing Fiber
4. **Clean Slate for Mismatches**: Different types = delete all and start fresh

### 2. Array Reconciliation

When a component returns an array of elements, React uses `reconcileChildrenArray()`, which is more complex due to the need to handle reordering:

```javascript
function reconcileChildrenArray(
  returnFiber: Fiber,
  currentFirstChild: Fiber | null,
  newChildren: Array<any>,
  lanes: Lanes,
): Fiber | null {
  let resultingFirstChild: Fiber | null = null;
  let previousNewFiber: Fiber | null = null;
  let oldFiber = currentFirstChild;
  let lastPlacedIndex = 0;
  let newIdx = 0;
  let nextOldFiber = null;

  // First pass: handle updates and deletions
  for (; oldFiber !== null && newIdx < newChildren.length; newIdx++) {
    if (oldFiber.index > newIdx) {
      nextOldFiber = oldFiber;
      oldFiber = null;
    } else {
      nextOldFiber = oldFiber.sibling;
    }

    const newFiber = updateSlot(
      returnFiber,
      oldFiber,
      newChildren[newIdx],
      lanes,
    );

    if (newFiber === null) {
      // Couldn't reuse - break out of first pass
      if (oldFiber === null) {
        oldFiber = nextOldFiber;
      }
      break;
    }

    if (shouldTrackSideEffects) {
      if (oldFiber && newFiber.alternate === null) {
        // Couldn't reuse existing fiber - mark for deletion
        deleteChild(returnFiber, oldFiber);
      }
    }

    lastPlacedIndex = placeChild(newFiber, lastPlacedIndex, newIdx);
    
    // Build the new child list
    if (previousNewFiber === null) {
      resultingFirstChild = newFiber;
    } else {
      previousNewFiber.sibling = newFiber;
    }
    previousNewFiber = newFiber;
    oldFiber = nextOldFiber;
  }

  if (newIdx === newChildren.length) {
    // Processed all new children - delete remaining old children
    deleteRemainingChildren(returnFiber, oldFiber);
    return resultingFirstChild;
  }

  if (oldFiber === null) {
    // No more old children - create remaining new children
    for (; newIdx < newChildren.length; newIdx++) {
      const newFiber = createChild(returnFiber, newChildren[newIdx], lanes);
      if (newFiber === null) {
        continue;
      }
      lastPlacedIndex = placeChild(newFiber, lastPlacedIndex, newIdx);
      if (previousNewFiber === null) {
        resultingFirstChild = newFiber;
      } else {
        previousNewFiber.sibling = newFiber;
      }
      previousNewFiber = newFiber;
    }
    return resultingFirstChild;
  }

  // Handle moves and complex reordering (key-based reconciliation)
  const existingChildren = mapRemainingChildren(returnFiber, oldFiber);

  for (; newIdx < newChildren.length; newIdx++) {
    const newFiber = updateFromMap(
      existingChildren,
      returnFiber,
      newIdx,
      newChildren[newIdx],
      lanes,
    );
    
    if (newFiber !== null) {
      if (shouldTrackSideEffects) {
        if (newFiber.alternate !== null) {
          // Remove from the map since we're reusing it
          existingChildren.delete(
            newFiber.key === null ? newIdx : newFiber.key,
          );
        }
      }
      lastPlacedIndex = placeChild(newFiber, lastPlacedIndex, newIdx);
      if (previousNewFiber === null) {
        resultingFirstChild = newFiber;
      } else {
        previousNewFiber.sibling = newFiber;
      }
      previousNewFiber = newFiber;
    }
  }

  if (shouldTrackSideEffects) {
    // Delete any remaining children that weren't reused
    existingChildren.forEach(child => deleteChild(returnFiber, child));
  }

  return resultingFirstChild;
}
```

## The Role of Keys

Keys are crucial for efficient reconciliation, especially in lists. They help React identify which items have changed, been added, or removed.

### Without Keys

```javascript
// Before
[
  <li>Apple</li>,
  <li>Banana</li>,
  <li>Cherry</li>
]

// After (inserting "Apricot" at position 1)
[
  <li>Apple</li>,
  <li>Apricot</li>,
  <li>Banana</li>,
  <li>Cherry</li>
]
```

Without keys, React reconciles by position:
- Position 0: `Apple` → `Apple` (reuse)
- Position 1: `Banana` → `Apricot` (update text)
- Position 2: `Cherry` → `Banana` (update text)
- Position 3: (none) → `Cherry` (create new)

This results in 3 DOM updates instead of 1 insertion!

### With Keys

```javascript
// Before
[
  <li key="apple">Apple</li>,
  <li key="banana">Banana</li>,
  <li key="cherry">Cherry</li>
]

// After
[
  <li key="apple">Apple</li>,
  <li key="apricot">Apricot</li>,
  <li key="banana">Banana</li>,
  <li key="cherry">Cherry</li>
]
```

With keys, React can identify:
- `apple`: stays in position (no change)
- `apricot`: new item (insert)
- `banana`: moved from position 1 to 2 (move)
- `cherry`: moved from position 2 to 3 (move)

This results in 1 insertion and 2 moves - much more efficient!

### Key-Based Reconciliation Algorithm

When keys are present, React uses a more sophisticated algorithm:

```javascript
function updateSlot(
  returnFiber: Fiber,
  oldFiber: Fiber | null,
  newChild: any,
  lanes: Lanes,
): Fiber | null {
  const key = oldFiber !== null ? oldFiber.key : null;

  if (typeof newChild === 'object' && newChild !== null) {
    switch (newChild.$$typeof) {
      case REACT_ELEMENT_TYPE: {
        if (newChild.key === key) {
          // Keys match - try to update
          return updateElement(returnFiber, oldFiber, newChild, lanes);
        } else {
          // Keys don't match - can't reuse
          return null;
        }
      }
    }
  }

  return null;
}

function updateElement(
  returnFiber: Fiber,
  current: Fiber | null,
  element: ReactElement,
  lanes: Lanes,
): Fiber {
  const elementType = element.type;

  if (current !== null) {
    if (current.elementType === elementType) {
      // Same type - reuse fiber with new props
      const existing = useFiber(current, element.props);
      existing.ref = coerceRef(returnFiber, current, element);
      existing.return = returnFiber;
      return existing;
    }
  }

  // Different type or no current fiber - create new
  const created = createFiberFromElement(element, returnFiber.mode, lanes);
  created.ref = coerceRef(returnFiber, current, element);
  created.return = returnFiber;
  return created;
}
```

## Fiber Reuse vs Recreation

React's decision to reuse or recreate Fibers follows these rules:

### Reuse Conditions

A Fiber can be reused when:
1. **Same key** (or both null)
2. **Same element type** (component function, class, or HTML tag)
3. **Compatible ref** (can be updated)

### Recreation Triggers

A new Fiber is created when:
1. **Different key**
2. **Different element type**
3. **No existing Fiber to compare against**

### The `useFiber` Function

When React decides to reuse a Fiber, it uses the `useFiber` function:

```javascript
function useFiber(fiber: Fiber, pendingProps: mixed): Fiber {
  // Create work-in-progress fiber from current fiber
  const clone = createWorkInProgress(fiber, pendingProps);
  clone.index = 0;
  clone.sibling = null;
  return clone;
}

function createWorkInProgress(current: Fiber, pendingProps: any): Fiber {
  let workInProgress = current.alternate;
  
  if (workInProgress === null) {
    // Create new work-in-progress fiber
    workInProgress = createFiber(
      current.tag,
      pendingProps,
      current.key,
      current.mode,
    );
    workInProgress.elementType = current.elementType;
    workInProgress.type = current.type;
    workInProgress.stateNode = current.stateNode;
    
    workInProgress.alternate = current;
    current.alternate = workInProgress;
  } else {
    // Reuse existing work-in-progress fiber
    workInProgress.pendingProps = pendingProps;
    workInProgress.type = current.type;
    
    // Reset side-effect flags
    workInProgress.flags = NoFlags;
    workInProgress.subtreeFlags = NoFlags;
    workInProgress.deletions = null;
  }
  
  // Copy state and other properties
  workInProgress.child = current.child;
  workInProgress.memoizedProps = current.memoizedProps;
  workInProgress.memoizedState = current.memoizedState;
  workInProgress.updateQueue = current.updateQueue;
  
  return workInProgress;
}
```

## Effect Flags and Placement

During reconciliation, React marks Fibers with effect flags to indicate what work needs to be done during the commit phase:

### Common Effect Flags

```javascript
const Flags = {
  NoFlags: 0,
  Placement: 2,        // Node needs to be inserted
  Update: 4,           // Node needs to be updated
  Deletion: 8,         // Node needs to be deleted
  ChildDeletion: 16,   // Child nodes need to be deleted
  ContentReset: 32,    // Text content needs to be reset
  Ref: 256,           // Ref needs to be updated
};
```

### Placement Logic

The `placeChild` function determines whether a Fiber needs to be moved:

```javascript
function placeChild(
  newFiber: Fiber,
  lastPlacedIndex: number,
  newIndex: number,
): number {
  newFiber.index = newIndex;
  
  if (!shouldTrackSideEffects) {
    // Not tracking side effects (e.g., initial mount)
    return lastPlacedIndex;
  }
  
  const current = newFiber.alternate;
  if (current !== null) {
    const oldIndex = current.index;
    if (oldIndex < lastPlacedIndex) {
      // This is a move
      newFiber.flags |= Placement;
      return lastPlacedIndex;
    } else {
      // This item can stay in place
      return oldIndex;
    }
  } else {
    // This is a new item
    newFiber.flags |= Placement;
    return lastPlacedIndex;
  }
}
```

## Performance Implications

Understanding reconciliation helps you write more performant React code:

### Best Practices

1. **Use stable keys**: Don't use array indices as keys for dynamic lists
2. **Avoid changing element types**: Don't conditionally render different components
3. **Keep component structure stable**: Avoid deeply nested conditional rendering
4. **Use React.memo wisely**: Prevent unnecessary reconciliation of expensive components

### Anti-Patterns

```javascript
// ❌ Bad: Using array index as key
{items.map((item, index) => 
  <Item key={index} data={item} />
)}

// ✅ Good: Using stable unique identifier
{items.map(item => 
  <Item key={item.id} data={item} />
)}

// ❌ Bad: Changing element types
{isLoading ? <Spinner /> : <Content />}

// ✅ Good: Consistent structure
<div>
  {isLoading && <Spinner />}
  {!isLoading && <Content />}
</div>
```

## Key Takeaways

1. **Reconciliation is about minimizing changes**: React tries to reuse as much as possible
2. **Keys are crucial for list performance**: They enable efficient reordering and updates
3. **Type stability matters**: Changing element types forces recreation
4. **Effect flags drive commit phase**: Reconciliation marks what needs to change
5. **Understanding the algorithm helps optimization**: Know when React will reuse vs recreate

## What's Next

Now that you understand how React efficiently updates the component tree, we'll dive into the hook system, starting with `useState`. This will show you how React manages component state, processes updates, and integrates hooks with the reconciliation process.

Understanding hooks is crucial because they're the primary way modern React applications manage state and side effects, and they're deeply integrated with the Fiber architecture and reconciliation algorithm.

---

**Chapter Navigation**
- **Previous**: [Chapter 5: Re-rendering and Updates](05-re-rendering.md)
- **Next**: [Chapter 7: useState Hook](07-usestate-hook.md)
