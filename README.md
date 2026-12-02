# MyTerminal

MyTerminal is a dark-first developer workspace designed to work alongside Notepad++. The repository now includes an Electron desktop shell and a first native Runner host in addition to the multilingual UI.

## Current implementation

- Electron desktop application with context isolation, sandboxed renderer, and a narrow preload API.
- Language Manager covering the requested 11 technology groups, search, filters, and per-language information.
- Native file-open and save dialogs.
- Host prerequisite discovery using PATH lookup, plus per-user executable-path overrides through the native file picker.
- Native Runner execution for a starter set: Python, JavaScript/Node.js, TypeScript (tsc + Node.js), PHP, C, C++, Java, Go, Rust, Ruby, Lua, PowerShell, Bash, R, Julia, Perl, Dart, Swift, and C#/.NET.
- Compiler/build flows for C, C++, Rust, Java, Kotlin, and C#; TypeScript compiles before launching Node.js.
- Run/Stop controls, live stdout/stderr streaming, Output / Problems / Build Log tabs, log export, per-process timeout, and bounded output capture.
- Sandboxed previews for HTML/CSS, Markdown rendering, read-only Jupyter Notebook inspection, and a basic WebGL1 GLSL fragment-shader preview; browser JavaScript fallback.
- Persian/English UI toggle, RTL layout, light/dark theme, and custom Runner metadata registration.
- GitHub Actions workflow to build a Windows x64 NSIS installer.

## Run in development

Requires Node.js 22+ and npm.

```powershell
npm install
npm start
```

## Build the Windows installer

```powershell
npm install
npm run dist
```

The installer is written to `release/`. GitHub Actions also builds it on pushes affecting the application and on manual workflow dispatch; download the installer from the workflow run's Artifacts section. The current installer is unsigned, so Windows SmartScreen may show an unknown-publisher warning.

## Runner safety and execution boundaries

Native programs are launched as child processes with `shell: false` and an explicit executable/argument list. However, **native code is not sandboxed**: a program launched by MyTerminal runs with the same Windows account permissions as the user. Only run code you trust. The 30-second process timeout and output cap are reliability controls, not a security sandbox.

The browser renderer cannot inspect the host filesystem or execute arbitrary shell commands. Native capabilities are exposed through a limited preload bridge. Custom Runner registration currently stores metadata only; it does not execute user-supplied command templates.

## Known limitations

This is an early desktop implementation, not yet a production-complete IDE. Tool detection is PATH-based; custom tool paths, richer compiler diagnostics, build configuration profiles, database drivers/connections, notebook kernel execution, advanced shader tooling (HLSL/WGSL/ShaderLab), plugin signing/isolation, syntax-highlighted editing, and broad language coverage still need implementation and testing. Kotlin is catalogued but intentionally not enabled as a native Runner yet because its common Windows launcher is a batch shim that needs a dedicated safe adapter. Some SDK integrations depend on the exact installed SDK version and project layout.

A language being present in the catalog does not imply native execution support. The Runner registry in `desktop/main.cjs` is the authoritative list of executable file extensions in this build.

## Project structure

```
.
├── index.html
├── styles.css
├── app.js
├── desktop/
│   ├── main.cjs
│   └── preload.cjs
├── .github/workflows/
│   └── windows-build.yml
├── package.json
└── README.md
```

## Current version

0.2.0 — first Electron desktop host and native Runner integration. The Windows installer workflow must complete successfully before a distributable installer is considered verified.
