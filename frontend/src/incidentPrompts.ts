/** Starter questions for the Copilot workspace (Ontology-style grouped cards). */
export const INCIDENT_PROMPT_GROUPS: { title: string; questions: string[] }[] = [
  {
    title: "Triage",
    questions: [
      "What should I check in the first five minutes?",
      "Who needs to be looped in for this severity and status?",
    ],
  },
  {
    title: "Diagnosis",
    questions: [
      "Most likely root cause and evidence that would change your mind?",
      "Which signals or dashboards would confirm or rule out your top hypothesis?",
    ],
  },
  {
    title: "Decision",
    questions: [
      "Rollback vs keep investigating — risks of each?",
      "What is the safest mitigation if customer impact is still increasing?",
    ],
  },
];

export const QUICK_PROMPTS = INCIDENT_PROMPT_GROUPS.map((g) => g.questions[0]);