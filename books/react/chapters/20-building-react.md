# Chapter 20: Building Your Own React

## Learning Objectives

By the end of this chapter, you will understand:
- How to implement a minimal React clone from scratch
- The core reconciliation algorithm implementation
- Basic hook system architecture
- Simple scheduler and work loop design
- React's fundamental design decisions and trade-offs

## Introduction

After exploring React's internals throughout this book, we'll now build our own minimal React implementation. This will solidify your understanding of React's core concepts and demonstrate how all the pieces fit together.

Our implementation will include:
- Basic JSX rendering
- Component lifecycle
- Simple reconciliation
- useState and useEffect hooks
- Basic scheduling

## Project Setup

Let's start with a basic project structure:

```javascript
// mini-react/
├── src/
│   ├── createElement.js
│   ├── reconciler.js
│   ├── scheduler.js
│   ├── hooks.js
│   └── index.js
├── examples/
│   └── counter.html
└── package.json
```

## 1. Creating Elements (JSX)

First, let's implement `createElement` to handle JSX:

```javascript
// src/createElement.js
function createElement(type, props, ...children) {
  return {
    type,
    props: {
      ...props,
      children: children.map(child =>
        typeof child === "object" ? child : createTextElement(child)
      ),
    },
  };
}

function createTextElement(text) {
  return {
    type: "TEXT_ELEMENT",
    props: {
      nodeValue: text,
      children: [],
    },
  };
}

export { createElement };
```

This creates a virtual DOM structure similar to React's elements.

## 2. Basic Reconciler

Now let's implement the core reconciliation logic:

```javascript
// src/reconciler.js
let nextUnitOfWork = null;
let wipRoot = null;
let currentRoot = null;
let deletions = null;

function createDom(fiber) {
  const dom = fiber.type === "TEXT_ELEMENT"
    ? document.createTextNode("")
    : document.createElement(fiber.type);

  updateDom(dom, {}, fiber.props);
  return dom;
}

function updateDom(dom, prevProps, nextProps) {
  // Remove old or changed event listeners
  Object.keys(prevProps)
    .filter(isEvent)
    .filter(key => !(key in nextProps) || isNew(prevProps, nextProps)(key))
    .forEach(name => {
      const eventType = name.toLowerCase().substring(2);
      dom.removeEventListener(eventType, prevProps[name]);
    });

  // Remove old properties
  Object.keys(prevProps)
    .filter(isProperty)
    .filter(isGone(prevProps, nextProps))
    .forEach(name => {
      dom[name] = "";
    });

  // Set new or changed properties
  Object.keys(nextProps)
    .filter(isProperty)
    .filter(isNew(prevProps, nextProps))
    .forEach(name => {
      dom[name] = nextProps[name];
    });

  // Add event listeners
  Object.keys(nextProps)
    .filter(isEvent)
    .filter(isNew(prevProps, nextProps))
    .forEach(name => {
      const eventType = name.toLowerCase().substring(2);
      dom.addEventListener(eventType, nextProps[name]);
    });
}

const isEvent = key => key.startsWith("on");
const isProperty = key => key !== "children" && !isEvent(key);
const isNew = (prev, next) => key => prev[key] !== next[key];
const isGone = (prev, next) => key => !(key in next);

function commitRoot() {
  deletions.forEach(commitWork);
  commitWork(wipRoot.child);
  currentRoot = wipRoot;
  wipRoot = null;
}

function commitWork(fiber) {
  if (!fiber) return;

  let domParentFiber = fiber.parent;
  while (!domParentFiber.dom) {
    domParentFiber = domParentFiber.parent;
  }
  const domParent = domParentFiber.dom;

  if (fiber.effectTag === "PLACEMENT" && fiber.dom != null) {
    domParent.appendChild(fiber.dom);
  } else if (fiber.effectTag === "UPDATE" && fiber.dom != null) {
    updateDom(fiber.dom, fiber.alternate.props, fiber.props);
  } else if (fiber.effectTag === "DELETION") {
    commitDeletion(fiber, domParent);
  }

  commitWork(fiber.child);
  commitWork(fiber.sibling);
}

function commitDeletion(fiber, domParent) {
  if (fiber.dom) {
    domParent.removeChild(fiber.dom);
  } else {
    commitDeletion(fiber.child, domParent);
  }
}

function render(element, container) {
  wipRoot = {
    dom: container,
    props: {
      children: [element],
    },
    alternate: currentRoot,
  };
  deletions = [];
  nextUnitOfWork = wipRoot;
}

function workLoop(deadline) {
  let shouldYield = false;
  while (nextUnitOfWork && !shouldYield) {
    nextUnitOfWork = performUnitOfWork(nextUnitOfWork);
    shouldYield = deadline.timeRemaining() < 1;
  }

  if (!nextUnitOfWork && wipRoot) {
    commitRoot();
  }

  requestIdleCallback(workLoop);
}

requestIdleCallback(workLoop);

function performUnitOfWork(fiber) {
  const isFunctionComponent = fiber.type instanceof Function;
  if (isFunctionComponent) {
    updateFunctionComponent(fiber);
  } else {
    updateHostComponent(fiber);
  }

  if (fiber.child) {
    return fiber.child;
  }
  let nextFiber = fiber;
  while (nextFiber) {
    if (nextFiber.sibling) {
      return nextFiber.sibling;
    }
    nextFiber = nextFiber.parent;
  }
}

function updateFunctionComponent(fiber) {
  wipFiber = fiber;
  hookIndex = 0;
  wipFiber.hooks = [];
  const children = [fiber.type(fiber.props)];
  reconcileChildren(fiber, children);
}

function updateHostComponent(fiber) {
  if (!fiber.dom) {
    fiber.dom = createDom(fiber);
  }
  reconcileChildren(fiber, fiber.props.children);
}

function reconcileChildren(wipFiber, elements) {
  let index = 0;
  let oldFiber = wipFiber.alternate && wipFiber.alternate.child;
  let prevSibling = null;

  while (index < elements.length || oldFiber != null) {
    const element = elements[index];
    let newFiber = null;

    const sameType = oldFiber && element && element.type === oldFiber.type;

    if (sameType) {
      newFiber = {
        type: oldFiber.type,
        props: element.props,
        dom: oldFiber.dom,
        parent: wipFiber,
        alternate: oldFiber,
        effectTag: "UPDATE",
      };
    }
    if (element && !sameType) {
      newFiber = {
        type: element.type,
        props: element.props,
        dom: null,
        parent: wipFiber,
        alternate: null,
        effectTag: "PLACEMENT",
      };
    }
    if (oldFiber && !sameType) {
      oldFiber.effectTag = "DELETION";
      deletions.push(oldFiber);
    }

    if (oldFiber) {
      oldFiber = oldFiber.sibling;
    }

    if (index === 0) {
      wipFiber.child = newFiber;
    } else if (element) {
      prevSibling.sibling = newFiber;
    }

    prevSibling = newFiber;
    index++;
  }
}

export { render };
```

## 3. Hook System

Let's implement basic hooks:

```javascript
// src/hooks.js
let wipFiber = null;
let hookIndex = null;

function useState(initial) {
  const oldHook = wipFiber.alternate &&
    wipFiber.alternate.hooks &&
    wipFiber.alternate.hooks[hookIndex];
  
  const hook = {
    state: oldHook ? oldHook.state : initial,
    queue: [],
  };

  const actions = oldHook ? oldHook.queue : [];
  actions.forEach(action => {
    hook.state = action(hook.state);
  });

  const setState = action => {
    hook.queue.push(action);
    wipRoot = {
      dom: currentRoot.dom,
      props: currentRoot.props,
      alternate: currentRoot,
    };
    nextUnitOfWork = wipRoot;
    deletions = [];
  };

  wipFiber.hooks.push(hook);
  hookIndex++;
  return [hook.state, setState];
}

function useEffect(callback, deps) {
  const oldHook = wipFiber.alternate &&
    wipFiber.alternate.hooks &&
    wipFiber.alternate.hooks[hookIndex];

  const hasChanged = oldHook
    ? !deps || deps.some((dep, i) => dep !== oldHook.deps[i])
    : true;

  const hook = {
    callback: hasChanged ? callback : null,
    deps,
    cleanup: oldHook ? oldHook.cleanup : null,
  };

  if (hasChanged && oldHook && oldHook.cleanup) {
    oldHook.cleanup();
  }

  wipFiber.hooks.push(hook);
  hookIndex++;
}

// Run effects after commit
function commitEffects() {
  function runEffects(fiber) {
    if (!fiber) return;
    
    if (fiber.hooks) {
      fiber.hooks.forEach(hook => {
        if (hook.callback) {
          hook.cleanup = hook.callback();
        }
      });
    }
    
    runEffects(fiber.child);
    runEffects(fiber.sibling);
  }
  
  runEffects(currentRoot);
}

export { useState, useEffect, commitEffects };
```

## 4. Putting It All Together

```javascript
// src/index.js
import { createElement } from './createElement.js';
import { render } from './reconciler.js';
import { useState, useEffect } from './hooks.js';

const MiniReact = {
  createElement,
  render,
  useState,
  useEffect,
};

export default MiniReact;
```

## 5. Example Usage

```html
<!-- examples/counter.html -->
<!DOCTYPE html>
<html>
<head>
  <title>Mini React Counter</title>
</head>
<body>
  <div id="root"></div>
  
  <script type="module">
    import MiniReact from '../src/index.js';
    
    const { createElement: h, render, useState, useEffect } = MiniReact;
    
    function Counter() {
      const [count, setCount] = useState(0);
      const [name, setName] = useState("World");
      
      useEffect(() => {
        console.log(`Count changed to: ${count}`);
      }, [count]);
      
      return h("div", null,
        h("h1", null, `Hello ${name}!`),
        h("p", null, `Count: ${count}`),
        h("button", {
          onClick: () => setCount(c => c + 1)
        }, "Increment"),
        h("button", {
          onClick: () => setCount(c => c - 1)
        }, "Decrement"),
        h("input", {
          value: name,
          onInput: (e) => setName(e.target.value)
        })
      );
    }
    
    function App() {
      return h("div", null,
        h("h1", null, "Mini React App"),
        h(Counter)
      );
    }
    
    const container = document.getElementById("root");
    render(h(App), container);
  </script>
</body>
</html>
```

## Key Design Decisions

### 1. Fiber-like Architecture
Our implementation uses a fiber-like structure for interruptible rendering:

```javascript
const fiber = {
  type: 'div',           // Component type
  props: {...},          // Props including children
  dom: domNode,          // Associated DOM node
  parent: parentFiber,   // Parent fiber
  child: childFiber,     // First child
  sibling: siblingFiber, // Next sibling
  alternate: oldFiber,   // Previous version
  effectTag: 'UPDATE',   // What to do with this fiber
};
```

### 2. Work Loop with Time Slicing
We use `requestIdleCallback` to yield control back to the browser:

```javascript
function workLoop(deadline) {
  let shouldYield = false;
  while (nextUnitOfWork && !shouldYield) {
    nextUnitOfWork = performUnitOfWork(nextUnitOfWork);
    shouldYield = deadline.timeRemaining() < 1;
  }
  // Continue in next frame if needed
  requestIdleCallback(workLoop);
}
```

### 3. Reconciliation Strategy
Our reconciliation is simplified but follows React's principles:

- **Type comparison**: Same type = update, different type = replace
- **Key-based matching**: Not implemented (would be next enhancement)
- **Effect tags**: Track what operations to perform during commit

### 4. Hook Implementation
Hooks rely on call order and fiber association:

```javascript
// Hooks are stored in order on the fiber
wipFiber.hooks = [hook1, hook2, hook3];

// Hook index tracks current position
hookIndex = 0; // useState call
hookIndex = 1; // useEffect call
hookIndex = 2; // another hook call
```

## Limitations and Improvements

### Current Limitations

1. **No key-based reconciliation**: Lists don't reconcile efficiently
2. **No error boundaries**: Errors crash the entire app
3. **No context system**: No way to pass data through component tree
4. **No refs**: Can't access DOM nodes directly
5. **No lifecycle methods**: Only hooks are supported
6. **No portals**: Can't render outside the root container

### Potential Improvements

1. **Add key support**:
```javascript
function reconcileChildren(wipFiber, elements) {
  // Group by keys for efficient reconciliation
  const elementsByKey = new Map();
  const oldFibersByKey = new Map();
  // ... implement key-based matching
}
```

2. **Add error boundaries**:
```javascript
function handleError(fiber, error) {
  let boundary = fiber.parent;
  while (boundary && !boundary.errorBoundary) {
    boundary = boundary.parent;
  }
  if (boundary) {
    boundary.error = error;
    // Re-render with error state
  }
}
```

3. **Add context system**:
```javascript
function createContext(defaultValue) {
  return {
    Provider: ({ value, children }) => {
      // Store value in fiber tree
      return children;
    },
    Consumer: ({ children }) => {
      // Read value from fiber tree
      return children(value);
    }
  };
}
```

## Performance Considerations

### 1. Batching Updates
Our implementation automatically batches updates within the same event:

```javascript
function handleClick() {
  setCount(c => c + 1);  // Batched
  setName("New name");   // Batched
  // Only one re-render occurs
}
```

### 2. Shallow Comparison
We use reference equality for props comparison:

```javascript
const sameType = oldFiber && element && element.type === oldFiber.type;
```

For better performance, implement deep comparison for props.

### 3. Memory Management
Our implementation creates new fibers for each render. In production:

- Reuse fiber objects when possible
- Implement object pooling for frequently created objects
- Clean up references to prevent memory leaks

## Testing Your Implementation

Create test cases to verify functionality:

```javascript
// Test basic rendering
function testBasicRender() {
  const container = document.createElement('div');
  render(h('div', null, 'Hello'), container);
  console.assert(container.innerHTML === '<div>Hello</div>');
}

// Test state updates
function testStateUpdate() {
  let setState;
  function TestComponent() {
    const [count, setCount] = useState(0);
    setState = setCount;
    return h('div', null, count.toString());
  }
  
  const container = document.createElement('div');
  render(h(TestComponent), container);
  console.assert(container.innerHTML === '<div>0</div>');
  
  setState(1);
  // Wait for next frame
  setTimeout(() => {
    console.assert(container.innerHTML === '<div>1</div>');
  }, 0);
}
```

## Key Takeaways

1. **React's core is surprisingly simple**: The fundamental concepts can be implemented in a few hundred lines
2. **Fiber enables concurrency**: The fiber architecture allows for interruptible rendering
3. **Hooks are order-dependent**: Hook implementation relies on consistent call order
4. **Reconciliation is the heart**: Efficiently updating the DOM is React's main value proposition
5. **Scheduling enables responsiveness**: Breaking work into chunks keeps the UI responsive

## What You've Learned

By building this mini React, you've implemented:

- **Virtual DOM**: Representing UI as JavaScript objects
- **Reconciliation**: Efficiently updating the real DOM
- **Fiber architecture**: Interruptible rendering with work units
- **Hook system**: Stateful logic in function components
- **Scheduling**: Time-sliced rendering for responsiveness

This foundation gives you deep insight into how React works internally and prepares you to contribute to React or build your own UI frameworks.

## Conclusion

Congratulations! You've completed your journey through React's internals and built your own React implementation. You now understand:

- How React's architecture enables its features
- Why certain design decisions were made
- How to debug React applications effectively
- How to optimize React performance
- How to build your own UI framework

This knowledge will make you a more effective React developer and give you the confidence to tackle complex React applications and contribute to the React ecosystem.

---

**Chapter Navigation**
- **Previous**: [Chapter 19: Hydration Process](19-hydration-process.md)
- **Next**: [Appendix A: Debugging Guide](../appendices/debugging.md)
