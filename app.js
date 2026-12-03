const $ = selector => document.querySelector(selector);
let activeFile = null;
let activeRunId = null;
let streamedOutput = false;

function setStatus(message, state) {
  $("#statusText").textContent = message;
  $("#statusDot").className = "dot" + (state ? " " + state : "");
}
function appendOutput(value, kind) {
  if (!value) return;
  const span = document.createElement("span");
  if (kind) span.className = kind;
  span.textContent = String(value);
  $("#output").appendChild(span);
  $("#output").scrollTop = $("#output").scrollHeight;
}
function clearOutput() {
  $("#output").textContent = "";
}
function showFile(file) {
  activeFile = file;
  $("#fileName").textContent = file ? file.name : "هیچ فایلی انتخاب نشده";
  $("#filePath").textContent = file ? file.filePath : "فایل را انتخاب کن یا از Notepad++ اجرا کن";
  $("#runFile").disabled = !file;
  $("#languageText").textContent = file ? (file.filePath.split(".").pop() || "").toUpperCase() : "";
}
async function openFile() {
  try {
    const file = await window.myterminal.openFile();
    if (file) {
      showFile(file);
      clearOutput();
      appendOutput("فایل انتخاب شد: " + file.filePath + "\n", "system");
      setStatus("آماده اجرا", "");
    }
  } catch (error) {
    appendOutput("خطا در باز کردن فایل: " + error.message + "\n", "stderr");
    setStatus("خطا", "error");
  }
}
async function runFile() {
  if (!activeFile || activeRunId) return;
  activeRunId = String(Date.now()) + "-" + Math.random().toString(16).slice(2);
  const runId = activeRunId;
  streamedOutput = false;
  $("#runFile").disabled = true;
  $("#stopRun").disabled = false;
  appendOutput("\n> اجرای " + activeFile.name + "\n", "system");
  setStatus("در حال اجرا…", "running");
  try {
    const result = await window.myterminal.runFile({ filePath: activeFile.filePath, runId });
    if (!streamedOutput) {
      appendOutput(result.stdout || "");
      appendOutput(result.stderr || "", "stderr");
    }
    if (result.error) appendOutput("\n" + result.error + "\n", "stderr");
    if (result.timedOut) appendOutput("\nزمان مجاز اجرا تمام شد.\n", "stderr");
    appendOutput("\n[کد خروج: " + result.exitCode + "]\n", result.success ? "success" : "stderr");
    setStatus(result.success ? "اجرا با موفقیت تمام شد" : "اجرا با خطا تمام شد", result.success ? "success" : "error");
  } catch (error) {
    appendOutput("\n" + error.message + "\n", "stderr");
    setStatus("خطا در اجرا", "error");
  } finally {
    activeRunId = null;
    $("#runFile").disabled = !activeFile;
    $("#stopRun").disabled = true;
  }
}
async function stopRun() {
  if (!activeRunId) return;
  try {
    await window.myterminal.stopRun({ runId: activeRunId });
    appendOutput("\n[درخواست توقف ارسال شد]\n", "system");
    setStatus("در حال توقف…", "running");
  } catch (error) {
    appendOutput("\n" + error.message + "\n", "stderr");
  }
}
window.myterminal.onRunnerData(data => {
  if (!activeRunId || data.runId !== activeRunId) return;
  streamedOutput = true;
  appendOutput(data.text, data.stream === "stderr" ? "stderr" : "");
});
window.myterminal.onLaunchFile(file => {
  if (!file) return;
  showFile(file);
  clearOutput();
  appendOutput("فایل از Notepad++ دریافت شد: " + file.filePath + "\\n", "system");
  setStatus("فایل آماده اجراست", "");
});
window.addEventListener("DOMContentLoaded", async () => {
  $("#openFile").addEventListener("click", openFile);
  $("#runFile").addEventListener("click", runFile);
  $("#stopRun").addEventListener("click", stopRun);
  $("#clearOutput").addEventListener("click", () => { clearOutput(); setStatus("خروجی پاک شد", ""); });
  $("#minimizeWindow").addEventListener("click", () => window.myterminal.minimizeWindow());
  $("#maximizeWindow").addEventListener("click", () => window.myterminal.toggleMaximize());
  $("#closeWindow").addEventListener("click", () => window.myterminal.closeWindow());
  document.addEventListener("keydown", event => {
    if (event.key === "F5") { event.preventDefault(); runFile(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "o") { event.preventDefault(); openFile(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") { event.preventDefault(); clearOutput(); }
  });
  try {
    const launchFile = await window.myterminal.getLaunchFile();
    if (launchFile) {
      showFile(launchFile);
      appendOutput("فایل از Notepad++ دریافت شد: " + launchFile.filePath + "\n", "system");
      setStatus("فایل آماده اجراست", "");
    }
  } catch (error) {
    appendOutput("خطا در دریافت فایل: " + error.message + "\n", "stderr");
  }
});
