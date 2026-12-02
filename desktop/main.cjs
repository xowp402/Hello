const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const { spawn, execFile } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");

let win;
const running = new Map();
let toolOverrides = {};
const settingsPath = () => path.join(app.getPath("userData"), "settings.json");
async function loadSettings() { try { const data = JSON.parse(await fs.readFile(settingsPath(), "utf8")); toolOverrides = data.toolOverrides || {}; } catch { toolOverrides = {}; } }
async function saveSettings() { await fs.mkdir(path.dirname(settingsPath()), { recursive: true }); await fs.writeFile(settingsPath(), JSON.stringify({ toolOverrides }, null, 2), "utf8"); }
async function resolveTool(id, spec) { const override = toolOverrides[id]; if (override) { try { const stat = await fs.stat(override); if (stat.isFile()) return override; } catch {} } return await locate(spec.command) || (spec.fallback ? await locate(spec.fallback) : null); }
async function resolveJavaRuntime() { const found = await locate("java"); if (found) return found; const javac = toolOverrides.java; if (javac) { const candidate = path.join(path.dirname(javac), process.platform === "win32" ? "java.exe" : "java"); try { await fs.access(candidate); return candidate; } catch {} } return null; }
const MAX_RUNTIME_MS = 30000;
const MAX_OUTPUT = 1024 * 1024;

const TOOLCHAINS = {
  python: { command: "python", extensions: [".py"], type: "Interpreter", args: f => [f] },
  javascript: { command: "node", extensions: [".js", ".cjs", ".mjs"], type: "Runtime", args: f => [f] },
  typescript: { command: "tsc", extensions: [".ts"], type: "Compiler" },
  php: { command: "php", extensions: [".php"], type: "Interpreter", args: f => [f] },
  c: { command: "gcc", extensions: [".c"], type: "Compiler", build: (f, out) => ["-Wall", "-Wextra", f, "-o", out], output: true },
  cpp: { command: "g++", extensions: [".cc", ".cpp", ".cxx"], type: "Compiler", build: (f, out) => ["-std=c++17", "-Wall", "-Wextra", f, "-o", out], output: true },
  java: { command: "javac", extensions: [".java"], type: "Compiler", build: (f, out) => ["-d", out, f], java: true },
  go: { command: "go", extensions: [".go"], type: "Build / Runtime", args: f => ["run", f] },
  rust: { command: "rustc", extensions: [".rs"], type: "Compiler", build: (f, out) => [f, "-o", out], output: true },
  ruby: { command: "ruby", extensions: [".rb"], type: "Interpreter", args: f => [f] },
  lua: { command: "lua", extensions: [".lua"], type: "Interpreter", args: f => [f] },
  powershell: { command: "pwsh", fallback: "powershell", extensions: [".ps1"], type: "Interpreter", args: f => ["-NoProfile", "-File", f] },
  bash: { command: "bash", fallback: "sh", extensions: [".sh"], type: "Interpreter", args: f => [f] },
  r: { command: "Rscript", extensions: [".r", ".R"], type: "Interpreter", args: f => [f] },
  julia: { command: "julia", extensions: [".jl"], type: "Interpreter", args: f => [f] },
  perl: { command: "perl", extensions: [".pl"], type: "Interpreter", args: f => [f] },
  dart: { command: "dart", extensions: [".dart"], type: "Runtime", args: f => [f] },
  swift: { command: "swift", extensions: [".swift"], type: "Runtime", args: f => [f] },
  csharp: { command: "dotnet", extensions: [".cs"], type: "SDK / Build", project: true },
  shell: { command: "sh", extensions: [".sh"], type: "Interpreter", args: f => [f] }
};

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}
function locate(command) {
  return new Promise(resolve => {
    const finder = process.platform === "win32" ? "where.exe" : "which";
    execFile(finder, [command], { windowsHide: true, timeout: 5000 }, (error, stdout) => {
      resolve(error ? null : stdout.split(/\r?\n/).map(x => x.trim()).find(Boolean) || null);
    });
  });
}
async function detectAll() {
  const result = {};
  for (const [id, spec] of Object.entries(TOOLCHAINS)) {
    const found = await resolveTool(id, spec);
    result[id] = { installed: !!found, path: found, command: found ? path.basename(found) : spec.command, type: spec.type };
  }
  return result;
}
function makeWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 920, minHeight: 620,\n    frame: false,
    backgroundColor: "#0e1116",
    title: "MyTerminal",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.on("maximize", () => send("window:state", { maximized: true }));\n  win.on("unmaximize", () => send("window:state", { maximized: false }));\n  win.loadFile(path.join(__dirname, "..", "index.html"));
}
function runChild(command, args, cwd, runId, timeout = MAX_RUNTIME_MS) {
  return new Promise(resolve => {
    let stdout = "", stderr = "", finished = false;
    const child = spawn(command, args, { cwd, windowsHide: true, shell: false, env: { ...process.env, PYTHONUNBUFFERED: "1" } });
    running.set(runId, child);
    const finish = result => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      running.delete(runId);
      resolve({ ...result, stdout, stderr });
    };
    const append = (current, chunk) => (current + chunk.toString()).slice(-MAX_OUTPUT);
    child.stdout.on("data", chunk => { stdout = append(stdout, chunk); send("runner:data", { runId, stream: "stdout", text: chunk.toString() }); });
    child.stderr.on("data", chunk => { stderr = append(stderr, chunk); send("runner:data", { runId, stream: "stderr", text: chunk.toString() }); });
    child.on("error", error => finish({ success: false, exitCode: -1, error: error.message }));
    child.on("close", code => finish({ success: code === 0, exitCode: code }));
    const timer = setTimeout(() => {
      child.kill();
      finish({ success: false, exitCode: -1, timedOut: true, error: "Execution timed out after 30 seconds." });
    }, timeout);
  });
}
async function runFile({ filePath, runId: requestedRunId }) {
  if (typeof filePath !== "string" || !path.isAbsolute(filePath)) throw new Error("A valid absolute file path is required.");
  const ext = path.extname(filePath).toLowerCase();
  const id = Object.keys(TOOLCHAINS).find(key => TOOLCHAINS[key].extensions.map(x => x.toLowerCase()).includes(ext));
  if (!id) throw new Error("No native Runner is registered for this file extension.");
  const spec = TOOLCHAINS[id];
  let commandPath = await resolveTool(id, spec);
  if (!commandPath) throw new Error("Required tool not found: " + spec.command + ". Install it or add it to PATH, then restart MyTerminal.");
  const commandPrefix = [];
  if (id === "typescript" && /\.(cmd|bat)$/i.test(commandPath)) {
    const tscEntry = path.join(path.dirname(commandPath), "node_modules", "typescript", "bin", "tsc");
    try { await fs.access(tscEntry); } catch { throw new Error("The TypeScript command is a Windows script shim and its compiler entry point could not be located."); }
    const nodePath = await resolveTool("javascript", TOOLCHAINS.javascript);
    if (!nodePath) throw new Error("Node.js is required to launch the TypeScript compiler.");
    commandPath = nodePath;
    commandPrefix.push(tscEntry);
  }
  const cwd = path.dirname(filePath);
  const runId = typeof requestedRunId === "string" ? requestedRunId : String(Date.now()) + "-" + Math.random().toString(16).slice(2);
  if (id === "typescript") {
    const tempDir = await fs.mkdtemp(path.join(cwd, ".myterminal-ts-"));
    try {
      const buildArgs = [...commandPrefix, "--target", "ES2022", "--module", "commonjs", "--outDir", tempDir, filePath];
      const build = await runChild(commandPath, buildArgs, cwd, runId + "-build");
      if (!build.success) return { ...build, phase: "build", language: id };
      const nodePath = await resolveTool("javascript", TOOLCHAINS.javascript);
      if (!nodePath) return { success: false, exitCode: -1, stdout: build.stdout, stderr: build.stderr, error: "Node.js is required to run compiled TypeScript.", phase: "run", language: id };
      const jsPath = path.join(tempDir, path.basename(filePath).replace(/\.ts$/i, ".js"));
      return { ...(await runChild(nodePath, [jsPath], cwd, runId)), phase: "run", language: id };
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }
  if (spec.project) {
    const projectDir = await fs.mkdtemp(path.join(os.tmpdir(), "myterminal-dotnet-"));
    const sdkInfo = await runChild(commandPath, ["--list-sdks"], cwd, runId + "-sdk");
    const sdkVersion = sdkInfo.stdout.match(/(\d+)\.\d+\.\d+/);
    const targetFramework = sdkVersion ? "net" + sdkVersion[1] + ".0" : "net8.0";
    const projectXml = '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>' + targetFramework + '</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable></PropertyGroup></Project>';
    await fs.writeFile(path.join(projectDir, "MyTerminalRun.csproj"), projectXml, "utf8");
    await fs.copyFile(filePath, path.join(projectDir, "Program.cs"));
    return { ...(await runChild(commandPath, ["run", "--project", projectDir, "--configuration", "Release", "--no-launch-profile"], cwd, runId)), phase: "build-and-run", language: id };
  }
  if (spec.build) {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "myterminal-"));
    const out = path.join(tempDir, process.platform === "win32" ? "program.exe" : "program");
    const buildArgs = spec.build(filePath, spec.jar ? path.join(tempDir, "program.jar") : out);
    const build = await runChild(commandPath, buildArgs, cwd, runId + "-build");
    if (!build.success) return { ...build, phase: "build", language: id };
    if (spec.jar) { const javaPath = await resolveJavaRuntime(); if (!javaPath) throw new Error("Java runtime is required to run the compiled Kotlin/JVM program."); return { ...(await runChild(javaPath, ["-jar", path.join(tempDir, "program.jar")], cwd, runId)), phase: "run", language: id }; }
    if (spec.java) {
      const cls = path.basename(filePath, ext);
      const javaPath = await resolveJavaRuntime(); if (!javaPath) throw new Error("Java runtime was not found. Configure the JDK path."); return { ...(await runChild(javaPath, ["-cp", tempDir, cls], cwd, runId)), phase: "run", language: id };
    }
    if (spec.output) return { ...(await runChild(out, [], cwd, runId)), phase: "run", language: id };
  }
  const args = [...commandPrefix, ...(spec.args ? spec.args(filePath) : [])];
  const result = await runChild(commandPath, args, cwd, runId);
  if (!result.success) return { ...result, phase: spec.after ? "build" : "run", language: id };
  if (!spec.after) return { ...result, phase: "run", language: id };
  const next = spec.after(filePath);
  const nextPath = await resolveTool("javascript", TOOLCHAINS.javascript);
  if (!nextPath) return { success: false, exitCode: -1, stdout: result.stdout, stderr: result.stderr, error: "Required runtime not found: " + next.command, phase: "run", language: id };
  return { ...(await runChild(nextPath, next.args, cwd, runId)), phase: "run", language: id };
}
ipcMain.handle("app:info", () => ({ version: app.getVersion(), platform: process.platform, arch: process.arch }));
ipcMain.handle("window:minimize", () => win.minimize());
ipcMain.handle("window:toggleMaximize", () => { if (win.isMaximized()) win.unmaximize(); else win.maximize(); return win.isMaximized(); });
ipcMain.handle("window:close", () => win.close());
ipcMain.handle("window:isMaximized", () => win.isMaximized());
ipcMain.handle("tools:detect", detectAll);
ipcMain.handle("tools:choosePath", async (_event, { toolId }) => {
  const spec = TOOLCHAINS[toolId];
  if (!spec) throw new Error("Unknown toolchain identifier.");
  const result = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: process.platform === "win32" ? [{ name: "Executable", extensions: ["exe"] }, { name: "All files", extensions: ["*"] }] : [{ name: "All files", extensions: ["*"] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  toolOverrides[toolId] = result.filePaths[0];
  await saveSettings();
  return { toolId, path: result.filePaths[0], installed: true };
});
ipcMain.handle("file:open", async () => {
  const result = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "All files", extensions: ["*"] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  const filePath = result.filePaths[0];
  return { filePath, name: path.basename(filePath), content: await fs.readFile(filePath, "utf8") };
});
ipcMain.handle("file:save", async (_event, { filePath, content, suggestedName }) => {
  let target = filePath;
  if (!target) {
    const result = await dialog.showSaveDialog(win, { defaultPath: suggestedName || "untitled.txt" });
    if (result.canceled || !result.filePath) return null;
    target = result.filePath;
  }
  await fs.writeFile(target, String(content), "utf8");
  return { filePath: target, name: path.basename(target) };
});
ipcMain.handle("runner:run", async (_event, payload) => runFile(payload));
ipcMain.handle("runner:stop", (_event, { runId }) => {
  let stopped = false;
  for (const [key, child] of running.entries()) {
    if (key === runId || key.startsWith(runId + "-")) { child.kill(); stopped = true; }
  }
  return stopped;
});
ipcMain.handle("shell:openExternal", (_event, url) => {
  if (typeof url !== "string" || !/^https:\/\//i.test(url)) throw new Error("Only HTTPS links are allowed.");
  return shell.openExternal(url);
});
app.whenReady().then(async () => { await loadSettings(); makeWindow(); app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) makeWindow(); }); });
app.on("before-quit", () => { for (const child of running.values()) child.kill(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
