import test from "node:test";
import assert from "node:assert/strict";
import { detectSkills, resolveRole, ROLE_TERMS, scoreResume, WEIGHTS } from "../src/services/atsScoring.service.js";

const now = new Date("2026-06-15T00:00:00Z");
const role = "Full Stack Developer";
const score = (text, target = role) => scoreResume(text, target, now);
const names = (text) => detectSkills(text).map((skill) => skill.name);
const years = (text) => score(text).experienceLevel.years;

const senior = `Experience
Senior Engineer, Acme, Jan 2019 - Present
- Built React and TypeScript apps used by 40000 users.
- Designed REST APIs in Node.js and Express with MongoDB, SQL, Docker and CI/CD; cut latency 45%.
Education
B.Tech Computer Science, 2014 - 2018`;
const student = "Student. Built a todo project with React, HTML and CSS.";
const chef = "Head chef. Excellent at digital ordering, expressed interest in food safety laws, quick reaction time. Excel at teamwork. React quickly. Express delivery.";

test("materially different resumes get distinguishable scores", () => {
  const [a, b, c] = [senior, student, chef].map((text) => score(text).scores.overall);
  assert.ok(a > b + 20, `${a} vs ${b}`);
  assert.ok(b > c, `${b} vs ${c}`);
});

test("same input gives the same result", () => {
  const first = score(senior);
  for (let run = 0; run < 4; run += 1) assert.deepEqual(score(senior), first);
});

test("empty, null and non-string text score zero without throwing", () => {
  for (const text of ["", "   \n\t ", null, undefined, 42, {}]) {
    const result = scoreResume(text, role, now);
    assert.deepEqual(result.scores, { overall: 0, keyword: 0, skills: 0, experience: 0, education: 0 });
    assert.equal(result.roleFitScore, 0);
    assert.deepEqual(result.matchedKeywords, []);
    assert.deepEqual(result.detectedSkills, []);
    assert.equal(result.weaknesses.length, 1);
    assert.equal(result.recommendations.length, 1);
  }
});

test("text without skills matches nothing", () => {
  const result = score("Registered nurse. Patient advocacy and triage.");
  assert.deepEqual(result.detectedSkills, []);
  assert.equal(result.scores.keyword, 0);
  assert.equal(result.scores.skills, 0);
});

test("the target role changes the result", () => {
  const frontend = score(senior, "Frontend Developer");
  const analyst = score(senior, "Data Analyst");
  assert.ok(frontend.scores.overall > analyst.scores.overall);
  assert.equal(analyst.targetRole, "Data Analyst");
});

test("unknown or missing role falls back to Full Stack Developer", () => {
  for (const target of [undefined, null, "", "Chef", "toString"]) {
    assert.equal(resolveRole(target), role);
    assert.equal(scoreResume(senior, target, now).targetRole, role);
  }
});

test("ordinary words and longer words are not skills", () => {
  assert.deepEqual(names(chef), []);
  assert.deepEqual(names("I react to reactive changes and express myself; digital outlaws draw; go above; a spark of joy; a hip flask."), []);
  assert.ok(!names("JavaScript").includes("Java"));
  assert.ok(!names("NoSQL").includes("SQL"));
  assert.ok(!names("Go-to-market lead. Go getter.").includes("Go"));
  assert.ok(!names("American Express card support").includes("Express"));
});

test("aliases and punctuated names match", () => {
  const cases = {
    "Node.js.": "Node.js", nodejs: "Node.js", "react.js": "React", ReactJS: "React", "REACT,": "React", postgres: "PostgreSQL",
    k8s: "Kubernetes", "RESTful APIs": "REST API", "restful api": "REST API", "github.com/someone": "Git", GitLab: "Git",
    "C++": "C++", "C#,": "C#", "Skills: Go, Rust": "Go", Golang: "Go", "MS Excel": "Excel", "Excel, Word": "Excel", Express: "Express"
  };
  for (const [text, expected] of Object.entries(cases)) assert.ok(names(text).includes(expected), `${text} -> ${expected}`);
  assert.ok(names("MySQL").includes("SQL"));
  assert.ok(names("PostgreSQL").includes("SQL"));
});

test("demonstrated means used near an action verb, not only listed", () => {
  assert.equal(detectSkills("Built a service with Python.")[0].demonstrated, true);
  assert.equal(detectSkills("Python")[0].demonstrated, false);
  assert.equal(detectSkills("Skills: Python\nBuilt many things.")[0].demonstrated, false);
});

test("repeating words does not raise the score", () => {
  const once = "React JavaScript";
  const many = `${once} `.repeat(500);
  assert.deepEqual(score(many).scores, score(once).scores);
});

test("overall is the weighted sum of the parts and every score is an integer in range", () => {
  assert.equal(Object.values(WEIGHTS).reduce((sum, weight) => sum + Math.round(weight * 100), 0), 100);
  assert.deepEqual(WEIGHTS, { keyword: 0.3, skills: 0.3, experience: 0.25, education: 0.15 });
  const stuffed = `${Object.values(ROLE_TERMS).flat().join(", ")} 40 years of experience. Built. 99% PhD Computer Science`;
  for (const text of [senior, student, chef, stuffed, ""]) {
    for (const target of Object.keys(ROLE_TERMS)) {
      const { scores, roleFitScore } = score(text, target);
      const expected = Math.round((30 * scores.keyword + 30 * scores.skills + 25 * scores.experience + 15 * scores.education) / 100);
      assert.equal(scores.overall, expected);
      assert.equal(roleFitScore, scores.overall);
      for (const value of Object.values(scores)) assert.ok(Number.isInteger(value) && value >= 0 && value <= 100, `${value}`);
    }
  }
});

test("matched, missing and suggested keywords partition the role terms", () => {
  for (const [target, terms] of Object.entries(ROLE_TERMS)) {
    assert.ok(terms.length >= 14 && terms.length <= 16, target);
    const result = score(senior, target);
    const all = [...result.matchedKeywords, ...result.missingKeywords, ...result.suggestedKeywords];
    assert.deepEqual(all.sort(), [...terms].sort());
  }
});

test("date ranges merge, and Present uses the reference date", () => {
  assert.equal(years("Jan 2020 - Dec 2021\nJun 2020 - Dec 2020"), 2);
  assert.equal(years("2019-2023"), 4);
  assert.equal(years("January 2019 – March 2021"), 2.3);
  assert.equal(years("06/2019 — 05/2021"), 2);
  assert.equal(years("Jan 2025 - Present"), 1.5);
  assert.equal(scoreResume("Jan 2025 - Present", role, new Date("2028-12-01T00:00:00Z")).experienceLevel.years, 4);
  assert.equal(scoreResume("Jan 2025 - Present", role).experienceLevel.years, 0);
});

test("stated years count, company ages do not", () => {
  assert.equal(years("5+ years of professional experience"), 5);
  assert.equal(years("Experience: 3 years"), 3);
  assert.equal(years("Joined a 20 year old company to gain experience."), 0);
});

test("education date ranges are not work experience", () => {
  assert.equal(years("Education\nB.Sc Computer Science\n2015 - 2019"), 0);
  assert.equal(years("B.Tech, 2015 - 2019"), 0);
  assert.equal(years("Education: State University 2015-2019\nExperience\n2020 - 2022"), 2);
});

test("a school or university can be an employer", () => {
  assert.equal(years("Experience\nNurse, City University Hospital, 2019 - 2022"), 3);
  assert.equal(years("Education\nB.Sc 2012 - 2016\nCareer History\nAcme 2019 - 2022"), 3);
});

test("degrees are detected with field relevance", () => {
  const education = (text) => score(text).scores.education;
  for (const text of ["PhD in Computer Science"]) assert.equal(education(text), 100);
  for (const text of ["M.Tech CSE", "MCA", "MS in Data Science", "Master's in Software Engineering"]) assert.equal(education(text), 90, text);
  for (const text of ["B.Tech Computer Science", "B.E. Electronics", "BSc Mathematics", "BCA", "BE in Information Technology"]) assert.equal(education(text), 80, text);
  assert.equal(education("Diploma in Computer Applications"), 60);
  assert.equal(education("Bachelor of Arts in History"), 55);
  assert.equal(education("MBA"), 65);
  assert.ok(education("B.Tech Computer Science. MBA.") >= 80);
});

test("job words that look like degrees are not degrees", () => {
  for (const text of ["Certified Scrum Master", "Scrum Master in a software team", "Merged into the master branch", "MS Office and MS Excel", "Willing to be on call", "High school diploma", "Threw a bachelor party", "Contact: someone@b.com", "Senior BA Data team"]) {
    assert.equal(score(text).scores.education, 0, text);
  }
});

test("action and result bonuses need evidence", () => {
  assert.equal(score("React").scores.experience, 0);
  assert.equal(score("Built it.").scores.experience, 15);
  assert.equal(score("Built it for 200 users.").scores.experience, 30);
});

test("common phrasings of years count, including wrapped PDF lines", () => {
  assert.equal(years("8 years as a backend engineer"), 8);
  assert.equal(years("10+ years building web applications"), 10);
  assert.equal(years("Over 6 years of professional\nexperience in software"), 6);
  assert.equal(years("4 years as a student"), 0);
  assert.equal(years("B.Tech, 4 years\nExperience\nIntern"), 0);
  assert.equal(years("children aged 5 years"), 0);
});

test("an ECE degree counts as a related field", () => {
  assert.equal(score("BTech in ECE").scores.education, 80);
});
