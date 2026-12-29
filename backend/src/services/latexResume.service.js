export const TEMPLATES = [
  { id: "classic", name: "Classic", description: "11pt type with roomy margins and spacing." },
  { id: "compact", name: "Compact", description: "10pt type with tight margins to fit more on a page." }
];

const LAYOUTS = {
  classic: { fontSize: "11pt", margin: "2cm", before: "-12pt", after: "5pt", listSep: "2pt" },
  compact: { fontSize: "10pt", margin: "1.4cm", before: "-7pt", after: "3pt", listSep: "0pt" }
};

// Only characters that compile under pdflatex and extract unchanged from the PDF.
const ALLOWED =
  /^[ -~\u00A1-\u00A7\u00A9-\u00AC\u00AE\u00B0\u00B1\u00B6\u00B7\u00BA-\u00FF\u0102-\u0107\u010C-\u010F\u0111\u0118-\u011B\u011E\u011F\u0130\u0131\u0139\u013A\u013D\u013E\u0141-\u0144\u0147\u0148\u014A\u014B\u0150-\u0155\u0158-\u015B\u015E-\u0161\u0164\u0165\u016E-\u0171\u0178-\u017E\u2013\u2014\u2018-\u201A\u201C-\u201E\u2020-\u2022\u2030\u2039\u203A\u2044\u20AC\u2122\u2190-\u2194\u21D2\u221E\u2248\u2264\u2265\u2605\u2713\u2714\u2717]$/u;

const ESCAPES = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  $: "\\$",
  "&": "\\&",
  "#": "\\#",
  "%": "\\%",
  _: "\\_",
  "^": "\\textasciicircum{}",
  "~": "\\textasciitilde{}",
  "<": "\\textless{}",
  ">": "\\textgreater{}",
  "\"": "\\textquotedbl{}",
  "'": "\\textquotesingle{}",
  "`": "\\textasciigrave{}",
  // Grouped so they are never read as the optional argument or star of a preceding command.
  "[": "{[}",
  "]": "{]}",
  "*": "{*}",
  "\u2194": "\\ensuremath{\\leftrightarrow}",
  "\u21D2": "\\ensuremath{\\Rightarrow}",
  "\u221E": "\\ensuremath{\\infty}",
  "\u2248": "\\ensuremath{\\approx}",
  "\u2264": "\\ensuremath{\\leq}",
  "\u2265": "\\ensuremath{\\geq}",
  "\u2605": "\\ding{72}",
  "\u2713": "\\ding{51}",
  "\u2714": "\\ding{52}",
  "\u2717": "\\ding{55}"
};

// TeX merges pairs of these into another glyph (-- , ,, ?` ''); an empty group keeps them apart.
const LIGATURE_PRONE = /[-,!?\u2013\u2014\u2018-\u201A\u201C-\u201E\u2039\u203A]/;

const LONG_RUN = 30;
const BREAK_EVERY = 10;

function invalid(message) {
  const error = new Error(message);
  error.statusCode = 422;
  return error;
}

function normalise(value) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/[\u00AD\u200B-\u200F\u2060\uFEFF]/g, "")
    .replace(/[\u2010\u2011\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u20B9\s*/g, "Rs. ")
    .replace(/[\u2023\u2043\u2219\u25A0\u25AA\u25CB\u25CF\u25E6\u2981\uF0A7\uF0B7]/g, "\u2022")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeChar(char, field) {
  if (!ALLOWED.test(char)) {
    const invisible = /[\p{C}\p{Z}\p{M}\p{Default_Ignorable_Code_Point}]/u.test(char);
    const code = `U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`;
    throw invalid(`${field}: ${invisible ? `invisible character ${code}` : `"${char}"`} is not supported in LaTeX export.`);
  }
  return ESCAPES[char] ?? (LIGATURE_PRONE.test(char) ? `${char}{}` : char);
}

// Every output token comes from one input character, so no replacement can re-escape another's output.
export function escapeLatex(value, field = "Text") {
  return normalise(value)
    .split(" ")
    .map((word) => {
      const tokens = Array.from(word, (char) => escapeChar(char, field));
      if (tokens.length <= LONG_RUN) return tokens.join("");
      // The high penalty makes TeX wrap at a space first and split the run only when it cannot fit.
      return tokens.map((token, i) => (i && i % BREAK_EVERY === 0 ? `\\penalty5000{}${token}` : token)).join("");
    })
    .join(" ");
}

function preamble({ fontSize, margin, before, after, listSep }) {
  return `\\documentclass[${fontSize},a4paper]{article}
\\usepackage{cmap}
\\usepackage[T1]{fontenc}
\\usepackage[utf8]{inputenc}
\\usepackage{lmodern}
\\usepackage{textcomp}
\\usepackage{pifont}
\\usepackage[margin=${margin}]{geometry}
\\usepackage{enumitem}
\\setlist[itemize]{leftmargin=*,topsep=${listSep},itemsep=${listSep},parsep=0pt}
\\makeatletter
\\renewcommand\\section{\\@startsection{section}{1}{0pt}{${before}}{${after}}{\\large\\bfseries\\raggedright}}
\\makeatother
\\pagestyle{empty}
\\setlength{\\parindent}{0pt}
\\hyphenpenalty=10000
\\exhyphenpenalty=10000`;
}

const lines = (...parts) => parts.filter(Boolean).join("\n");
const section = (title, body) => body && `\\section*{${title}}\n${body}`;
const paragraph = (text) => text && `${text}\\par`;
const itemize = (items) => items.length > 0 && `\\begin{itemize}\n${items.map((item) => `\\item ${item}`).join("\n")}\n\\end{itemize}`;

function escapeList(values, label) {
  return (values ?? []).map((value, i) => escapeLatex(value, `${label} ${i + 1}`)).filter(Boolean);
}

function entries(list, label, build) {
  return (list ?? [])
    .map((entry, i) => {
      const where = `${label} ${i + 1}`;
      const field = (key) => escapeLatex(entry?.[key], `${where}, ${key}`);
      // Pasted bullets often keep their own marker, which would print twice.
      const bullets = (entry?.bullets ?? [])
        .map((bullet, j) => escapeLatex(bullet, `${where}, bullet ${j + 1}`).replace(/^\u2022 ?/, ""))
        .filter(Boolean);
      return build(field, bullets);
    })
    .filter(Boolean)
    .join("\n\\medskip\n");
}

const heading = (main, rest) => paragraph([main && `\\textbf{${main}}`, rest].filter(Boolean).join(", "));
const details = (...parts) => paragraph(parts.filter(Boolean).join(" \\textbar{} "));
const dates = (field) => [field("start"), field("end")].filter(Boolean).join(" -- ");

function buildBody(content) {
  const text = (key, label) => escapeLatex(content[key], label);
  const name = text("name", "Name");
  if (!name) throw invalid("Name is required to build a resume.");

  return lines(
    `{\\LARGE\\bfseries ${name}\\par}`,
    paragraph(text("headline", "Headline")),
    details(text("email", "Email"), text("phone", "Phone"), text("location", "Location"), ...escapeList(content.links, "Link")),
    section("Summary", paragraph(text("summary", "Summary"))),
    section("Skills", paragraph(escapeList(content.skills, "Skill").join(", "))),
    section(
      "Experience",
      entries(content.experience, "Experience", (field, bullets) =>
        lines(heading(field("title"), field("organization")), details(field("location"), dates(field)), itemize(bullets))
      )
    ),
    section(
      "Projects",
      entries(content.projects, "Project", (field, bullets) => lines(heading(field("name")), details(field("link")), itemize(bullets)))
    ),
    section(
      "Education",
      entries(content.education, "Education", (field) =>
        lines(heading(field("degree"), field("institution")), details(dates(field)), paragraph(field("details")))
      )
    )
  );
}

export function renderResume(templateId, content) {
  const layout = TEMPLATES.some((template) => template.id === templateId) && LAYOUTS[templateId];
  if (!layout) throw invalid("Unknown resume template.");
  return `${preamble(layout)}
\\begin{document}
\\raggedright
${buildBody(content ?? {})}
\\end{document}
`;
}
