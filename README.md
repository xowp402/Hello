# MyTerminal

A dark-first, multilingual developer-workspace prototype designed to sit alongside Notepad++.

## Included in this repository

- Responsive three-column workspace with a collapsible Language Manager and Inspector.
- Searchable, categorized catalog covering the 11 requested language/technology groups.
- Language metadata: file extension, execution model, required toolchain, support level, and prerequisite state.
- Honest capability states: browser execution, preview/display, host-dependent execution, and external-service requirements are not conflated.
- File opening, in-browser editing, line numbers, preview mode, and text download.
- Sandboxed browser JavaScript runner with captured console output.
- Custom Runner metadata registration stored in browser local storage.
- English/Persian UI toggle, RTL layout, and light/dark theme toggle.

## Run the prototype

No build step is needed. Open `index.html` in a modern browser, or serve this directory with any static HTTP server.

## Important execution boundary

This repository currently contains a **frontend prototype**, not a native desktop execution engine. The browser can run JavaScript in a sandboxed iframe and render HTML/CSS previews. Other languages are catalogued with their real execution requirements, but are not claimed to be runnable until a trusted desktop Runner host detects and invokes the relevant interpreter, compiler, SDK, database, or external service.

The custom Runner form currently stores metadata only. It does not execute arbitrary shell commands. A future desktop host should provide:
1. Runtime/toolchain discovery and version reporting.
2. A permissioned Runner API with explicit working directory and environment.
3. Build/run/stop lifecycle and streamed stdout/stderr.
4. Plugin manifests, validation, and trust controls.
5. Database connection profiles stored securely outside browser local storage.

## Keyboard shortcuts

- `Ctrl/Cmd + K`: focus language search
- `Ctrl/Cmd + O`: open a file
- `Ctrl/Cmd + R`: run the current file when a supported browser runner exists
- `Ctrl/Cmd + Enter`: run from the editor

## Project structure

```
.
├── index.html
├── styles.css
├── app.js
└── README.md
```

## Current status

Version 0.1.0 — interactive frontend foundation. Native host execution, real prerequisite scanning, compiler integration, database drivers, notebook kernels, shader GPU tooling, and production plugin isolation remain future implementation work.
