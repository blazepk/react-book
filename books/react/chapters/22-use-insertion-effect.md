# Chapter 22: useInsertionEffect Internals

## Prerequisites
- Chapter 8 (Effects)
- Chapter 4 (Commit phases)

## Knowledge Check
- When do insertion effects run?
- Why are they useful for CSS-in-JS libraries?

## How This Connects
useInsertionEffect runs right before DOM mutations in the commit, enabling libraries to inject styles deterministically before nodes are inserted/updated.

## Timing
- Runs before mutation effects in commit
- Synchronous; should be minimal

## Internals (high level)
- Marked with Insertion effect tag in hooks
- commitRoot processes insertion effects first

## Code Sketch
```javascript
function commitRootImpl(root) {
  // Insertion effects (e.g., style injection) happen before DOM mutations
  commitInsertionEffects(root, finishedWork);
  commitMutationEffects(root, finishedWork);
  commitLayoutEffects(root, finishedWork);
  schedulePassiveEffects();
}
```

## Usage Guidance
- Keep insertion effects tiny and synchronous
- Use for registering stylesheets or critical style rules

## Debugging Strategies
- Instrument insertion effect list to confirm ordering
- Verify style nodes exist before child nodes are placed

## Exercises
1) Implement a tiny CSS-in-JS injector using useInsertionEffect.
2) Compare FOUC risk with/without insertion effects.


## From the Source
- content/jser.dev/react/how-useinsertioneffect-works-internally-*.content.md
- content/jser.dev/react/how-commit-insertion-effects-work-*.content.md

