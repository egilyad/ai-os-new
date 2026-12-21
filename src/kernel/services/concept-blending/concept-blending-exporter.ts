import type { ConceptBlendingSession } from '../../contracts/concept-blending-pipeline';
import { rankCandidates } from './concept-blending-pipeline';

export function exportSessionToJson(session: ConceptBlendingSession): string {
  return JSON.stringify(session, null, 2);
}
export function exportSessionToMarkdown(session: ConceptBlendingSession): string {
  const lines = [
    `# Concept Blending: ${session.goal}`, '',
    `- **Session ID:** \`${session.id}\``,
    `- **Status:** \`${session.status}\``,
    `- **Concepts:** ${session.inputConcepts.join(', ')}`,
    `- **Updated:** ${session.updatedAt}`, '', '## Phases',
  ];
  for (const output of session.phaseOutputs) lines.push('', `### ${output.phase}`, '', output.content);
  const ranked = rankCandidates(session);
  if (ranked.length) {
    lines.push('', '## Ranked Candidates');
    for (const candidate of ranked) {
      lines.push('', `### ${candidate.title}${candidate.id === session.selectedCandidateId ? ' (selected)' : ''}`,
        candidate.summary,
        `- Novelty: ${candidate.noveltyScore} | Feasibility: ${candidate.feasibilityScore} | Coherence: ${candidate.coherenceScore}`,
        ...(candidate.risks.length ? [`- Risks: ${candidate.risks.join('; ')}`] : []));
    }
  }
  return lines.join('\n');
}
