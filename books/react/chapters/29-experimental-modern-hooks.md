# Chapter 29: Experimental and Modern Hooks (use, useEffectEvent, useOptimistic)

## Prerequisites
- Chapters 7–12 (Hooks and Concurrency)

## Knowledge Check
- What contract does use() assume about values?

## How This Connects
Recent/experimental hooks extend React’s data-fetching and ergonomics model. Treat these as evolving; verify current docs for stability.

## use() (Thenables)
- Suspends when given a Thenable that isn’t yet resolved
- Integrates with Suspense boundaries and streaming
- Caveat: cannot unwrap immediately in some contexts (see source)

## useEffectEvent
- Event-like function preventing reactive dependency pitfalls
- Mounted/updated via specialized event hook internals

## useOptimistic
- Helper for optimistic UI updates
- mountOptimistic/updateOptimistic; interacts with transitions

## Guidance
- Favor stable APIs in production
- Cross-check with react.dev for latest semantics

## Exercises
1) Recreate a tiny use() by throwing Thenables from read function and catching under Suspense.



## From the Source
- content/jser.dev/react/how-use-thenable-hook-works-internally-*.content.md
- content/jser.dev/react/how-useeffectevent-works-internally-*.content.md
- content/jser.dev/react/how-useoptimistic-works-internally-*.content.md
