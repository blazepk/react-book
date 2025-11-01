# Chapter 23: useId Internals

## Prerequisites
- Chapter 4 (Initial mount)
- Chapter 19 (Hydration)

## Knowledge Check
- How does useId ensure consistent IDs across server and client?

## How This Connects
useId generates tree-stable IDs that match between SSR and the client during hydration using a stacked tree-structure encoding.

## Internals Overview
- Tree ID stack: pushTreeId()/getTreeId()
- mountId()/updateId() produce consistent IDs per position

## Sketch
```javascript
// Conceptual
function mountId() {
  const treeId = getTreeId();
  return treeId + ':' + localCounter++;
}
```

## SSR/Hydration
- Server encodes positions; client reproduces same traversal -> same IDs
- Prevents mismatch warnings and re-layout

## Debugging Strategies
- Log generated IDs on server and client; verify match

## Exercises
1) Re-implement a tree-based id generator and verify SSR/CSR match on hydration.



## From the Source
- content/jser.dev/react/how-useid-works-internally-*.content.md
- content/jser.dev/react/how-ssr-hydration-encodes-tree-ids-*.content.md
