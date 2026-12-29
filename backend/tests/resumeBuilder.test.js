import assert from "node:assert/strict";
import { after, test } from "node:test";
import jwt from "jsonwebtoken";

process.env.NODE_ENV = "production";
process.env.JWT_SECRET = "test-secret";
delete process.env.LATEX_PDF_ENABLED;

const { default: app } = await import("../src/app.js");
const { default: User } = await import("../src/models/User.js");
const { default: Resume } = await import("../src/models/Resume.js");
const { default: ResumeDraft } = await import("../src/models/ResumeDraft.js");

const drafts = new Map();
let latestResume = null;
User.findById = (id) => ({ select: async () => ({ _id: id, name: `User ${id}`, email: `${id}@example.com`, targetRole: "Data Analyst" }) });
Resume.findOne = () => ({ sort: async () => latestResume });
ResumeDraft.findOne = async ({ user }) => drafts.get(user) ?? null;
ResumeDraft.findOneAndUpdate = async ({ user }, update) => {
  drafts.set(user, { user, ...structuredClone(update) });
  return drafts.get(user);
};

const server = app.listen(0);
after(() => server.close());

async function call(method, path, { user = "alice", body } = {}) {
  const headers = { "content-type": "application/json" };
  if (user) headers.authorization = `Bearer ${jwt.sign({ id: user }, process.env.JWT_SECRET)}`;
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/resume-builder${path}`, {
    method,
    headers,
    body: body && JSON.stringify(body)
  });
  const text = await response.text();
  const json = response.headers.get("content-type").includes("json") ? JSON.parse(text) : undefined;
  return { status: response.status, headers: response.headers, text, json };
}

const payload = (content, template = "classic") => ({ template, content });

test("every route needs a token", async () => {
  for (const [method, path] of [["GET", "/"], ["PUT", "/"], ["POST", "/tex"], ["POST", "/pdf"]]) {
    assert.equal((await call(method, path, { user: null })).status, 401, `${method} ${path}`);
  }
});

test("pre-fills from the profile and skills only, never from analysis prose", async () => {
  latestResume = { analysis: { topSkills: [], technicalSkills: ["React"], summary: "NOTE", candidateHeadline: "NOTE", projectHighlights: ["NOTE"] } };
  const { status, json, text } = await call("GET", "/", { user: "bob" });
  assert.equal(status, 200);
  assert.deepEqual(json.draft.content.skills, ["React"]);
  assert.equal(json.draft.content.name, "User bob");
  assert.equal(json.draft.content.email, "bob@example.com");
  assert.equal(json.draft.content.headline, "Data Analyst");
  assert.doesNotMatch(text, /NOTE/);
  assert.equal(json.pdfEnabled, false);
  assert.deepEqual(json.templates.map((template) => template.id), ["classic", "compact"]);
  assert.equal(drafts.has("bob"), false, "pre-fill must not be saved");
});

test("saves, reloads identically, drops unknown fields and keeps users apart", async () => {
  latestResume = null;
  const sent = payload({ name: " Asha ", skills: ["C#", "\u2713"], experience: [{ title: "Intern", bullets: ["a"], extra: 1 }], extra: "x" }, "compact");
  const saved = await call("PUT", "/", { body: { ...sent, user: "mallory" } });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.draft.content.name, " Asha ");
  assert.equal("extra" in saved.json.draft.content, false);
  assert.equal("extra" in saved.json.draft.content.experience[0], false);
  assert.deepEqual((await call("GET", "/")).json.draft, saved.json.draft);
  assert.deepEqual((await call("PUT", "/", { body: saved.json.draft })).json.draft, saved.json.draft);
  assert.equal((await call("GET", "/", { user: "carol" })).json.draft.content.name, "User carol");
  assert.deepEqual([...drafts.keys()], ["alice"]);
});

test("refuses wrong types and oversize input with a readable message", async () => {
  const cases = [
    [payload({ name: ["A"] }), "Name must be text."],
    [payload({ name: { $gt: "" } }), "Name must be text."],
    [payload({ name: null }), "Name must be text."],
    [payload({ skills: "React" }), "Skills must be a list."],
    [payload({ skills: [["React"]] }), "Skill 1 must be text."],
    [payload({ experience: [{ bullets: ["ok", 5] }] }), "Experience 1, bullet 2 must be text."],
    [payload({ experience: [{ title: {} }] }), "Experience 1, title must be text."],
    [payload({ projects: ["x"] }), "Project 1 must be an object."],
    [payload({ summary: "a".repeat(2001) }), "Summary can be at most 2000 characters."],
    [payload({ education: Array(11).fill({}) }), "Education can have at most 10 entries."],
    [payload([]), "Resume content must be an object."],
    [{ template: "classic" }, "Resume content must be an object."],
    [payload({}, ["classic"]), "Choose a valid resume template"],
    [payload({}, "fancy"), "Choose a valid resume template"]
  ];
  for (const [body, message] of cases) {
    for (const [method, path] of [["PUT", "/"], ["POST", "/tex"]]) {
      const response = await call(method, path, { user: "dave", body });
      assert.deepEqual([response.status, response.json], [422, { message }], `${path} ${message}`);
    }
  }
  assert.equal(drafts.has("dave"), false);
});

test("downloads .tex built from the posted fields", async () => {
  const response = await call("POST", "/tex", { body: payload({ name: "Asha \\input{x}" }) });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/plain/);
  assert.equal(response.headers.get("content-disposition"), "attachment; filename=\"resume.tex\"");
  assert.match(response.text, /Asha \\textbackslash\{\}input\\\{x\\\}/);
});

test("reports unsupported characters on export, without server detail", async () => {
  const response = await call("POST", "/tex", { body: payload({ name: "A", skills: ["\u0939"] }) });
  assert.deepEqual([response.status, response.json], [422, { message: "Skill 1: \"\u0939\" is not supported in LaTeX export." }]);
});

test("PDF export is off by default and limited per user", async () => {
  const body = payload({ name: "A" });
  const first = await call("POST", "/pdf", { user: "erin", body });
  assert.equal(first.status, 503);
  assert.deepEqual(Object.keys(first.json), ["message"]);
  assert.match(first.json.message, /\.tex/);
  for (let i = 1; i < 10; i++) await call("POST", "/pdf", { user: "erin", body });
  assert.equal((await call("POST", "/pdf", { user: "erin", body })).status, 429);
  assert.equal((await call("POST", "/pdf", { user: "frank", body })).status, 503);
});
