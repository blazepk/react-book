# Chapter 24: useSyncExternalStore Internals

## Prerequisites
- Chapter 11 (Lanes)
- Familiar with external stores (Redux-like)

## Knowledge Check
- How does React prevent tearing with external stores?

## How This Connects
useSyncExternalStore provides a consistent snapshot and subscription protocol that works with concurrent rendering.

## API
```javascript
const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot?)
```

## Internals Overview
- mountSyncExternalStore/updateSyncExternalStore hooks
- subscribe() wiring; unsubscribe on unmount
- Consistency check during concurrent renders

## Algorithm
1) Read snapshot via getSnapshot()
2) Subscribe to store; on change, schedule update
3) During render, verify snapshot consistency; if changed, re-render with latest

## Debugging Strategies
- Assert snapshot equality around render
- Ensure subscribe triggers updates for all changes

## Exercises
1) Implement a tiny external store and integrate with useSyncExternalStore.



## From the Source
- content/jser.dev/react/how-use-sync-external-store-works-internally-*.content.md
- content/jser.dev/react/how-react-prevents-tearing-with-external-stores-*.content.md
