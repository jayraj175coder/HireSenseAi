import assert from "node:assert/strict";
import { test } from "node:test";
import { TEMPLATES, escapeLatex, renderResume } from "../src/services/latexResume.service.js";

// Every field a user can type into, filled with the same value.
const fill = (value) => ({
  name: value,
  headline: value,
  email: value,
  phone: value,
  location: value,
  links: [value, value],
  summary: value,
  skills: [value, value],
  experience: [{ title: value, organization: value, location: value, start: value, end: value, bullets: [value, value] }],
  education: [{ degree: value, institution: value, start: value, end: value, details: value }],
  projects: [{ name: value, link: value, bullets: [value] }]
});

// What is left after removing the escaper's own output: every command and special character TeX would act on.
const structure = (tex) =>
  tex
    .replace(/\\(?:textbackslash|textasciicircum|textasciitilde|textless|textgreater|textquotedbl|textquotesingle|textasciigrave)\{\}|\\penalty5000\{\}|\\[{}$&#%_]|\{\[\}|\{\]\}|\{\*\}|(?<=[-,!?])\{\}/g, "")
    .match(/\\(?:[a-zA-Z@]+|[^a-zA-Z@])|\^\^|[{}[\]%$&#^~_]/g);

const body = (tex) => tex.slice(tex.indexOf("\\begin{document}"));
const is422 = (message) => (error) => error.statusCode === 422 && (message instanceof RegExp ? message.test(error.message) : error.message === message);

test("escapes every special character", () => {
  const expected = {
    "%": "\\%",
    _: "\\_",
    $: "\\$",
    "&": "\\&",
    "{": "\\{",
    "}": "\\}",
    "#": "\\#",
    "^": "\\textasciicircum{}",
    "~": "\\textasciitilde{}",
    "\\": "\\textbackslash{}",
    "<": "\\textless{}",
    ">": "\\textgreater{}",
    "\"": "\\textquotedbl{}",
    "'": "\\textquotesingle{}",
    "`": "\\textasciigrave{}",
    "[": "{[}",
    "]": "{]}",
    "*": "{*}"
  };
  for (const [input, output] of Object.entries(expected)) assert.equal(escapeLatex(input), output, input);
});

test("escapes in one pass, so no replacement is escaped again", () => {
  assert.equal(escapeLatex("a\\b{c}"), "a\\textbackslash{}b\\{c\\}");
  assert.equal(escapeLatex("\\{}"), "\\textbackslash{}\\{\\}");
});

test("keeps TeX ligatures apart", () => {
  assert.equal(escapeLatex("--x ,, ?` !` \u2019\u2019 \u2013-"), "-{}-{}x ,{},{} ?{}\\textasciigrave{} !{}\\textasciigrave{} \u2019{}\u2019{} \u2013{}-{}");
});

for (const payload of [
  "\\input{/etc/passwd}",
  "\\immediate\\write18{touch marker}",
  "\\input|\"touch marker\"",
  "\\newwrite\\f\\openout\\f=../up.txt",
  "\\def\\x{\\x}\\x",
  "^^5cinput{x}",
  "^^5c^^69nput{x}",
  "\\end{document}",
  "\\catcode`\\%=12 %",
  "}{$&#_~^ [1] *"
]) {
  test(`payload adds no TeX command in any field: ${payload}`, () => {
    for (const { id } of TEMPLATES) {
      assert.deepEqual(structure(renderResume(id, fill(payload))), structure(renderResume(id, fill("x"))));
    }
  });
}

test("line breaks inside a field cannot start a paragraph", () => {
  const tex = renderResume("classic", fill("one\r\n\r\ntwo\u2028three\fend"));
  assert.ok(tex.includes("one two three end"));
  assert.doesNotMatch(body(tex), /\n\s*\n|\r|\f|\u2028/);
});

test("names the field and character that cannot be exported", () => {
  const content = { name: "A", experience: [{ bullets: ["fine", "done \u0939"] }] };
  assert.throws(() => renderResume("classic", content), is422("Experience 1, bullet 2: \"\u0939\" is not supported in LaTeX export."));
  assert.throws(() => renderResume("classic", { name: "A", skills: ["", "Go\u0001"] }), is422("Skill 2: invisible character U+0001 is not supported in LaTeX export."));
  assert.throws(() => renderResume("classic", { name: "\u0905" }), is422(/^Name: /));
  assert.throws(() => renderResume("classic", { name: "A", education: [{}, { degree: "\u{1F600}" }] }), is422(/^Education 2, degree: /));
  assert.throws(() => renderResume("classic", { name: "A", projects: [{ link: "\uE000" }] }), is422("Project 1, link: invisible character U+E000 is not supported in LaTeX export."));
  // Extracts wrongly or not at all from the PDF, so it is refused rather than printed.
  assert.throws(() => escapeLatex("\u0101"), is422(/not supported/));
});

test("normalises rupee, NFD input and characters with a plain equivalent", () => {
  assert.equal(escapeLatex("\u20B9500 and \u20B9 40"), "Rs. 500 and Rs. 40");
  assert.equal(escapeLatex("Jose\u0301"), "Jos\u00E9");
  assert.equal(escapeLatex("a\u00A0b\u2003c\u202Fd"), "a b c d");
  assert.equal(escapeLatex("e\u2010f\u2011g\u2212h"), "e-{}f-{}g-{}h");
  assert.equal(escapeLatex("wait\u2026"), "wait...");
  assert.equal(escapeLatex("\uFEFFze\u200Bro\u00ADwidth\u200D"), "zerowidth");
  assert.equal(escapeLatex("\u25CF \u25AA \u25E6 \uF0B7"), "\u2022 \u2022 \u2022 \u2022");
});

test("omits empty sections, entries, separators and bullet lists", () => {
  const nameOnly = renderResume("classic", { name: "Asha Testperson" });
  assert.doesNotMatch(body(nameOnly), /\\section|itemize|textbar|\\textbf/);

  const blank = renderResume("classic", { ...fill("  "), name: "A" });
  assert.equal(body(blank), body(renderResume("classic", { name: "A" })));

  const partial = body(renderResume("classic", { name: "A", email: "a@example.com", experience: [{}, { start: "2024", bullets: ["", " "] }] }));
  assert.match(partial, /\\section\*\{Experience\}\n2024\\par/);
  assert.doesNotMatch(partial, /textbar|itemize|--|medskip|Summary|Education/);
});

test("both templates share one body and differ only in preamble", () => {
  const [classic, compact] = TEMPLATES.map(({ id }) => renderResume(id, fill("x")));
  assert.equal(body(classic), body(compact));
  assert.notEqual(classic, compact);
  assert.doesNotMatch(classic + compact, /titlesec|seqsplit|tabular|\\today/);
});

test("rejects an unknown template and a missing name", () => {
  for (const id of ["fancy", "__proto__", "constructor", undefined]) {
    assert.throws(() => renderResume(id, { name: "A" }), is422("Unknown resume template."));
  }
  for (const content of [undefined, {}, { name: " \u200B " }]) {
    assert.throws(() => renderResume("classic", content), is422("Name is required to build a resume."));
  }
});

test("adds break points to long runs without splitting an escape sequence", () => {
  assert.equal(escapeLatex("a".repeat(30)), "a".repeat(30));
  assert.equal(escapeLatex("a".repeat(31)), ["a".repeat(10), "a".repeat(10), "a".repeat(10), "a"].join("\\penalty5000{}"));
  const run = escapeLatex("%\\".repeat(40));
  assert.equal(run.split("\\penalty5000{}").length, 8);
  assert.equal(run.replaceAll("\\penalty5000{}", ""), "\\%\\textbackslash{}".repeat(40));
});

test("a pasted bullet marker is not printed twice", () => {
  const tex = renderResume("classic", { name: "A", projects: [{ name: "P", bullets: ["\u2022 Built it", "\u25CF", "Kept a \u2022 b"] }] });
  assert.ok(tex.includes("\\item Built it\n\\item Kept a \u2022 b\n"));
});

test("common resume symbols are written as LaTeX commands", () => {
  assert.equal(escapeLatex("\u2713 \u2265 99%"), "\\ding{51} \\ensuremath{\\geq} 99\\%");
  for (const symbol of "\u2194\u21D2\u221E\u2248\u2264\u2265\u2605\u2713\u2714\u2717") {
    assert.match(escapeLatex(symbol), /^\\(?:ding\{\d+\}|ensuremath\{\\[A-Za-z]+\})$/);
  }
});
