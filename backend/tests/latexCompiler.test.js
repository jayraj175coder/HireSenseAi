import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, mock, test } from "node:test";
import { compilePdf, isPdfEnabled } from "../src/services/latexCompiler.service.js";

const IMAGE = "texlive/texlive@sha256:5de8ff3572cc92078b2161d221c0b97fbd555aec216538b43b8bc3bdd3dae031";
const SECRET = "Jane Doe, 12 Private Lane";
const TEX = `\\documentclass{article}\\begin{document}${SECRET}\\end{document}`;

let warn;
beforeEach(() => {
  process.env.LATEX_PDF_ENABLED = "true";
  warn = mock.method(console, "warn", () => {});
});
afterEach(() => mock.restoreAll());

function fakeDocker() {
  const calls = [];
  const spawn = (command, args) => {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = mock.fn();
    calls.push({ command, args, child });
    return child;
  };
  return { spawn, calls };
}

function exit(child, code, { stdout, stderr } = {}) {
  if (stdout) child.stdout.emit("data", Buffer.from(stdout));
  if (stderr) child.stderr.emit("data", Buffer.from(stderr));
  child.emit("close", code);
}

async function assertRejects(promise, statusCode, message) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.statusCode, statusCode);
    assert.match(error.message, message);
    assert.match(error.message, /\.tex/);
    assert.doesNotMatch(error.message, /Jane|Private|\/work|doc\.tex|docker/i);
    return true;
  });
  for (const call of warn.mock.calls) assert.doesNotMatch(call.arguments.join(" "), /Jane|Private/);
}

// Both slots must be free, and there must be no third one.
async function assertTwoSlots() {
  const docker = fakeDocker();
  const jobs = [compilePdf(TEX, docker.spawn), compilePdf(TEX, docker.spawn)];
  await assertRejects(compilePdf(TEX, docker.spawn), 503, /busy.*Try again shortly/);
  assert.equal(docker.calls.length, 2);
  for (const { child } of docker.calls) exit(child, 0, { stdout: "%PDF-1.7" });
  for (const pdf of await Promise.all(jobs)) assert.equal(pdf.toString(), "%PDF-1.7");
}

test("is enabled only by the exact string true, read at call time", async () => {
  assert.equal(isPdfEnabled(), true);
  for (const value of ["TRUE", "1", ""]) {
    process.env.LATEX_PDF_ENABLED = value;
    assert.equal(isPdfEnabled(), false);
  }
  const docker = fakeDocker();
  await assertRejects(compilePdf(TEX, docker.spawn), 503, /not enabled/);
  assert.equal(docker.calls.length, 0);
});

test("resolves with the whole PDF and keeps the TeX out of the arguments", async () => {
  const docker = fakeDocker();
  const job = compilePdf(TEX, docker.spawn);
  const [{ command, args, child }] = docker.calls;
  child.stdout.emit("data", Buffer.from("%PD"));
  exit(child, 0, { stdout: "F-1.7 body", stderr: "This is pdfTeX" });

  assert.equal((await job).toString(), "%PDF-1.7 body");
  assert.equal(child.stdin.read().toString(), TEX);
  assert.equal(command, "docker");
  const line = args.join(" ");
  for (const flag of [
    "run --name hiresense-latex-",
    "--rm",
    "--pull never",
    "--init",
    "--network none",
    "--read-only",
    "--memory 256m --memory-swap 256m",
    "--cpus 1",
    "--pids-limit 64",
    "--cap-drop ALL",
    "--security-opt no-new-privileges",
    "--user 65534:65534",
    "-e openout_any=p",
    "timeout -k 2 10 pdflatex -no-shell-escape"
  ]) {
    assert.ok(line.includes(flag), flag);
  }
  assert.ok(args.includes(IMAGE));
  assert.ok(!line.includes(SECRET) && !line.includes("documentclass"));
  await assertTwoSlots();
});

const stderr = `! Undefined control sequence.\nl.1 ${SECRET}`;
for (const [title, code, output, statusCode, message] of [
  ["TeX error", 1, { stderr }, 422, /could not be compiled/],
  ["exit 0 without a PDF", 0, { stdout: "oops" }, 422, /could not be compiled/],
  ["non-zero exit after PDF bytes", 1, { stdout: "%PDF-1.7" }, 422, /could not be compiled/],
  ["in-container timeout", 124, { stderr }, 422, /too long/],
  ["in-container kill", 137, {}, 422, /too long/],
  ["image absent", 125, { stderr: "No such image" }, 503, /unavailable/],
  ["daemon down", 1, { stderr: "failed to connect to the docker API at unix:///x.sock" }, 503, /unavailable/],
  ["daemon down, older CLI", 1, { stderr: "docker: Cannot connect to the Docker daemon at unix:///x." }, 503, /unavailable/],
  ["CLI killed by a signal", null, {}, 503, /unavailable/]
]) {
  test(`${title} is a ${statusCode} and frees the slot`, async () => {
    const docker = fakeDocker();
    const job = compilePdf(TEX, docker.spawn);
    exit(docker.calls[0].child, code, output);
    await assertRejects(job, statusCode, message);
    assert.equal(warn.mock.callCount(), 1);
    await assertTwoSlots();
  });
}

test("a missing docker CLI settles once when error and close both fire", async () => {
  const docker = fakeDocker();
  const job = compilePdf(TEX, docker.spawn);
  const { child } = docker.calls[0];
  child.emit("error", Object.assign(new Error("spawn docker ENOENT"), { code: "ENOENT" }));
  child.emit("close", -2);
  await assertRejects(job, 503, /unavailable/);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /docker-missing/);
  await assertTwoSlots();
});

test("spawn throwing is a 503 and frees the slot", async () => {
  const spawn = () => {
    throw Object.assign(new Error("spawn EMFILE"), { code: "EMFILE" });
  };
  await assertRejects(compilePdf(TEX, spawn), 503, /unavailable/);
  await assertTwoSlots();
});

test("EPIPE on stdin is swallowed", async () => {
  const docker = fakeDocker();
  const job = compilePdf(TEX, docker.spawn);
  const { child } = docker.calls[0];
  child.stdin.emit("error", Object.assign(new Error("write EPIPE"), { code: "EPIPE" }));
  exit(child, 125);
  await assertRejects(job, 503, /unavailable/);
});

function assertRemoved(docker) {
  const [run, remove] = docker.calls;
  assert.deepEqual(remove.args, ["rm", "-f", run.args[2]]);
  assert.equal(run.child.kill.mock.callCount(), 1);
  assert.equal(docker.calls.length, 2);
  // A failing "rm" must not crash the process.
  remove.child.emit("error", new Error("spawn docker ENOENT"));
}

test("oversized output removes the container once and frees the slot", async () => {
  const docker = fakeDocker();
  const job = compilePdf(TEX, docker.spawn);
  const { child } = docker.calls[0];
  const megabyte = Buffer.alloc(1024 * 1024, "%PDF");
  for (let i = 0; i < 8; i += 1) child.stdout.emit("data", megabyte);
  child.emit("close", null);
  await assertRejects(job, 422, /too large/);
  assertRemoved(docker);
  await assertTwoSlots();
});

test("output of exactly 5 MB is accepted", async () => {
  const docker = fakeDocker();
  const job = compilePdf(TEX, docker.spawn);
  exit(docker.calls[0].child, 0, { stdout: Buffer.alloc(5 * 1024 * 1024, "%PDF") });
  assert.equal((await job).length, 5 * 1024 * 1024);
});

test("the host backstop removes the container and frees the slot", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const docker = fakeDocker();
  const job = compilePdf(TEX, docker.spawn);
  t.mock.timers.tick(19999);
  assert.equal(docker.calls.length, 1);
  t.mock.timers.tick(1);
  await assertRejects(job, 422, /too long/);
  assertRemoved(docker);
  t.mock.timers.reset();
  await assertTwoSlots();
});

const hasImage = spawnSync("docker", ["image", "inspect", IMAGE], { stdio: "ignore" }).status === 0;

test("compiles a real document", { skip: !hasImage && "docker or the TeX image is absent" }, async () => {
  const pdf = await compilePdf(TEX);
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
});
