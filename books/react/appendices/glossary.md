# Appendix D: Glossary

- Fiber: A lightweight unit of work representing a React element in the tree
- Lane: Bitmask representing priority/category of work
- childLanes: Aggregated lanes of a fiber's subtree
- Work-in-progress (WIP): The alternate fiber tree being built for the next render
- Reconciliation: The process of computing the minimal set of changes
- Commit: Phase where changes are applied to the host environment
- Passive Effects: Effects scheduled to run after commit (useEffect)
- Layout Effects: Effects that run synchronously after DOM mutations
- Transition: A non-urgent update that can be interrupted/deferred
- Offscreen: Internal component used to hide/show content without unmounting
- Suspense Boundary: A component that can show a fallback when children suspend

