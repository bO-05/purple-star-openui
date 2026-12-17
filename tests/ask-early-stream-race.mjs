// Run against a production server already listening on 127.0.0.1:3100.
// AGENT_BROWSER_SESSION=<named-session> npm run test:ask-race
import { execFileSync } from "node:child_process";

const browser = process.env.AGENT_BROWSER_BIN || "agent-browser";
const session = process.env.AGENT_BROWSER_SESSION;
const baseUrl = process.env.ASK_RACE_BASE_URL || "http://127.0.0.1:3100";
if (!session) throw new Error("AGENT_BROWSER_SESSION is required; never use the default browser session");

let started = false;
function run(args, input) {
  started = true;
  try {
    return execFileSync(browser, ["--session", session, ...args], {
      encoding: "utf8",
      input,
      timeout: 30_000,
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    const stdout = typeof error.stdout === "string" ? error.stdout : "";
    const stderr = typeof error.stderr === "string" ? error.stderr : "";
    throw new Error([error.message, stdout, stderr].filter(Boolean).join("\n"));
  }
}

function assertAskScreen(label, kicker) {
  const output = run(["eval", "--stdin"], `(() => {
    const answer = document.querySelector("#answer")?.textContent || "";
    const stream = document.querySelector(".stream-state")?.textContent || "";
    const title = document.querySelector("#answer .screen-title")?.textContent || "";
    if (!answer.includes(${JSON.stringify(kicker)})) {
      throw new Error(${JSON.stringify(label)} + " was overwritten by the initial chart: " + answer.slice(0, 180));
    }
    if (answer.includes("YOUR CHART · COMPUTED, NOT SAMPLED")) {
      throw new Error(${JSON.stringify(label)} + " shows the stale initial chart alongside the requested topic");
    }
    if (!stream.includes("Answer rendered from OpenUI Lang.")) {
      throw new Error(${JSON.stringify(label)} + " did not settle: " + stream);
    }
    return { title, kicker: ${JSON.stringify(kicker)}, stream };
  })()`);
  console.log(`${label} ok: ${output}`);
}

function assertCleanBrowser() {
  const pageResult = JSON.parse(run(["errors", "--json"]));
  const pageErrors = pageResult.data?.errors || [];
  if (pageErrors.length) throw new Error(`Uncaught page errors: ${JSON.stringify(pageErrors)}`);
  const consoleResult = JSON.parse(run(["console", "--json"]));
  const messages = consoleResult.data?.messages || [];
  const consoleErrors = messages.filter((message) => message.type === "error" || message.level === "error");
  if (consoleErrors.length) throw new Error(`Console errors: ${JSON.stringify(consoleErrors)}`);
  console.log("Browser diagnostics ok: 0 uncaught page errors, 0 console errors");
}

try {
  run(["set", "viewport", "1280", "800"]);

  run(["open", baseUrl]);
  run(["find", "role", "button", "click", "--name", "Career shift this year", "--exact"]);
  run(["wait", "--text", "Answer rendered from OpenUI Lang."]);
  run(["wait", "4000"]);
  assertAskScreen("early Ask chip", "ASK YOUR CHART · CAREER");
  assertCleanBrowser();

  run(["open", baseUrl]);
  run(["find", "label", "Custom question", "fill", "Where does wealth build in my chart?"]);
  run(["press", "Enter"]);
  run(["wait", "--text", "Answer rendered from OpenUI Lang."]);
  run(["wait", "4000"]);
  assertAskScreen("early custom question", "ASK YOUR CHART · WEALTH");
  assertCleanBrowser();

  console.log("EARLY ASK RACE TESTS PASS");
} finally {
  if (started) {
    try { run(["close"]); } catch (error) { console.error(`Browser cleanup failed: ${error.message}`); }
  }
}
