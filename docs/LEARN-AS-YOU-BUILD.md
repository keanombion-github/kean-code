# Kean Code — Learn As You Build

This document explains key concepts AS they become relevant during implementation. Each section maps to a phase of development.

---

## Phase 1 Concepts (MVP)

### What is a VS Code Extension?

A VS Code extension is a Node.js program that VS Code loads as a plugin. It's just a folder with:
- A `package.json` that tells VS Code what the extension does (commands, views, settings).
- A TypeScript entry point (`extension.ts`) with an `activate()` function.
- Compiled JavaScript that VS Code actually runs.

**Key insight:** The extension runs in Node.js, NOT in a browser. It has full access to the filesystem, network, and child processes.

### What is a Webview?

A webview is VS Code's way of showing custom HTML inside the editor. Think of it as a sandboxed iframe. Your React chat UI lives inside a webview.

**Key insight:** The webview and the extension are completely separate processes. They can ONLY communicate via `postMessage()` — like two browser windows talking to each other.

### What is postMessage?

```
Extension Host (Node.js)  ←→  Webview (Browser-like)
         postMessage() / onDidReceiveMessage()
```

The extension sends data to the webview:
```typescript
panel.webview.postMessage({ type: 'response', content: 'Hello!' });
```

The webview sends data to the extension:
```typescript
vscode.postMessage({ type: 'userMessage', content: 'How does this work?' });
```

### What is Streaming?

Without streaming, the user sends a message and waits 5-10 seconds for the complete response. With streaming, tokens appear one-by-one in real-time, like ChatGPT.

**How it works:**
1. You make an API call with `stream: true`.
2. The API returns a stream (like a firehose of small data chunks).
3. Each chunk contains a few tokens (words or word parts).
4. You forward each chunk to the webview immediately.
5. The React UI appends each chunk to the displayed message.

### What is an LLM Provider Interface?

Instead of writing code that only works with Gemini, we create an abstract "contract" that all providers must follow:

```typescript
interface LLMProvider {
  name: string;
  sendMessage(messages: Message[], options?: LLMOptions): Promise<string>;
  streamMessage(messages: Message[], options?: LLMOptions): AsyncIterable<string>;
}
```

Then we create separate implementations:
- `GeminiProvider implements LLMProvider`
- `OpenAIProvider implements LLMProvider`
- `OllamaProvider implements LLMProvider`

The rest of the app only knows about `LLMProvider` — it doesn't care which one is being used.

**Why this matters:** You can swap providers without changing any other code. This is the Strategy Pattern.

### What is Workspace Awareness?

It means the AI knows about your project. Before sending a message to the LLM, we gather context:

1. What folder is open?
2. What files exist? (directory tree)
3. What file is the user looking at?
4. What text is selected?
5. What's in `package.json`?

This context is prepended to the user's message so the AI can give relevant answers.

---

## Phase 2 Concepts (Editing)

### What is a WorkspaceEdit?

VS Code's API for programmatically editing files. Instead of directly writing to files, you create a `WorkspaceEdit` object that describes changes, then VS Code applies them (with undo support!).

### What is a Diff?

A diff shows what lines were added/removed/changed between two versions of a file. Instead of replacing entire files, we show the user what will change and let them accept or reject.

### What are Decorations?

Visual overlays on the editor — colored backgrounds, inline text, squiggly underlines. We use these to highlight proposed changes (green for additions, red for deletions).

---

## Phase 3 Concepts (Developer Tools)

### What is a Pseudoterminal?

VS Code lets extensions create terminal instances that the extension controls. You can run commands (`npm test`, `dotnet build`) and capture their output.

### Why Require Confirmation?

Terminal commands can be destructive (`rm -rf`, `git push --force`). The extension should always show the user what command it wants to run and wait for approval.

---

## Phase 4 Concepts (Agent)

### What is an Agent Loop?

A simple agent works like this:

```
1. Receive task from user
2. Think about what to do (call LLM)
3. LLM decides on an action (use a tool, ask a question, or give final answer)
4. Execute the action
5. Feed result back to LLM
6. Repeat until task is complete
```

This is called the ReAct pattern (Reason + Act).

### What is Tool Use?

Modern LLMs can be given "tools" — descriptions of functions they can call. The LLM doesn't actually call the function; it outputs a structured request saying "I want to call `readFile` with path `src/index.ts`". Your code executes the function and sends the result back.

---

## Phase 5 Concepts (Skills)

### What is Prompt Injection (the good kind)?

Skills work by adding text to the system prompt. When the user activates a "React" skill, the AI receives additional instructions like "Use functional components, prefer hooks over classes..." This shapes the AI's behavior without changing any code.

---

## Phase 6 Concepts (MCP)

### What is Model Context Protocol?

MCP is a standardized way for AI agents to talk to external services. Instead of writing custom code for every service (GitHub, PostgreSQL, Figma), you connect to MCP "servers" that expose tools through a standard protocol.

Think of it like REST APIs but specifically designed for AI agents.

---

## Key Terms Glossary

| Term | Meaning |
|------|---------|
| **Token** | A word or word-part. LLMs process text as tokens, not characters. |
| **RPM** | Requests Per Minute — how many API calls you can make. |
| **Context Window** | Maximum tokens the AI can see at once (input + output). |
| **System Prompt** | Hidden instructions sent before the user's message. |
| **Temperature** | Randomness of AI responses (0 = deterministic, 1 = creative). |
| **Monorepo** | One Git repository containing multiple packages/apps. |
| **pnpm** | A fast, disk-efficient package manager with workspace support. |
| **CSP** | Content Security Policy — browser security that restricts what a webview can load. |
| **Disposable** | A VS Code pattern — objects that need cleanup when the extension deactivates. |
| **Extension Host** | The Node.js process where your extension code runs. |
