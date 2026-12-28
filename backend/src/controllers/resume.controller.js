import Resume from "../models/Resume.js";
import { analyzeResume } from "../services/ai.service.js";
import { resolveRole, scoreResume, WEIGHTS } from "../services/atsScoring.service.js";
import { extractResumeText } from "../services/resumeParser.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function hasValidScores(scores) {
  return ["overall", ...Object.keys(WEIGHTS)].every((key) => Number.isFinite(scores?.[key]) && scores[key] >= 0 && scores[key] <= 100);
}

// Rescores legacy records, and records scored for a role the user has since changed.
async function withCurrentScores(resume, role) {
  const record = resume.toObject();
  const targetRole = resolveRole(role);
  if (record.analysis?.targetRole === targetRole && hasValidScores(record.analysis.scores)) return record;

  const result = scoreResume(resume.extractedText, targetRole, resume.createdAt);
  try {
    // Not resume.save(): concurrent GETs would raise VersionError.
    await Resume.updateOne(
      { _id: resume._id, user: resume.user },
      { $set: Object.fromEntries(Object.entries(result).map(([key, value]) => [`analysis.${key}`, value])) },
      { timestamps: false }
    );
  } catch (error) {
    console.warn("Could not save resume scores:", error.message);
  }
  return { ...record, analysis: { ...record.analysis, ...result } };
}

export const uploadResume = asyncHandler(async (req, res) => {
  if (!req.file) {
    const error = new Error("Resume file is required");
    error.statusCode = 422;
    throw error;
  }

  const extractedText = await extractResumeText(req.file);
  const aiAnalysis = await analyzeResume(extractedText);
  // createdAt is also the reference date when rescoring, so both must use the same instant.
  const now = new Date();
  const resume = await Resume.create({
    user: req.user._id,
    originalName: req.file.originalname,
    fileName: req.file.filename,
    mimeType: req.file.mimetype,
    size: req.file.size,
    path: req.file.path,
    extractedText,
    // The scorer goes last so that a provider value can never replace a score.
    analysis: { ...aiAnalysis, ...scoreResume(extractedText, req.user.targetRole, now) },
    createdAt: now
  });

  res.status(201).json({ resume });
});

export const listResumes = asyncHandler(async (req, res) => {
  const resumes = await Resume.find({ user: req.user._id }).sort({ createdAt: -1 });
  const records = await Promise.all(resumes.map((resume) => withCurrentScores(resume, req.user.targetRole)));
  res.json({
    resumes: records.map((record) => ({
      ...record,
      extractedText: undefined,
      textPreview: record.extractedText?.replace(/\s+/g, " ").trim().slice(0, 700) || ""
    }))
  });
});

export const getResume = asyncHandler(async (req, res) => {
  const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
  if (!resume) {
    const error = new Error("Resume not found");
    error.statusCode = 404;
    throw error;
  }
  res.json({ resume: await withCurrentScores(resume, req.user.targetRole) });
});
