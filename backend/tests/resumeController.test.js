import test from "node:test";
import assert from "node:assert/strict";
import { GoogleGenerativeAI } from "@google/generative-ai";
import mammoth from "mammoth";
import { getResume, listResumes, uploadResume } from "../src/controllers/resume.controller.js";
import Resume from "../src/models/Resume.js";
import { scoreResume } from "../src/services/atsScoring.service.js";

// No database and no network: the collection and the provider are stubbed.
for (const key of ["GEMINI_API_KEY", "OPENAI_API_KEY", "AI_PROVIDER"]) delete process.env[key];
globalThis.fetch = () => { throw new Error("network is blocked in tests"); };

const userId = "a".repeat(24);
const user = { _id: userId, targetRole: "Full Stack Developer" };
const createdAt = new Date("2025-03-10T00:00:00Z");
const text = "Experience\nJan 2023 - Present\nBuilt a project with React and Node.js for 200 users.";

let writes = [];
let writeError = null;
Resume.collection.insertOne = async () => ({ acknowledged: true });
Resume.collection.updateOne = async (filter, update) => {
  if (writeError) throw writeError;
  writes.push({ filter, update });
  return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
};

const stored = (analysis, extractedText = text) =>
  Resume.hydrate({ _id: "b".repeat(24), user: userId, originalName: "a.pdf", fileName: "a.pdf", mimeType: "application/pdf", size: 1, path: "a", extractedText, analysis, createdAt, updatedAt: createdAt });

async function call(handler, req) {
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = JSON.parse(JSON.stringify(body)); this.done(); } };
  await new Promise((resolve, reject) => {
    res.done = resolve;
    handler(req, res, reject);
  });
  return res;
}

async function list(t, resume, currentUser = user) {
  const find = t.mock.method(Resume, "find", () => ({ sort: async () => [resume] }));
  const res = await call(listResumes, { user: currentUser });
  assert.deepEqual(find.mock.calls[0].arguments, [{ user: userId }]);
  return res;
}

test.beforeEach(() => {
  writes = [];
  writeError = null;
});

// The parser library is mocked: these tests cover the controller, not document parsing.
async function upload(t, extracted, reply) {
  t.mock.method(mammoth, "extractRawText", async () => ({ value: extracted }));
  if (reply) {
    process.env.GEMINI_API_KEY = "stub";
    t.after(() => delete process.env.GEMINI_API_KEY);
    t.mock.method(GoogleGenerativeAI.prototype, "getGenerativeModel", () => ({ generateContent: async () => ({ response: { text: () => reply } }) }));
  }
  const mimetype = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  return call(uploadResume, { user, file: { path: "unused.docx", mimetype, originalname: "a.docx", filename: "a.docx", size: 1 } });
}

for (const providerScore of ['"85/100"', "150"]) {
  test(`upload ignores a provider score of ${providerScore}`, async (t) => {
    const res = await upload(t, "Built a React app.", `{"summary":"from provider","roleFitScore":${providerScore},"scores":{"overall":${providerScore}}}`);
    const { analysis, extractedText, createdAt: created } = res.body.resume;
    const expected = scoreResume(extractedText, user.targetRole, new Date(created));
    assert.equal(res.statusCode, 201);
    assert.equal(analysis.summary, "from provider");
    assert.deepEqual(analysis.scores, expected.scores);
    assert.equal(analysis.roleFitScore, expected.scores.overall);
  });
}

test("upload of a file without text scores zero", async (t) => {
  const res = await upload(t, "");
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.resume.extractedText, "");
  assert.equal(res.body.resume.analysis.scores.overall, 0);
});

test("a legacy record is rescored from its creation date and written once", async (t) => {
  const res = await list(t, stored({ summary: "old", roleFitScore: 92, suggestedRoles: ["AI Engineer"] }));
  const [resume] = res.body.resumes;
  const expected = scoreResume(text, user.targetRole, createdAt);
  assert.equal(resume.analysis.roleFitScore, expected.scores.overall);
  assert.deepEqual(resume.analysis.scores, expected.scores);
  assert.equal(resume.analysis.experienceLevel.years, 2.3);
  assert.equal(resume.analysis.summary, "old");
  assert.deepEqual(resume.analysis.suggestedRoles, ["AI Engineer"]);
  assert.equal(resume.extractedText, undefined);
  assert.ok(resume.textPreview.startsWith("Experience"));

  assert.equal(writes.length, 1);
  assert.equal(String(writes[0].filter.user), userId);
  assert.deepEqual(Object.keys(writes[0].update), ["$set"]);
  assert.deepEqual(Object.keys(writes[0].update.$set).sort(), Object.keys(expected).map((key) => `analysis.${key}`).sort());
});

test("an up-to-date record is not written", async (t) => {
  const res = await list(t, stored({ summary: "kept", ...scoreResume(text, user.targetRole, createdAt) }));
  assert.equal(res.body.resumes[0].analysis.summary, "kept");
  assert.equal(writes.length, 0);
});

test("invalid stored scores are recomputed", async (t) => {
  const current = scoreResume(text, user.targetRole, createdAt);
  await list(t, stored({ ...current, scores: { ...current.scores, overall: 150 } }));
  assert.equal(writes.length, 1);
});

test("changing the target role rescores", async (t) => {
  const res = await list(t, stored(scoreResume(text, user.targetRole, createdAt)), { ...user, targetRole: "Data Analyst" });
  assert.equal(res.body.resumes[0].analysis.targetRole, "Data Analyst");
  assert.equal(writes.length, 1);
});

test("a failing write still returns the computed scores", async (t) => {
  writeError = new Error("write refused");
  const warn = t.mock.method(console, "warn", () => {});
  const res = await list(t, stored({ roleFitScore: 92 }));
  assert.equal(res.statusCode, 200);
  assert.ok(Number.isInteger(res.body.resumes[0].analysis.scores.overall));
  assert.equal(warn.mock.callCount(), 1);
});

test("getResume rescores and filters by owner", async (t) => {
  const findOne = t.mock.method(Resume, "findOne", async () => stored({ roleFitScore: 92 }, ""));
  const res = await call(getResume, { user, params: { id: "b".repeat(24) } });
  assert.deepEqual(findOne.mock.calls[0].arguments, [{ _id: "b".repeat(24), user: userId }]);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.resume.analysis.roleFitScore, 0);
});

test("the model keeps the createdAt used for scoring", async () => {
  const resume = await Resume.create({ user: userId, originalName: "a.pdf", fileName: "a.pdf", mimeType: "application/pdf", size: 1, path: "a", createdAt });
  assert.deepEqual(resume.createdAt, createdAt);
});
