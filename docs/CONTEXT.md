# Kean Code — Project Context

## What Is This Project?

Kean Code is a VS Code extension that acts as an AI coding assistant. It lives inside VS Code as a sidebar panel where the user can chat with an AI, ask questions about code, and eventually have the AI edit files, run commands, and plan features.

## Who Is Building This?

A solo developer learning how modern AI coding agents work. The developer has experience with:

- TypeScript / JavaScript
- React
- .NET / C#
- PostgreSQL
- Dapper
- Vertical Slice Architecture

The developer is building this to:

1. Learn how AI agents work internally.
2. Create a personal coding assistant.
3. Build something portfolio-worthy.

---

## Key Concepts AI Agents Should Understand

### VS Code Extension

A VS Code extension is a plugin written in TypeScript that extends the functionality of Visual Studio Code. Extensions can:

- Add sidebar panels (webviews)
- Register commands
- Read and write files in the workspace
- Run terminal commands
- Show notifications
- Interact with the editor (selections, decorations, diffs)

**Important:** VS Code extensions run in a Node.js environment (the "extension host"), NOT in the browser. The webview (UI) runs in an isolated iframe. Communication between the extension and the webview happens via `postMessage`.

### Webview

The chat UI is rendered inside a VS Code Webview Panel. The webview is essentially a sandboxed iframe that can render HTML/CSS/JS. We use React + Vite to build the webview UI, then bundle it and load it into the webview.

### LLM Provider

An LLM (Large Language Model) provider is a service that provides AI text generation. Examples: Google Gemini, OpenAI GPT, Anthropic Claude, Ollama (local).

We abstract all providers behind a common TypeScript interface so the rest of the app doesn't care which provider is being used.

### Streaming

Instead of waiting for the full AI response, we stream tokens (words/characters) as they are generated. This gives the user immediate feedback. Each provider has its own streaming API:

- **Gemini**: `generateContentStream()`
- **OpenAI**: `stream: true` option on chat completions
- **Anthropic**: `stream: true` on messages API
- **Ollama**: Native streaming via HTTP

### MCP (Model Context Protocol)

MCP is an open standard (created by Anthropic) that defines how AI agents communicate with external tools and data sources through a standardized protocol. Think of it like USB for AI — a universal connector.

### Skills

Skills are curated knowledge packages that inject domain-specific prompts, best practices, and conventions into the AI's context. For example, a "React" skill would teach the AI about hooks, component patterns, and React-specific best practices.

---

## Project Structure Explained

```
kean-code/
├── apps/
│   ├── extension/          # VS Code extension (TypeScript, Node.js)
│   │   ├── src/
│   │   │   ├── extension.ts        # Entry point - activates the extension
│   │   │   ├── providers/          # LLM provider implementations
│   │   │   ├── tools/              # File reading, search, etc.
│   │   │   ├── webview/            # Webview panel management
│   │   │   └── commands/           # VS Code command handlers
│   │   ├── package.json            # Extension manifest
│   │   └── tsconfig.json
│   │
│   └── webview/            # React chat UI (Vite)
│       ├── src/
│       │   ├── App.tsx
│       │   ├── components/
│       │   ├── hooks/
│       │   └── styles/
│       ├── package.json
│       └── vite.config.ts
│
├── packages/               # Shared packages (future phases)
│   ├── shared/             # Types, utilities, constants
│   ├── ai/                 # LLM provider abstraction
│   └── ...
│
├── docs/                   # Documentation for humans and AI agents
├── skills/                 # Skill definition files
├── package.json            # Root workspace config
└── pnpm-workspace.yaml     # Monorepo workspace definition
```

---

## Communication Flow

```
User types message in Chat UI (React webview)
        │
        ▼
Webview sends postMessage to Extension Host
        │
        ▼
Extension Host receives message
        │
        ▼
Extension calls LLM Provider (e.g., Gemini API)
        │
        ▼
LLM streams response tokens back
        │
        ▼
Extension sends tokens via postMessage to Webview
        │
        ▼
React UI renders tokens in real-time (streaming effect)
```

---

## What "Workspace Awareness" Means

The AI should understand the user's project by:

1. **Reading `package.json`** — Detect dependencies, scripts, project name.
2. **Reading directory structure** — Know what files and folders exist.
3. **Reading open files** — Know what the user is currently looking at.
4. **Reading selected text** — Know what the user has highlighted.
5. **Searching files** — Find relevant code using ripgrep or VS Code search API.

This context is sent alongside the user's message to the LLM so it can give relevant answers.

---

## Environment Requirements

- **Node.js** >= 18
- **pnpm** (package manager, supports workspaces)
- **VS Code** >= 1.85
- **TypeScript** >= 5.0
- **Git**

---

## API Keys

The user will need API keys for cloud LLM providers. These are stored in VS Code's built-in secret storage (encrypted, never in plaintext files).

- **Gemini**: Free tier available (15 RPM, 1M tokens/day)
- **OpenAI**: Pay-per-use
- **Anthropic**: Pay-per-use
- **OpenRouter**: Pay-per-use (access to many models)
- **Ollama**: Completely free (runs locally)
