export interface ATSScoreBreakdown {
  overall: number;
  keyword: number;
  skills: number;
  experience: number;
  education: number;
}

export interface ATSAnalysis {
  targetRole: string;
  scores: ATSScoreBreakdown;
  matchedKeywords: string[];
  missingKeywords: string[];
  suggestedKeywords: string[];
  detectedSkills: {
    name: string;
    category: string;
    demonstrated: boolean;
  }[];
  experienceLevel: {
    years: number;
    level: "Entry-level" | "Mid-level" | "Senior" | "Lead";
  };
  educationDetails: {
    degree: string;
    relevance: "Relevant" | "Somewhat Relevant";
  }[];
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  suggestedRoles?: string[];
  roleFitScore?: number;
}

export interface ATSResumeData {
  _id: string;
  originalName: string;
  analysis: ATSAnalysis;
  createdAt: string;
}
