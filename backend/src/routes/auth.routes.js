import { Router } from "express";
import { login, me, register, updateProfile } from "../controllers/auth.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { loginRules, registerRules, updateProfileRules, validate } from "../validators/auth.validator.js";

const router = Router();

router.post("/register", registerRules, validate, register);
router.post("/login", loginRules, validate, login);
router.get("/me", protect, me);
router.patch("/me", protect, updateProfileRules, validate, updateProfile);

export default router;
