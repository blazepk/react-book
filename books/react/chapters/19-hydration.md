# Chapter 19: Hydration

## Prerequisites
- Chapters 4 (Initial Mount), 13 (Suspense), 18 (Server Components)

## Knowledge Check (Before You Proceed)
- What is hydration vs client rendering?
- How does React handle mismatches during hydration?

## How This Connects
Hydration attaches React's event system and fiber tree to existing server-rendered DOM, enabling interactivity without re-rendering everything.

## Overview
- Preparing to hydrate
- Walking the existing DOM
- Handling mismatches
- Progressive and selective hydration (with Suspense)

## Code Excerpt: prepareToHydrateHostInstance
```javascript
function prepareToHydrateHostInstance(instance, type, props) {
  // Claim server-rendered DOM node for this fiber
  // Attach event listeners, check attributes
  // Return true if updates are needed
}
```

## Code Excerpt: Pop Hydration State
```javascript
function popHydrationState(workInProgress) {
  // Move hydration cursor to the next DOM node
  // Verify the structure matches expected children
}
```

## Mismatch Handling
- React may try to patch attributes/text
- In severe mismatches, it discards mismatched subtree and re-renders client side

## Progressive/Selective Hydration
- Suspense boundaries allow hydrating critical parts first
- Non-critical subtrees can be hydrated lazily when interacted with

## Visual: Hydration Cursor
```
DOM: <div> <h1/> <p/> </div>
            ^ cursor
Fiber: div -> h1 -> p

popHydrationState advances the cursor as each host fiber is matched
```

## Debugging Strategies
- Enable hydration warnings in development
- Inspect mismatches in console; verify server/client markup agree

## Exercises
1. Build a simple SSR app and observe hydration logs
2. Add a Suspense boundary and lazily hydrate its subtree on interaction



## Suspense Hydration
- Server serializes Suspense boundaries with comment nodes and markers
- mountDehydratedSuspenseComponent() can schedule a follow-up render
- On ping (promise resolved), boundary resumes and replaces fallback with primary

### Visual
```
<!--$?--> fallback <!--/$-->
<!--$--> primary content stream <!--/$-->
```

### Debugging
- Inspect serialized comment markers in server HTML
- Trace updateSuspenseComponent() branches for dehydrated vs hydrated paths


## From the Source
- content/jser.dev/react/how-basic-hydration-works-internally-*.content.md
- content/jser.dev/react/how-suspense-hydration-works-internally-*.content.md
