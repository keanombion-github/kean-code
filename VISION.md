# Kean Code

## Vision

Kean Code is an open-source AI coding assistant built as a Visual Studio Code extension.

The goal is **not** to clone Claude Code feature-for-feature. Instead, the goal is to create a powerful, extensible coding assistant optimized for my personal workflow while learning how modern AI coding agents are built.

The project should be designed with clean architecture, modularity, and long-term scalability in mind.

---

# Primary Goals

* Learn how modern AI coding assistants work.
* Build an AI-first VS Code extension.
* Support multiple LLM providers.
* Support local and cloud models.
* Be extensible using Skills and MCP.
* Operate directly inside VS Code.
* Automate software development tasks.
* Become my primary coding assistant.

---

# Core Philosophy

Kean Code should:

* Think before acting.
* Plan complex work.
* Ask for confirmation before destructive operations.
* Explain its reasoning when appropriate.
* Produce maintainable code.
* Never overwrite files without permission.
* Prefer diffs over complete file rewrites.
* Be modular enough that new capabilities can be added without major refactoring.

---

# Initial Technology Stack

## Language

* TypeScript

## UI

* React
* Vite

## VS Code

* VS Code Extension API
* Webview API

## AI

The LLM provider should be abstracted behind a common interface.

Initial providers:

* Gemini
* OpenAI
* Anthropic
* OpenRouter
* Ollama (local models)

Future providers should be pluggable.

---

# High-Level Architecture

```text
VS Code
    │
    ▼
Kean Code Extension
    │
    ├── Chat UI
    ├── Commands
    ├── Agent Engine
    ├── Context Manager
    ├── Tool System
    ├── Skills
    ├── MCP
    └── Memory
            │
            ▼
      AI Provider
            │
            ▼
Filesystem / Terminal / Git / Browser
```

---

# Recommended Folder Structure

```text
kean-code/

├── apps/
│   ├── extension/
│   └── webview/
│
├── packages/
│   ├── agent/
│   ├── ai/
│   ├── context/
│   ├── tools/
│   ├── memory/
│   ├── prompts/
│   ├── skills/
│   ├── mcp/
│   ├── git/
│   ├── terminal/
│   └── shared/
│
├── docs/
├── examples/
└── package.json
```

---

# Phase 1 (MVP)

The first milestone should focus on creating a stable foundation.

Features:

* Chat sidebar
* Streaming AI responses
* Workspace awareness
* Read files
* Search project
* Explain code
* Configurable AI provider
* Settings page

No autonomous editing yet.

Goal:

A useful coding assistant that understands the workspace.

---

# Phase 2

Introduce editing capabilities.

Features:

* Edit files
* Multi-file edits
* Diff preview
* Accept or reject changes
* Rename symbols
* Generate files
* Refactor code

Goal:

Become comparable to lightweight AI editors.

---

# Phase 3

Introduce developer tools.

Features:

* Terminal execution
* Git integration
* Run tests
* Install packages
* Execute build commands

Examples:

* npm install
* npm test
* dotnet build
* dotnet test

All terminal commands should require confirmation unless explicitly trusted.

---

# Phase 4

Introduce an Agent.

The Agent should:

* Break large tasks into smaller tasks.
* Maintain task state.
* Recover from failures.
* Retry intelligently.
* Ask for clarification when necessary.

Example:

User:

"Build authentication."

Agent:

1. Analyze project.
2. Detect framework.
3. Plan implementation.
4. Create API.
5. Create UI.
6. Run tests.
7. Fix errors.
8. Present final summary.

---

# Phase 5

Introduce Skills.

Skills are reusable capability packages.

Examples:

* React
* Next.js
* Tailwind
* .NET
* PostgreSQL
* Dapper
* CQRS
* Vertical Slice
* Testing
* Docker
* AWS

Skills should inject:

* prompts
* best practices
* project conventions
* reusable workflows

---

# Phase 6

Support Model Context Protocol (MCP).

Possible MCP servers:

* Filesystem
* GitHub
* PostgreSQL
* Browser
* Documentation
* Figma
* Slack

The architecture should allow new MCP servers without modifying the agent core.

---

# Long-Term Features

* Multi-agent workflows
* Voice interaction
* Project memory
* Long-term memory
* Automatic documentation
* PR reviews
* Test generation
* Bug investigation
* Code review mode
* Pair programming mode
* Architecture mode

---

# Coding Standards

* TypeScript strict mode.
* SOLID principles.
* Dependency injection where appropriate.
* Small focused modules.
* High testability.
* Clear interfaces.
* Minimal coupling.
* Feature-based organization when practical.

---

# Development Principles

* Build iteratively.
* Avoid overengineering.
* Prioritize maintainability.
* Keep the AI provider independent from the rest of the application.
* Favor composition over inheritance.
* Design for future extensibility.

---

# Success Criteria

Kean Code should eventually be capable of:

* Understanding an entire codebase.
* Planning software features.
* Editing multiple files safely.
* Running builds and tests.
* Explaining code.
* Reviewing pull requests.
* Remembering project conventions.
* Supporting multiple AI providers.
* Becoming my primary daily coding assistant.

---

# First Development Milestone

Before implementing advanced AI features, focus on delivering a polished MVP:

1. Create the VS Code extension.
2. Build a React-based chat sidebar.
3. Connect to Gemini as the first provider.
4. Enable streaming chat responses.
5. Read and search files in the current workspace.
6. Explain selected code.
7. Establish a clean, extensible architecture that future phases can build upon.
