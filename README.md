# MyTerminal

MyTerminal is a small Windows code runner designed to work beside Notepad++. Notepad++ remains the editor; MyTerminal only receives a source-file path, runs the matching local interpreter or compiler, and displays standard output and errors.

## What the app does

- One compact window: open file, Run, Stop, output console, and status.
- No code editor, project explorer, sidebars, language catalog, or workspace panels.
- Open a source file directly, or launch MyTerminal with a file path from Notepad++.
- Detects the file extension and selects a registered local toolchain.
- Streams stdout and stderr into the output window.
- Stops the active process and reports its exit code.
- Supports a 30-second execution timeout and bounded output capture.
- Uses the local tools already installed on the computer; it does not bundle programming language runtimes.

## Launching from Notepad++

After extracting the portable ZIP, use Notepad++ > Run > Run and enter the path to your MyTerminal.exe followed by the current file path. For example:

```text
"F:\\Tools\\MyTerminal\\MyTerminal.exe" "$(FULL_CURRENT_PATH)"
```

Save the source file in Notepad++ before running it so MyTerminal receives the latest contents. The exact MyTerminal.exe path depends on where the portable folder was extracted.

## Currently registered native runners

Python, JavaScript/Node.js, TypeScript (tsc + Node.js), PHP, C, C++, Java, Go, Rust, Ruby, Lua, PowerShell, Bash, R, Julia, Perl, Dart, Swift, and C#/.NET.

The corresponding runtime/compiler must already be installed and available through PATH. The runner registry in `desktop/main.cjs` is the authoritative list. A catalog entry or file extension outside that registry is not executable in this version.

## Development

Requires Node.js 22+ and npm.

```powershell
npm install
npm start
```

Build the portable Windows application folder:

```powershell
npm install
npm run dist:dir
```

The packaged application is produced under `release/win-unpacked/`. GitHub Actions creates a ZIP containing the complete portable folder. Extract the ZIP and run `MyTerminal.exe`; do not move the EXE out of its accompanying `resources` folder.

## Execution and safety

Native programs are launched as child processes with `shell: false` and an explicit executable/argument list. However, **native code is not sandboxed**: a program launched by MyTerminal runs with the same Windows account permissions as the user. Only run source code you understand and trust. The timeout and output cap are reliability controls, not a security sandbox.

## Known limitations

- This version is a focused runner, not an IDE or source-code editor.
- HTML/CSS preview, database sessions, notebook kernels, and interactive terminal input are not included in this minimal runner build.
- The process output panel captures stdout and stderr; programs requiring a full interactive terminal may need to be run in their own console.
- Tool discovery relies on PATH. Some language toolchains or project-based builds may require additional setup.
- The portable Windows build is unsigned; Windows SmartScreen may show an unknown-publisher warning.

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
