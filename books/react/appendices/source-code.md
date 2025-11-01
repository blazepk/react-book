# Appendix C: React Source Code Guide

## Repository Structure (Key Areas)
- packages/react-reconciler: Reconciler (Fiber, work loops)
- packages/react-dom: DOM renderer (commit to DOM, events)
- packages/scheduler: Cooperative scheduler
- packages/react: Public API
- packages/react-server-dom-webpack: RSC server/client

## Reading Tips
- Start from public API and trace into reconciler
- Use search for function names seen in stack traces (e.g., beginWork)
- Follow flags/lanes through code paths
- Compare "new" vs "old" variant files for historical context

## Navigation Landmarks
- ReactFiberWorkLoop.new.js: render/commit loops
- ReactFiberBeginWork.new.js: beginWork logic per component type
- ReactFiberCompleteWork.new.js: completeWork DOM preparation
- ReactFiberHooks.new.js: hooks mount/update
- ReactFiberLane.js: lane operations
- ReactDOMHostConfig.js: host operations

## Contribution Notes
- Run tests locally; keep PRs focused
- Include reproductions for behavior changes
- Link to RFCs for feature-level changes

