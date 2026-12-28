const term = (name, category, anyCase, exactCase) => ({
  name,
  category,
  patterns: [anyCase && wholeTerm(anyCase, "gi"), exactCase && wholeTerm(exactCase, "g")].filter(Boolean)
});

// Lookarounds instead of \b so that C++, C# and Node.js match and Java does not match JavaScript.
function wholeTerm(source, flags) {
  return new RegExp(`(?<![A-Za-z0-9_+#])(?:${source})(?![A-Za-z0-9_+#])`, flags);
}

// Names that are ordinary English words are matched only in proper-noun or all-caps form.
const CATALOG = [
  term("React", "frontend", "react\\.js|reactjs|react native", "React(?! (?:to|quickly|fast)\\b)|REACT"),
  term("JavaScript", "language", "javascript|ecmascript|es6"),
  term("TypeScript", "language", "typescript"),
  term("Node.js", "backend", "node\\.js|nodejs|node js"),
  term("Express", "backend", "express\\.js|expressjs", "(?<!American )Express(?! (?:delivery|interest|their|your|my|ideas)\\b)|EXPRESS"),
  term("MongoDB", "database", "mongo ?db|mongo"),
  term("Python", "language", "python"),
  term("Java", "language", "java"),
  term("SQL", "database", "(?:my|postgre)?sql|sqlite|postgres"),
  term("HTML", "frontend", "html5?"),
  term("CSS", "frontend", "css3?|scss"),
  term("Tailwind", "frontend", "tailwind ?css", "Tailwind|TAILWIND"),
  term("Redux", "frontend", "redux toolkit", "Redux|REDUX"),
  term("REST API", "backend", "rest(?:ful)? apis?|restful(?: (?:web )?services?)?"),
  term("Git", "tool", "git|github|gitlab"),
  term("Docker", "devops", "docker(?:ized?|file)?"),
  term("AWS", "devops", "aws|amazon web services"),
  term("Machine Learning", "ai", "machine[ \\n-]learning", "ML"),
  term("Data Analysis", "data", "data[ \\n-]analy(?:sis|tics|st)"),
  term("Excel", "data", "(?:ms|microsoft) excel", "Excel(?! (?:at|in)\\b)|EXCEL(?! (?:AT|IN)\\b)"),
  term("Power BI", "data", "power[ -]?bi"),
  term("GraphQL", "backend", "graphql"),
  term("PostgreSQL", "database", "postgresql|postgres"),
  term("NoSQL", "database", "nosql"),
  term("Kubernetes", "devops", "kubernetes|k8s"),
  term("GCP", "devops", "gcp|google cloud"),
  term("Django", "backend", "django"),
  term("Flask", "backend", null, "Flask|FLASK"),
  term("NLP", "ai", "nlp|natural language processing"),
  term("TensorFlow", "ai", "tensorflow"),
  term("PyTorch", "ai", "pytorch"),
  term("LLM", "ai", "llms?|large language models?|openai|gpt(?:-?[345])?|langchain|gen ?ai|generative ai"),
  term("C++", "language", "c\\+\\+"),
  term("C#", "language", "c#"),
  term("Go", "language", "golang", "(?<=[,;/|(:] ?)Go(?![\\w-])|Go(?= ?[,;/|)])"),
  term("Spark", "data", "apache spark|pyspark", "Spark(?! (?:of|joy|interest)\\b)|SPARK"),
  term("Tableau", "data", null, "Tableau|TABLEAU"),
  term("Pandas", "data", "pandas"),
  term("NumPy", "data", "numpy"),
  term("Looker", "data", null, "Looker|LOOKER"),
  term("Accessibility", "concept", "accessibility|a11y|wcag"),
  term("Responsive Design", "concept", "responsive (?:web )?(?:design|layouts?|ui|interfaces?|pages)|mobile[- ]first"),
  term("Performance Optimization", "concept", "performance (?:optimi[sz]ation|tuning)|optimi[sz](?:ed|ing) performance|web vitals|lazy[- ]loading|code[- ]splitting"),
  term("Design Systems", "concept", "design systems?|component librar(?:y|ies)|storybook"),
  term("Testing", "concept", "(?:unit|integration|e2e|end[- ]to[- ]end|automated|regression|api|software) test(?:s|ing)?|test(?:ing)? (?:automation|coverage)|test[- ]driven|tdd|pytest|vitest|junit", "Jest|Mocha|Cypress|Selenium"),
  term("API Design", "concept", "api (?:design|development)|designed (?:rest(?:ful)? )?apis?|openapi|swagger"),
  term("Data Modeling", "concept", "data model(?:s|l?ing)?|schema design|database design|indexing"),
  term("Authentication", "concept", "authentication|oauth|jwt|json web tokens?|role[- ]based access", "SSO"),
  term("Caching", "concept", "caching|cached|redis|memcached"),
  term("System Design", "concept", "systems? design|software architecture|microservices|distributed systems|scalab(?:le|ility)"),
  term("CI/CD", "concept", "ci ?/ ?cd|continuous (?:integration|delivery|deployment)|github actions|jenkins"),
  term("Model Evaluation", "concept", "model evaluation|evaluat(?:ed|ing) (?:ml |machine learning |llm )?models?|cross[- ]validation|precision and recall|f1[- ]score"),
  term("Retrieval (RAG)", "concept", "retrieval[- ]augmented|vector (?:database|search|store)s?|embeddings", "RAG"),
  term("Prompt Engineering", "concept", "prompt (?:engineering|design)"),
  term("MLOps", "concept", "mlops|model (?:deployment|serving|monitoring)|deployed (?:ml |machine learning )?models?|inference pipelines?"),
  term("Data Pipelines", "concept", "data pipelines?|etl|feature engineering"),
  term("Data Visualization", "concept", "data visuali[sz]ation|visuali[sz](?:ed|ing) data|matplotlib|seaborn|d3\\.js"),
  term("Dashboards", "concept", "dashboards?"),
  term("Data Cleaning", "concept", "data (?:cleaning|cleansing|wrangling|preprocessing|preparation)"),
  term("Statistics", "concept", "statistics|statistical (?:analysis|model(?:s|l?ing)?|testing)|hypothesis testing|regression analysis"),
  term("A/B Testing", "concept", "a/b test(?:s|ing)?")
];

const DEFAULT_ROLE = "Full Stack Developer";

export const ROLE_TERMS = {
  "Frontend Developer": ["JavaScript", "TypeScript", "React", "HTML", "CSS", "Tailwind", "Redux", "REST API", "Git", "Accessibility", "Responsive Design", "Performance Optimization", "Design Systems", "Testing"],
  "Backend Developer": ["Node.js", "Express", "MongoDB", "SQL", "PostgreSQL", "REST API", "Docker", "AWS", "Git", "API Design", "Data Modeling", "Authentication", "Caching", "System Design", "Testing", "CI/CD"],
  "Full Stack Developer": ["JavaScript", "TypeScript", "React", "Node.js", "Express", "MongoDB", "SQL", "HTML", "CSS", "REST API", "Git", "Docker", "Testing", "System Design", "CI/CD", "Authentication"],
  "AI Engineer": ["Python", "Machine Learning", "TensorFlow", "PyTorch", "NLP", "LLM", "SQL", "Docker", "AWS", "Git", "Model Evaluation", "Retrieval (RAG)", "Prompt Engineering", "MLOps", "Data Pipelines"],
  "Data Analyst": ["SQL", "Python", "Excel", "Power BI", "Tableau", "Pandas", "NumPy", "Looker", "Data Analysis", "Data Visualization", "Dashboards", "Data Cleaning", "Statistics", "A/B Testing"]
};

export const WEIGHTS = { keyword: 0.3, skills: 0.3, experience: 0.25, education: 0.15 };

const SKILL_TARGET = 8;
// Distinct words (about 150 total), so that repeating text cannot raise the score.
const FULL_LENGTH_WORDS = 100;

const ACTION_VERBS = /\b(?:built|building|develop(?:ed|ing)|design(?:ed|ing)|implement(?:ed|ing)|deploy(?:ed|ing)|led|optimi[sz](?:ed|ing)|created|architected|engineered|launched|shipped|migrated|automated|integrated|reduced|improved|increased|delivered|scaled|maintained|analy[sz]ed|trained|mentored|wrote|managed)\b/i;
const METRICS = /\d ?%|\b\d[\d,.]{0,12} ?[km]?\+? (?:users|clients|customers|requests|projects|members|records|transactions|downloads)\b|\b\d+ ?ms\b|\b\d+x\b|[$₹€£] ?\d/i;
const SKILL_LIST_LINE = /^\W*(?:(?:technical|key|core|programming) )?(?:skills|technologies|tools|tech stack) ?:/i;

const DEGREES = [
  { degree: "PhD", points: 100, patterns: [/\b(?:ph\.? ?d|doctorate|doctor of philosophy)\b/gi] },
  {
    degree: "Master's",
    points: 90,
    patterns: [
      /\b(?:m\.? ?tech|m\.?sc|mca|mba|master['’]s|(?<!scrum )masters? (?:of(?! ceremonies)|in|degree))(?![a-z])/gi,
      /(?<![\w.])(?:M\.S\.|M\.E\.|MS(?= (?:in |Computer|Data|Software|Information))|ME(?= (?:in )?(?:Computer|CSE|Electronics)))/g
    ]
  },
  {
    degree: "Bachelor's",
    points: 80,
    patterns: [
      /\b(?:b\.? ?tech|b\.?sc|bca|bba|bachelor(?:['’]?s)?(?! party))(?![a-z])/gi,
      /(?<![\w.])(?:B\.E\.|B\.S\.|B\.A\.|B\.?Com\b|BA(?= in )|(?:BE|BS)(?= ?[-(]? ?(?:in |Computer|CSE|IT\b|Electronics|Electrical|Mechanical|Civil|Information|Software|Data)))/g
    ]
  },
  {
    degree: "Diploma/Associate",
    points: 60,
    patterns: [/(?<!high school )\bdiploma\b|\bassociate(?:['’]s)? (?:degree|of (?:science|arts|applied))\b/gi]
  }
];
const RELEVANT_FIELD = [
  /computer|software|information (?:technology|systems)|electronics|electrical|mathematics|statistics|data (?:science|analytics|engineering)|artificial intelligence|machine learning|\b(?:mca|bca)\b/i,
  /\b(?:IT|AI|CSE?|ECE|EEE)\b/
];

const EDUCATION_HEADING = /^\W*(?:education(?:al)?|academics?|qualifications?)(?: (?:background|qualifications?|details))?(?: (?:&|and) \w+)? ?(?::|$)/i;
const OTHER_HEADING = /^\W*(?:(?:work|professional|relevant|industry) )?(?:experience|employment(?: history)?|work history|career(?: history)?|internships?|projects?|(?:(?:technical|key|core) )?skills|certifications?|achievements|awards|summary|profile|objective|publications|activities)(?: (?:&|and) \w+)? ?(?::|$)/i;
const WORK_HEADING = /experience|employment|work|career|internship/i;
const SCHOOL = /\b(?:university|college|school|institute|cgpa|gpa)\b/i;
const JOB_TITLE = /\b(?:engineer|developer|analyst|manager|intern|assistant|lecturer|researcher|teacher|consultant|lead|designer)\b/i;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = `(?:(${MONTHS.join("|")})[a-z]{0,6}\\.?,? ?|(0?[1-9]|1[0-2]) ?/ ?)?`;
const DATE_RANGE = new RegExp(
  `\\b${MONTH}((?:19|20)\\d{2})\\s?(?:-|–|—|\\bto\\b)\\s?(?:${MONTH}((?:19|20)\\d{2})|(present|current|now|till date|to date))\\b`,
  "gi"
);
const STATED_YEARS = [
  /(?<![\d.])(\d{1,2}(?:\.\d)?) ?\+? ?(?:years?|yrs?) (?:as an? (?!student)|building|developing|designing|leading|working)/gi,
  // PDF text often wraps between "years of" and "experience".
  /(?<![\d.])(\d{1,2}(?:\.\d)?) ?\+? ?(?:years?|yrs?) of\b[^.\n]{0,40}\n[^.\n]{0,20}?\bexperience\b/gi,
  /(?<![\d.])(\d{1,2}(?:\.\d)?) ?\+? ?(?:years?|yrs?)\b(?![ -]old)[^.\n]{0,40}?\b(?:experience|development|engineering|industry)\b/gi,
  /\bexperience\b[^.\n\d]{0,20}(\d{1,2}(?:\.\d)?) ?\+? ?(?:years?|yrs?)\b(?![ -]old)/gi
];

// Collapsing whitespace also keeps every pattern below linear on padded PDF text.
function normalize(text) {
  if (typeof text !== "string") return "";
  return text.replace(/[^\S\n]+/g, " ").replace(/[ \n]*\n[ \n]*/g, "\n").trim();
}

export function resolveRole(role) {
  return Object.hasOwn(ROLE_TERMS, role) ? role : DEFAULT_ROLE;
}

function isDemonstrated(text, match) {
  const line = text.slice(Math.max(0, match.index - 200), match.index).split("\n").pop();
  if (SKILL_LIST_LINE.test(line)) return false;
  return ACTION_VERBS.test(text.slice(Math.max(0, match.index - 120), match.index + match[0].length + 120));
}

export function detectSkills(rawText) {
  const text = normalize(rawText);
  const found = [];
  for (const { name, category, patterns } of CATALOG) {
    let mentioned = false;
    let demonstrated = false;
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) {
        mentioned = true;
        demonstrated = isDemonstrated(text, match);
        if (demonstrated) break;
      }
      if (demonstrated) break;
    }
    if (mentioned) found.push({ name, category, demonstrated });
  }
  return found;
}

function withoutEducation(text) {
  let section = "";
  return text
    .split("\n")
    .filter((line) => {
      const heading = line.match(OTHER_HEADING)?.[0];
      if (EDUCATION_HEADING.test(line)) section = "education";
      else if (heading) section = WORK_HEADING.test(heading) ? "work" : "other";
      // Under a work heading a university or school is an employer.
      if (section === "work") return true;
      const schooling = SCHOOL.test(line) || DEGREES.some((level) => level.patterns.some((pattern) => line.search(pattern) >= 0));
      return section !== "education" && !(schooling && !JOB_TITLE.test(line));
    })
    .join("\n");
}

// Months since year 0, end exclusive. "Present" is the reference month, never the clock.
function monthsWorked(text, referenceDate) {
  const reference = new Date(referenceDate ?? NaN);
  const limit = reference.getUTCFullYear() * 12 + reference.getUTCMonth() + 1;
  const monthOf = (name, number) => (name ? MONTHS.indexOf(name.toLowerCase()) : number ? Number(number) - 1 : null);
  const ranges = [];

  for (const [, name, number, year, endName, endNumber, endYear, present] of text.matchAll(DATE_RANGE)) {
    const start = Number(year) * 12 + (monthOf(name, number) ?? 0);
    const endMonth = monthOf(endName, endNumber);
    let end = present ? limit : Number(endYear) * 12 + (endMonth === null ? 0 : endMonth + 1);
    if (limit) end = Math.min(end, limit);
    if (end > start) ranges.push([start, end]);
  }

  let total = 0;
  let covered = 0;
  for (const [start, end] of ranges.sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, end - Math.max(start, covered));
    covered = Math.max(covered, end);
  }
  return total;
}

function experienceYears(text, referenceDate) {
  const stated = STATED_YEARS.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => Number(match[1])));
  const dated = monthsWorked(withoutEducation(text), referenceDate) / 12;
  return Math.round(stated.reduce((max, years) => Math.max(max, years), Math.min(50, dated)) * 10) / 10;
}

function levelFor(years) {
  if (years >= 8) return "Lead";
  if (years >= 5) return "Senior";
  if (years >= 2) return "Mid-level";
  return "Entry-level";
}

function education(text) {
  let score = 0;
  const details = [];
  for (const { degree, points, patterns } of DEGREES) {
    const matches = patterns.flatMap((pattern) => [...text.matchAll(pattern)]);
    if (!matches.length) continue;
    const relevant = matches.some(({ index }) => {
      const nearby = text.slice(Math.max(0, index - 40), index + 120);
      return RELEVANT_FIELD.some((pattern) => pattern.test(nearby));
    });
    // Best over all degrees, so that adding an unrelated higher degree never lowers the score.
    score = Math.max(score, relevant ? points : points - 25);
    details.push({ degree, relevance: relevant ? "Relevant" : "Somewhat Relevant" });
  }
  return { score, details };
}

function feedback(scores, role, missing, suggested, thin) {
  const areas = [
    ["keyword", `Covers most ${role} keywords`, `Matches few ${role} keywords`, `Mention real experience with: ${missing.slice(0, 4).join(", ") || suggested.slice(0, 4).join(", ")}.`],
    ["skills", "Shows broad use of role technologies", "Few role technologies are shown in use", "Describe what you built with each technology instead of only listing it."],
    ["experience", "Experience and results are well evidenced", "Limited evidence of experience or results", "Add dated roles, action verbs and measurable results."],
    ["education", "Relevant degree detected", "No relevant degree detected", "State your degree and field of study."]
  ];
  const weak = areas.filter(([key]) => scores[key] < 50);
  const recommendations = weak.map((area) => area[3]);
  if (suggested.length) recommendations.push(`Show evidence of: ${suggested.slice(0, 3).join(", ")}.`);
  if (thin) recommendations.push("Add detail: a very short resume lowers the keyword score.");
  return {
    strengths: areas.filter(([key]) => scores[key] >= 70).map((area) => area[1]),
    weaknesses: weak.map((area) => area[2]),
    recommendations
  };
}

export function scoreResume(rawText, role, referenceDate) {
  const text = normalize(rawText);
  const targetRole = resolveRole(role);
  const roleTerms = ROLE_TERMS[targetRole];
  const found = new Map(detectSkills(text).map((skill) => [skill.name, skill]));
  const isConcept = (name) => CATALOG.find((entry) => entry.name === name).category === "concept";
  const matchedKeywords = roleTerms.filter((name) => found.has(name));
  const missingKeywords = roleTerms.filter((name) => !found.has(name) && !isConcept(name));
  const suggestedKeywords = roleTerms.filter((name) => !found.has(name) && isConcept(name));

  const words = new Set(text.toLowerCase().match(/[a-z][a-z0-9+#]*/g)).size;
  const lengthFactor = Math.min(1, Math.max(0.5, words / FULL_LENGTH_WORDS));
  const skillPoints = roleTerms
    .filter((name) => found.has(name) && !isConcept(name))
    .reduce((sum, name) => sum + (found.get(name).demonstrated ? 1 : 0.6), 0);
  const years = experienceYears(text, referenceDate);
  const degrees = education(text);

  const parts = {
    keyword: Math.round((matchedKeywords.length / roleTerms.length) * 100 * lengthFactor),
    skills: Math.min(100, Math.round((skillPoints / SKILL_TARGET) * 100)),
    experience: Math.round(Math.min(70, (years / 5) * 70) + (ACTION_VERBS.test(text) ? 15 : 0) + (METRICS.test(text) ? 15 : 0)),
    education: degrees.score
  };
  // Integer percentages avoid floating-point drift at .5 boundaries.
  const overall = Math.round(Object.entries(WEIGHTS).reduce((sum, [key, weight]) => sum + parts[key] * Math.round(weight * 100), 0) / 100);

  return {
    targetRole,
    scores: { overall, ...parts },
    roleFitScore: overall,
    matchedKeywords,
    missingKeywords,
    suggestedKeywords,
    detectedSkills: [...found.values()].filter((skill) => skill.category !== "concept"),
    experienceLevel: { years, level: levelFor(years) },
    educationDetails: degrees.details,
    ...(text
      ? feedback(parts, targetRole, missingKeywords, suggestedKeywords, words < FULL_LENGTH_WORDS)
      : {
          strengths: [],
          weaknesses: ["No readable text was found in this resume."],
          recommendations: ["Upload a text-based PDF or DOCX; scanned images cannot be read."]
        })
  };
}
