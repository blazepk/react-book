# Chapter 27: Portals Internals

## Prerequisites
- Chapter 4 (Commit phase)
- Reconciliation of host components

## Knowledge Check
- Where does React insert DOM for a Portal?

## How This Connects
Portals render children into a different DOM container than the parent, while preserving React’s event system semantics.

## Internals Overview
- createPortal() returns REACT_PORTAL_TYPE element
- Reconciliation handles portal elements specially
- commitPlacement inserts into portal container

## Sketch
```javascript
// Conceptual
const portal = createPortal(children, container);
// During commitPlacement, container is portal container, not parent DOM
```

## Event Semantics
- Events still bubble through React’s synthetic event system
- DOM containment differs from React tree containment


## Visual
```
React Tree:       DOM Tree:
Parent            <div id="root">
  └─ Portal ---->   ...
                  <div id="portal-root">  <-- insertion target
                    (children here)
                  </div>
```

## From the Source
- content/jser.dev/react/how-react-portal-works-internally-*.content.md

## Debugging Strategies
- Inspect target container in commit placement
- Verify event propagation with nested portals

## Exercises
1) Build a tooltip using Portal and inspect DOM vs Fiber tree relationships.

