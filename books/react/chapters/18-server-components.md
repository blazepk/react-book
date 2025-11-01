# Chapter 18: React Server Components

## Learning Objectives

By the end of this chapter, you will understand:
- What React Server Components (RSC) are and why they exist
- How server and client components differ fundamentally
- The RSC rendering pipeline and serialization process
- How RSC integrates with Suspense and streaming
- The client-side hydration and chunk processing
- Performance benefits and architectural implications

## Introduction to React Server Components

React Server Components (RSC) represent a paradigm shift in how React applications are built. They allow components to run on the server, reducing bundle size, improving performance, and enabling direct access to server-side resources like databases and file systems.

```javascript
// Server Component - runs on server
async function BlogPost({ id }) {
  const post = await db.posts.findById(id); // Direct database access
  return (
    <article>
      <h1>{post.title}</h1>
      <p>{post.content}</p>
      <Comments postId={id} />
    </article>
  );
}

// Client Component - runs in browser
'use client';
function Comments({ postId }) {
  const [comments, setComments] = useState([]);
  // Interactive functionality
  return <CommentList comments={comments} />;
}
```

### Key Concepts:

1. **Server Components**: Run on the server, can access server resources
2. **Client Components**: Run in the browser, can use hooks and interactivity
3. **Shared Components**: Can run in both environments
4. **Serialization**: Server output is serialized and sent to client
5. **Streaming**: Results can be streamed as they become available

## Server vs Client Components

### Server Components Characteristics

**Capabilities:**
- Direct access to server resources (databases, file systems)
- Can import server-only modules
- Reduced bundle size (code doesn't ship to client)
- Automatic code splitting
- Better SEO and initial page load

**Limitations:**
- Cannot use state or effects
- Cannot use browser-only APIs
- Cannot use event handlers
- Cannot use context (except for special server contexts)

```javascript
// ✅ Valid Server Component
async function UserProfile({ userId }) {
  const user = await database.users.findById(userId);
  const posts = await database.posts.findByUserId(userId);

  return (
    <div>
      <h1>{user.name}</h1>
      <PostList posts={posts} />
    </div>
  );
}

// ❌ Invalid Server Component
function UserProfile({ userId }) {
  const [user, setUser] = useState(null); // ❌ Cannot use state

  useEffect(() => { // ❌ Cannot use effects
    fetchUser(userId).then(setUser);
  }, [userId]);

  return <div onClick={handleClick}>{user?.name}</div>; // ❌ Cannot use event handlers
}
```

### Client Components Characteristics

**Capabilities:**
- Full React features (hooks, state, effects)
- Browser APIs access
- Event handlers and interactivity
- Context providers and consumers

**Limitations:**
- Cannot directly access server resources
- Code ships to client (larger bundle)
- Cannot import server-only modules

```javascript
'use client';

// ✅ Valid Client Component
function InteractiveCounter() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    document.title = `Count: ${count}`;
  }, [count]);

  return (
    <button onClick={() => setCount(c => c + 1)}>
      Count: {count}
    </button>
  );
}
```

## RSC Rendering Pipeline

### 1. Server-Side Rendering Process

The RSC rendering process involves several key steps:

```javascript
// Simplified RSC rendering pipeline
function renderToPipeableStream(
  model: ReactClientValue,
  webpackMap: ClientManifest,
  options?: Options
): PipeableStream {
  // Create request object to hold rendering state
  const request = createRequest(
    model,
    webpackMap,
    options?.onError,
    options?.context,
    options?.identifierPrefix
  );

  let hasStartedFlowing = false;
  startWork(request); // Begin rendering process

  return {
    pipe<T: Writable>(destination: T): T {
      if (hasStartedFlowing) {
        throw new Error("React currently only supports piping to one writable stream.");
      }
      hasStartedFlowing = true;
      startFlowing(request, destination);
      destination.on("drain", createDrainHandler(destination, request));
      return destination;
    },
    abort(reason: mixed) {
      abort(request, reason);
    },
  };
}
```

### 2. Request Object Structure

The request object manages the entire rendering process:

```javascript
type Request = {
  status: 'OPEN' | 'CLOSING' | 'CLOSED',
  fatalError: mixed | null,
  destination: Writable | null,
  bundlerConfig: ClientManifest,
  cache: Map<Function, mixed>,
  nextChunkId: number,              // Unique ID for chunks
  pendingChunks: number,            // Counter for pending work
  abortableTasks: Set<Task>,
  pingedTasks: Array<Task>,
  completedImportChunks: Array<Chunk>,  // Completed import chunks
  completedJSONChunks: Array<Chunk>,    // Completed JSON chunks
  completedErrorChunks: Array<Chunk>,   // Error chunks
  writtenSymbols: Map<symbol, number>,
  writtenClientReferences: Map<ClientReference, number>,
  writtenServerReferences: Map<ServerReference, number>,
  identifierPrefix: string,
  identifierCount: number,
  onError: (error: mixed) => void,
  toJSON: (key: string, value: ReactClientValue) => ReactJSONValue,
};
```

### 3. Work Scheduling and Processing

```javascript
function startWork(request: Request): void {
  if (supportsRequestStorage) {
    scheduleWork(() => requestStorage.run(request.cache, performWork, request));
  } else {
    scheduleWork(() => performWork(request));
  }
}

function scheduleWork(callback: () => void) {
  setImmediate(callback); // Schedule for next tick
}

function performWork(request: Request): void {
  const prevDispatcher = ReactCurrentDispatcher.current;
  const prevCache = getCurrentCache();
  ReactCurrentDispatcher.current = HooksDispatcher;
  setCurrentCache(request.cache);
  prepareToUseHooksForRequest(request);

  try {
    // Process pinged tasks (resumed from suspense)
    const pingedTasks = request.pingedTasks;
    request.pingedTasks = [];
    for (let i = 0; i < pingedTasks.length; i++) {
      const task = pingedTasks[i];
      retryTask(request, task);
    }

    // Flush completed chunks to destination
    if (request.destination !== null) {
      flushCompletedChunks(request, request.destination);
    }
  } catch (error) {
    logRecoverableError(request, error);
    fatalError(request, error);
  } finally {
    ReactCurrentDispatcher.current = prevDispatcher;
    setCurrentCache(prevCache);
    resetHooksForRequest();
  }
}
```

## Component Processing and Serialization

### 1. Task-Based Processing

RSC processes components as tasks:

```javascript
function retryTask(request: Request, task: Task): void {
  if (task.status !== PENDING) {
    return; // Task already completed
  }

  try {
    let value = task.model;
    if (typeof value === 'object' && value !== null) {
      if (value.$$typeof === REACT_ELEMENT_TYPE) {
        // Process React element
        value = attemptResolveElement(
          request,
          value.type,
          value.key,
          value.ref,
          value.props,
          null
        );
      }
    }

    // Serialize the resolved value
    const processedChunk = processModelChunk(request, task.id, value);
    request.completedJSONChunks.push(processedChunk);

    task.status = COMPLETED;
    request.pendingChunks--;

  } catch (thrownValue) {
    if (typeof thrownValue === 'object' && thrownValue !== null &&
        typeof thrownValue.then === 'function') {
      // Component suspended - wait for promise
      const ping = () => {
        const pingedTask = task;
        if (pingedTask.status === PENDING) {
          pingedTask.status = PENDING;
          request.pingedTasks.push(pingedTask);
          scheduleWork(() => performWork(request));
        }
      };
      thrownValue.then(ping, ping);
    } else {
      // Error occurred
      task.status = ERRORED;
      const errorChunk = createErrorChunk(request, task.id, thrownValue);
      request.completedErrorChunks.push(errorChunk);
      request.pendingChunks--;
    }
  }
}
```

### 2. Element Resolution

Different component types are handled differently:

```javascript
function attemptResolveElement(
  request: Request,
  type: any,
  key: null | React$Key,
  ref: mixed,
  props: any,
  prevThenableState: ThenableState | null,
): ReactJSONValue {
  if (typeof type === 'function') {
    if (isClientReference(type)) {
      // Client Component - serialize reference
      return serializeClientElement(type, key, ref, props);
    } else {
      // Server Component - render on server
      return renderServerComponent(request, type, props);
    }
  } else if (typeof type === 'string') {
    // Intrinsic HTML element
    return [REACT_ELEMENT_TYPE, type, key, props];
  } else if (typeof type === 'symbol') {
    // Built-in React components (Fragment, Suspense, etc.)
    return [REACT_ELEMENT_TYPE, type, key, props];
  }

  throw new Error(`Unsupported element type: ${typeof type}`);
}

function renderServerComponent(
  request: Request,
  Component: Function,
  props: any,
): ReactJSONValue {
  // Set up component context
  const prevThenableState = getThenableStateAfterSuspending();
  setThenableStateAfterSuspending(null);

  try {
    // Render the component
    const result = Component(props);

    if (typeof result === 'object' && result !== null &&
        typeof result.then === 'function') {
      // Component suspended
      throw result;
    }

    return result;
  } finally {
    setThenableStateAfterSuspending(prevThenableState);
  }
}
```

### 3. Serialization Process

The serialization process converts React elements to JSON:

```javascript
function resolveModelToJSON(
  request: Request,
  parent: {+[key: string | number]: ReactClientValue} | $ReadOnlyArray<ReactClientValue>,
  key: string,
  value: ReactClientValue,
): ReactJSONValue {
  switch (typeof value) {
    case 'string':
    case 'number':
    case 'boolean':
      return value;

    case 'object': {
      if (value === null) {
        return null;
      }

      if (value.$$typeof === REACT_ELEMENT_TYPE) {
        // React element - serialize with special marker
        return serializeReactElement(request, value);
      }

      if (value.$$typeof === REACT_LAZY_TYPE) {
        // Lazy component - create chunk reference
        const lazyId = request.nextChunkId++;
        const chunk = createLazyChunk(request, lazyId, value);
        request.completedJSONChunks.push(chunk);
        return serializeByValueID(lazyId);
      }

      if (typeof value.then === 'function') {
        // Promise - create pending chunk
        const promiseId = request.nextChunkId++;
        const chunk = createPendingChunk(request, promiseId, value);
        request.completedJSONChunks.push(chunk);
        return serializeByValueID(promiseId);
      }

      // Regular object - serialize recursively
      return value;
    }

    case 'function': {
      if (isClientReference(value)) {
        // Client component reference
        return serializeClientReference(request, value);
      }

      if (isServerReference(value)) {
        // Server action reference
        return serializeServerReference(request, value);
      }

      throw new Error('Functions cannot be serialized');
    }
  }

  return value;
}
```

## Streaming and Chunk Processing

### 1. Chunk Types

RSC uses different chunk types for different data:

```javascript
// JSON chunk - contains serialized data
function createJSONChunk(request: Request, id: number, json: string): Chunk {
  return {
    type: 'json',
    id,
    json,
  };
}

// Import chunk - contains client component imports
function createImportChunk(request: Request, id: number, clientReference: ClientReference): Chunk {
  const modulePath = getModulePath(clientReference);
  const exportName = getExportName(clientReference);

  return {
    type: 'import',
    id,
    name: exportName,
    chunks: [modulePath],
  };
}

// Error chunk - contains error information
function createErrorChunk(request: Request, id: number, error: mixed): Chunk {
  return {
    type: 'error',
    id,
    json: JSON.stringify(serializeError(error)),
  };
}
```

### 2. Streaming Process

```javascript
function flushCompletedChunks(request: Request, destination: Writable): void {
  try {
    // Flush import chunks first
    const importChunks = request.completedImportChunks;
    for (let i = 0; i < importChunks.length; i++) {
      const chunk = importChunks[i];
      const chunkString = stringifyChunk(chunk);
      writeChunk(destination, chunkString);
    }
    importChunks.length = 0;

    // Flush JSON chunks
    const jsonChunks = request.completedJSONChunks;
    for (let i = 0; i < jsonChunks.length; i++) {
      const chunk = jsonChunks[i];
      const chunkString = stringifyChunk(chunk);
      writeChunk(destination, chunkString);
    }
    jsonChunks.length = 0;

    // Flush error chunks
    const errorChunks = request.completedErrorChunks;
    for (let i = 0; i < errorChunks.length; i++) {
      const chunk = errorChunks[i];
      const chunkString = stringifyChunk(chunk);
      writeChunk(destination, chunkString);
    }
    errorChunks.length = 0;

  } catch (error) {
    logRecoverableError(request, error);
    fatalError(request, error);
  }
}

function stringifyChunk(chunk: Chunk): string {
  switch (chunk.type) {
    case 'json':
      return `${chunk.id}:${chunk.json}\n`;
    case 'import':
      return `I${chunk.id}:${JSON.stringify([chunk.name, chunk.chunks])}\n`;
    case 'error':
      return `E${chunk.id}:${chunk.json}\n`;
    default:
      throw new Error(`Unknown chunk type: ${chunk.type}`);
  }
}
```

## Client-Side Processing

### 1. Flight Response Processing

On the client, RSC responses are processed by the Flight client:

```javascript
function createFromFetch(promiseForResponse: Promise<Response>): Promise<any> {
  const response = promiseForResponse.then(response => {
    return response.body;
  });

  return createFromReadableStream(response);
}

function createFromReadableStream(stream: ReadableStream): Promise<any> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();

  const response = createResponse();

  function processChunk(chunk: Uint8Array): void {
    const text = decoder.decode(chunk, { stream: true });
    const lines = text.split('\n');

    for (const line of lines) {
      if (line.trim()) {
        processBinaryChunk(response, line);
      }
    }
  }

  function pump(): Promise<any> {
    return reader.read().then(({ done, value }) => {
      if (done) {
        return getRoot(response);
      }
      processChunk(value);
      return pump();
    });
  }

  return pump();
}
```

### 2. Chunk Revival

Client processes different chunk types:

```javascript
function processBinaryChunk(response: FlightResponse, chunk: string): void {
  const colonIndex = chunk.indexOf(':');
  const id = parseInt(chunk.substring(0, colonIndex), 16);
  const data = chunk.substring(colonIndex + 1);

  if (chunk[0] === 'I') {
    // Import chunk - load client component
    const importData = JSON.parse(data);
    const [exportName, chunks] = importData;
    resolveClientComponent(response, id, exportName, chunks);
  } else if (chunk[0] === 'E') {
    // Error chunk
    const errorData = JSON.parse(data);
    resolveErrorChunk(response, id, errorData);
  } else {
    // JSON chunk
    const jsonData = JSON.parse(data, response.fromJSON);
    resolveJSONChunk(response, id, jsonData);
  }
}

function createFromJSONCallback(response: FlightResponse) {
  return function fromJSON(key: string, value: any): any {
    if (typeof value === 'string' && value[0] === '$') {
      if (value === '$') {
        // React element marker
        return REACT_ELEMENT_TYPE;
      } else if (value[1] === '$') {
        // Escaped string
        return value.substring(1);
      } else {
        const id = parseInt(value.substring(1), 16);
        const chunk = getChunk(response, id);

        if (chunk.status === RESOLVED) {
          return chunk.value;
        } else {
          // Create lazy reference
          return createLazyReference(chunk);
        }
      }
    }

    return value;
  };
}
```

## Performance Benefits

### 1. Bundle Size Reduction

Server Components don't ship to the client:

```javascript
// Before RSC - all code ships to client
import { database } from './database'; // Ships to client
import { formatDate } from './utils';   // Ships to client

function BlogPost({ id }) {
  const [post, setPost] = useState(null);

  useEffect(() => {
    database.posts.findById(id).then(setPost);
  }, [id]);

  return post ? (
    <article>
      <h1>{post.title}</h1>
      <time>{formatDate(post.createdAt)}</time>
      <p>{post.content}</p>
    </article>
  ) : <div>Loading...</div>;
}

// After RSC - server code doesn't ship
async function BlogPost({ id }) {
  const post = await database.posts.findById(id); // Server only

  return (
    <article>
      <h1>{post.title}</h1>
      <time>{formatDate(post.createdAt)}</time> {/* Server only */}
      <p>{post.content}</p>
    </article>
  );
}
```

### 2. Automatic Code Splitting

Each Server Component is automatically code-split:

```javascript
// Automatic splitting - no manual lazy() needed
function App() {
  return (
    <div>
      <Header />           {/* Separate chunk */}
      <BlogPost id="1" />  {/* Separate chunk */}
      <Sidebar />          {/* Separate chunk */}
      <Footer />           {/* Separate chunk */}
    </div>
  );
}
```

### 3. Streaming Benefits

Content streams as it becomes available:

```javascript
function BlogPage({ id }) {
  return (
    <div>
      <Header />  {/* Renders immediately */}
      <Suspense fallback={<PostSkeleton />}>
        <BlogPost id={id} />  {/* Streams when data loads */}
      </Suspense>
      <Suspense fallback={<CommentsSkeleton />}>
        <Comments postId={id} />  {/* Streams independently */}
      </Suspense>
    </div>
  );
}
```


## From the Source
- content/jser.dev/react/how-do-react-server-componentsrsc-work-internally--*.content.md
- content/jser.dev/react/how-rsc-streaming-chunks-work-*.content.md
- content/jser.dev/react/how-flight-client-revives-chunks-*.content.md

## Key Takeaways

1. **Server Components run on server**: Direct access to server resources without client bundle impact
2. **Serialization-based**: Server output is serialized and streamed to client
3. **Automatic code splitting**: Each component becomes a separate chunk
4. **Streaming support**: Content can stream as it becomes available
5. **Client/Server boundary**: Clear separation between server and client code
6. **Performance benefits**: Reduced bundle size, better initial load, improved SEO

## What's Next

Now that you understand React Server Components, we'll explore hydration and how React connects server-rendered content with client-side interactivity. This will show you how React seamlessly transitions from server-rendered static content to fully interactive client-side applications.

Understanding hydration is crucial for building modern React applications that provide both excellent performance and rich interactivity.

---

**Chapter Navigation**
- **Previous**: [Chapter 17: Performance Optimization](17-performance-optimization.md)
- **Next**: [Chapter 19: Hydration Process](19-hydration-process.md)
