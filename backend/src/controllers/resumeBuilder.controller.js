import Resume from "../models/Resume.js";
import ResumeDraft from "../models/ResumeDraft.js";
import { compilePdf, isPdfEnabled } from "../services/latexCompiler.service.js";
import { TEMPLATES, renderResume } from "../services/latexResume.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { CONTENT_SHAPE, cleanContent } from "../validators/resumeBuilder.validator.js";

// The resume analysis summary, headline and highlights are interview notes, not printable resume text.
async function prefill(user) {
  const resume = await Resume.findOne({ user: user._id }).sort({ createdAt: -1 });
  const { topSkills, technicalSkills } = resume?.analysis ?? {};
  const [maxSkills, maxSkillLength] = CONTENT_SHAPE.skills;
  const skills = Array.from(topSkills?.length ? topSkills : (technicalSkills ?? []));

  return {
    template: TEMPLATES[0].id,
    content: cleanContent({
      name: (user.name ?? "").slice(0, CONTENT_SHAPE.name),
      email: (user.email ?? "").slice(0, CONTENT_SHAPE.email),
      headline: (user.targetRole ?? "").slice(0, CONTENT_SHAPE.headline),
      skills: skills.slice(0, maxSkills).map((skill) => String(skill).slice(0, maxSkillLength))
    })
  };
}

const toDraft = ({ template, content }) => ({ template, content });

export const getDraft = asyncHandler(async (req, res) => {
  const saved = await ResumeDraft.findOne({ user: req.user._id });
  const draft = saved ? toDraft(saved) : await prefill(req.user);
  res.json({ draft, templates: TEMPLATES, pdfEnabled: isPdfEnabled() });
});

export const saveDraft = asyncHandler(async (req, res) => {
  const draft = await ResumeDraft.findOneAndUpdate(
    { user: req.user._id },
    toDraft(req.body),
    { new: true, upsert: true, runValidators: true }
  );
  res.json({ draft: toDraft(draft) });
});

export const exportTex = asyncHandler(async (req, res) => {
  const tex = renderResume(req.body.template, req.body.content);
  res.attachment("resume.tex").type("text/plain").send(tex);
});

export const exportPdf = asyncHandler(async (req, res) => {
  const pdf = await compilePdf(renderResume(req.body.template, req.body.content));
  res.attachment("resume.pdf").send(pdf);
});
