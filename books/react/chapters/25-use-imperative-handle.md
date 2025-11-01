# Chapter 25: useImperativeHandle Internals

## Prerequisites
- Refs and forwardRef basics

## Knowledge Check
- When are imperative handles created and updated?

## How This Connects
useImperativeHandle customizes the value exposed via ref for a component, connected with forwardRef and committed during layout.

## Internals Overview
- mountImperativeHandle/updateImperativeHandle
- Effect registers ref.current with returned object
- Stable deps required to avoid re-creating handles

## Sketch
```javascript
function mountImperativeHandle(ref, create, deps) {
  // During commit layout phase, assign ref.current = create();
  // On deps change, cleanup and reassign
}
```

## Debugging Strategies
- Inspect ref.current during layout vs passive timing
- Verify deps prevent unnecessary handle recreation

## Exercises
1) Implement a component exposing focus() via useImperativeHandle and forwardRef.



## From the Source
- content/jser.dev/react/how-useimperativehandle-works-internally-*.content.md
- content/jser.dev/react/how-forwardref-works-internally-*.content.md
