import test from "node:test";
import assert from "node:assert/strict";
import Resume from "../src/models/Resume.js";
import { analyzeResume } from "../src/services/ai.service.js";
import { scoreResume } from "../src/services/atsScoring.service.js";

for (const key of ["GEMINI_API_KEY", "OPENAI_API_KEY", "AI_PROVIDER"]) delete process.env[key];

const text = `Experience
Jan 2020 - Present
Built a project with React and Node.js for 200 users. Deployed with GitHub, VS Code and Vercel.
Education
B.Tech Computer Science`;
const base = { user: "0".repeat(24), originalName: "a.pdf", fileName: "a.pdf", mimeType: "application/pdf", size: 1, path: "a" };

test("the model keeps every scorer field", () => {
  const result = scoreResume(text, "Full Stack Developer", new Date("2026-06-15T00:00:00Z"));
  const resume = new Resume({ ...base, analysis: result });
  assert.equal(resume.validateSync(), undefined);
  const stored = resume.toObject().analysis;
  for (const [key, value] of Object.entries(result)) assert.deepEqual(stored[key], value, key);
});

test("fallback analysis leaves scoring to the scorer and keeps role suggestions", async () => {
  const analysis = await analyzeResume(text);
  assert.equal(analysis.roleFitScore, undefined);
  assert.deepEqual(analysis.suggestedRoles, ["Full Stack Developer", "Frontend Developer", "Backend Developer"]);
  assert.deepEqual(analysis.topSkills, ["React", "Node.js", "Git"]);
  assert.deepEqual(analysis.tools, ["GitHub", "VS Code", "Vercel"]);
});

test("fallback analysis of empty text claims no skills or experience", async () => {
  const analysis = await analyzeResume("");
  assert.equal(analysis.candidateHeadline, "Software candidate");
  assert.deepEqual(analysis.technicalSkills, []);
});
