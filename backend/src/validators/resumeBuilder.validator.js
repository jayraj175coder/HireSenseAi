import { body } from "express-validator";
import { TEMPLATES } from "../services/latexResume.service.js";

// A number is a string with that maximum length, [count, item] a list, and an object its known keys.
export const CONTENT_SHAPE = {
  name: 100,
  headline: 200,
  email: 254,
  phone: 50,
  location: 100,
  links: [10, 300],
  summary: 2000,
  skills: [60, 100],
  experience: [15, { title: 150, organization: 150, location: 100, start: 40, end: 40, bullets: [10, 400] }],
  education: [10, { degree: 150, institution: 150, start: 40, end: 40, details: 400 }],
  projects: [10, { name: 150, link: 300, bullets: [10, 400] }]
};

const ITEM_LABELS = { links: "Link", skills: "Skill", experience: "Experience", education: "Education", projects: "Project", bullets: "bullet" };
const capitalise = (word) => word[0].toUpperCase() + word.slice(1);

// Returns a copy holding only known keys, with absent values filled in. Express-validator's built-ins
// check arrays item by item, so they cannot be used to insist that a value is a string.
export function cleanContent(value, shape = CONTENT_SHAPE, label = "", key = "") {
  if (typeof shape === "number") {
    if (value === undefined) return "";
    if (typeof value !== "string") throw new Error(`${label} must be text.`);
    if (value.length > shape) throw new Error(`${label} can be at most ${shape} characters.`);
    return value;
  }

  if (Array.isArray(shape)) {
    const [count, item] = shape;
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw new Error(`${label || capitalise(key)} must be a list.`);
    if (value.length > count) throw new Error(`${label || capitalise(key)} can have at most ${count} entries.`);
    return value.map((entry, i) => cleanContent(entry, item, `${label ? `${label}, ` : ""}${ITEM_LABELS[key]} ${i + 1}`));
  }

  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label || "Resume content"} must be an object.`);
  }
  return Object.fromEntries(
    Object.entries(shape).map(([name, child]) => {
      const isList = Array.isArray(child);
      const childLabel = isList ? label : label ? `${label}, ${name}` : capitalise(name);
      return [name, cleanContent(value[name], child, childLabel, name)];
    })
  );
}

const templateIds = TEMPLATES.map((template) => template.id);

export const draftRules = [
  body("template")
    .custom((value) => typeof value === "string" && templateIds.includes(value))
    .withMessage("Choose a valid resume template"),
  // express-validator writes the original value back after custom(), so the copy must come from a sanitizer.
  body("content")
    .custom((value) => Boolean(cleanContent(value)))
    .bail()
    .customSanitizer((value) => cleanContent(value))
];
