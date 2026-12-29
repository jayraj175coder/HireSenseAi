import mongoose from "mongoose";

const resumeDraftSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    template: { type: String, required: true },
    // Shape and limits are enforced by cleanContent in validators/resumeBuilder.validator.js.
    content: { type: mongoose.Schema.Types.Mixed, required: true }
  },
  { timestamps: true }
);

export default mongoose.model("ResumeDraft", resumeDraftSchema);
