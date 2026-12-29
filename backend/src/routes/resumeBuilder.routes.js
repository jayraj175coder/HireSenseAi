import { Router } from "express";
import rateLimit from "express-rate-limit";
import { exportPdf, exportTex, getDraft, saveDraft } from "../controllers/resumeBuilder.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { validate } from "../validators/auth.validator.js";
import { draftRules } from "../validators/resumeBuilder.validator.js";

const router = Router();

// Each compile starts a container, so this is per account and much tighter than the global limit.
const pdfLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user._id),
  message: { message: "Too many PDF requests. Wait a minute, or download the .tex file." }
});

router.use(protect);
router.get("/", getDraft);
router.put("/", draftRules, validate, saveDraft);
router.post("/tex", draftRules, validate, exportTex);
router.post("/pdf", pdfLimiter, draftRules, validate, exportPdf);

export default router;
