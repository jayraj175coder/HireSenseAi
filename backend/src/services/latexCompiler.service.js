import { spawn as nodeSpawn } from "node:child_process";
import { randomUUID } from "node:crypto";

const IMAGE = "texlive/texlive@sha256:5de8ff3572cc92078b2161d221c0b97fbd555aec216538b43b8bc3bdd3dae031";
const SCRIPT =
  "cat >doc.tex && timeout -k 2 10 pdflatex -no-shell-escape -interaction=nonstopmode -halt-on-error doc.tex >&2 && cat doc.pdf";
const RUN_ARGS = [
  "--rm", "-i", "--pull", "never", "--init",
  "--network", "none",
  "--read-only",
  "--tmpfs", "/work:rw,noexec,nosuid,nodev,size=32m,mode=1777",
  "-w", "/work",
  "--memory", "256m",
  "--memory-swap", "256m",
  "--cpus", "1",
  "--pids-limit", "64",
  "--cap-drop", "ALL",
  "--security-opt", "no-new-privileges",
  "--user", "65534:65534",
  "-e", "HOME=/work",
  "-e", "openout_any=p"
];

const MAX_JOBS = 2;
const MAX_PDF_BYTES = 5 * 1024 * 1024;
// Longer than the 10 s (+2 s kill grace) limit inside the container, to allow for container start.
const HOST_TIMEOUT_MS = 20000;

const UNAVAILABLE = [503, "PDF export is unavailable on this server."];
const FAILURES = {
  disabled: [503, "PDF export is not enabled on this server."],
  "docker-missing": UNAVAILABLE,
  "daemon-down": UNAVAILABLE,
  "docker-run": UNAVAILABLE,
  busy: [503, "PDF export is busy. Try again shortly."],
  timeout: [422, "The PDF took too long to build."],
  tex: [422, "The resume could not be compiled to PDF."],
  oversized: [422, "The PDF is too large to export."]
};

let active = 0;

export function isPdfEnabled() {
  return process.env.LATEX_PDF_ENABLED === "true";
}

// Never log stderr: TeX error lines can quote the resume.
function failure(reason, code) {
  const [statusCode, message] = FAILURES[reason];
  console.warn(`PDF compile failed: ${reason}${code === undefined ? "" : ` (exit ${code})`}`);
  const error = new Error(`${message} You can still download the .tex file.`);
  error.statusCode = statusCode;
  return error;
}

function runDocker(tex, spawn) {
  return new Promise((resolve) => {
    const name = `hiresense-latex-${randomUUID()}`;
    const child = spawn("docker", ["run", "--name", name, ...RUN_ARGS, IMAGE, "sh", "-c", SCRIPT]);
    const chunks = [];
    let size = 0;
    let stderr = "";
    let timer;

    const settle = (result) => {
      clearTimeout(timer);
      resolve(result);
    };
    // Killing the CLI leaves the container running, so remove it by name as well.
    const stop = (reason) => {
      spawn("docker", ["rm", "-f", name], { stdio: "ignore" }).on("error", () => {});
      child.kill("SIGKILL");
      settle({ reason });
    };

    child.on("error", (error) => {
      settle({ reason: error.code === "ENOENT" ? "docker-missing" : "docker-run", code: error.code });
    });
    child.on("close", (code) => {
      const pdf = Buffer.concat(chunks);
      if (code === 0 && pdf.subarray(0, 4).toString() === "%PDF") return settle({ pdf });

      let reason = "tex";
      if (code === 124 || code === 137) reason = "timeout";
      else if (/^(docker: )?(failed to connect to the docker API|Cannot connect to the Docker daemon)/m.test(stderr)) {
        reason = "daemon-down";
      } else if (code === 125 || code === null) reason = "docker-run";
      settle({ reason, code });
    });
    child.stdout.on("data", (chunk) => {
      if (size > MAX_PDF_BYTES) return;
      size += chunk.length;
      if (size > MAX_PDF_BYTES) stop("oversized");
      else chunks.push(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr = (stderr + chunk.subarray(-2000)).slice(-2000);
    });
    // EPIPE when docker exits before reading; "close" reports the real outcome.
    child.stdin.on("error", () => {});

    timer = setTimeout(stop, HOST_TIMEOUT_MS, "timeout");
    child.stdin.end(tex);
  });
}

export async function compilePdf(tex, spawn = nodeSpawn) {
  if (!isPdfEnabled()) throw failure("disabled");
  if (active >= MAX_JOBS) throw failure("busy");

  active += 1;
  try {
    // The catch covers spawn throwing, or returning no pipes when out of file descriptors.
    const { pdf, reason, code } = await runDocker(tex, spawn).catch((error) => ({
      reason: "docker-run",
      code: error.code
    }));
    if (pdf) return pdf;
    throw failure(reason, code);
  } finally {
    active -= 1;
  }
}
