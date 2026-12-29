export interface ToolFaq {
  question: string;
  answer: string;
}

export interface ToolGuide {
  /** Search-friendly page title. The site name is appended automatically. */
  title: string;
  intro: string;
  steps: string[];
  faq: ToolFaq[];
}

export const privacyAnswer =
  "No. The tool runs entirely in your browser. Your input is processed locally and is never uploaded to a server.";
