import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';

function cell(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|').trim();
}
function list(values: readonly string[]): string {
  return values.length ? values.map(cell).join(', ') : '—';
}
function heading(value: string): string {
  return cell(value).replace(/#/g, '\\#');
}

/** Pure, deterministic Markdown projection of persisted TRS records. */
export function exportTopicResearchMarkdown(session: TopicResearchSessionRecord): string {
  const lines: string[] = [
    '# Topic Research Report', '',
    '- Session: ' + cell(session.id),
    '- Topic: ' + cell(session.title),
    '- Status: ' + session.status,
    '- Session revision: ' + session.revision,
    '- Created: ' + cell(session.createdAt),
    '- Updated: ' + cell(session.updatedAt), '',
    '## Topic profile', '',
    '- Profile version: ' + session.profile.version, '',
  ];
  const profileNodes = [...session.profile.nodes].sort((a, b) => a.id.localeCompare(b.id));
  if (!profileNodes.length) lines.push('_No profile nodes recorded._', '');
  for (const node of profileNodes) {
    const parent = node.parentId ? ' · parent: ' + cell(node.parentId) : '';
    lines.push('- **' + heading(node.title) + '** (' + cell(node.id) + ')' + parent);
    if (node.description) lines.push('  - ' + cell(node.description));
    lines.push('  - Tags: ' + list(node.tags));
  }

  lines.push('', '## Question grid', '', '- Grid: ' + cell(session.grid.id), '- Updated: ' + cell(session.grid.updatedAt), '');
  const questions = [...session.grid.nodes].sort((a, b) => a.id.localeCompare(b.id));
  if (!questions.length) lines.push('_No questions recorded._', '');
  for (const question of questions) {
    const dependencies = question.dependsOn.map((edge) => edge.questionId + ' [' + edge.kind
      + (edge.acceptNotFound ? ', accepts not_found' : '')
      + (edge.acceptEpistemicStatuses?.length ? ', accepts ' + edge.acceptEpistemicStatuses.join('/') : '') + ']');
    lines.push('### ' + heading(question.text), '');
    lines.push('- ID: ' + cell(question.id));
    lines.push('- Profile node: ' + cell(question.profileNodeId ?? question.topicId));
    lines.push('- Dimension: ' + cell(question.dimension));
    lines.push('- Priority: ' + question.priority);
    lines.push('- Epistemic status: ' + question.epistemicStatus);
    lines.push('- Execution state: ' + question.executionState);
    lines.push('- Disposition: ' + question.disposition);
    lines.push('- Dependencies: ' + list(dependencies));
    if (question.answerSummary) lines.push('- Latest summary: ' + cell(question.answerSummary));
    if (question.knownUnknowns?.length) lines.push('- Known unknowns: ' + list(question.knownUnknowns));
    lines.push('');
  }

  lines.push('## Answer revisions', '');
  const answers = [...session.answerRevisions].sort((a, b) =>
    a.questionId.localeCompare(b.questionId) || a.revision - b.revision || a.id.localeCompare(b.id));
  if (!answers.length) lines.push('_No answer revisions recorded._', '');
  for (const answer of answers) {
    lines.push('### ' + cell(answer.questionId) + ' — revision ' + answer.revision, '');
    lines.push('- Answer ID: ' + cell(answer.id));
    lines.push('- Epistemic status: ' + answer.epistemicStatus);
    lines.push('- Created: ' + cell(answer.createdAt));
    lines.push('- Created by: ' + cell(answer.createdBy));
    lines.push('- Claims: ' + list(answer.claimIds));
    lines.push('- Claim/source links: ' + list(answer.claimSourceLinks.map((link) => link.claimId + ' → ' + link.sourceRefId)));
    lines.push('- Sources: ' + list(answer.sourceRefIds));
    if (answer.quoteEvidence?.length) {
      lines.push('- Exact quote matches (not semantic verification):');
      for (const match of answer.quoteEvidence) {
        lines.push('  - ' + cell(match.claimId) + ' → ' + cell(match.sourceRefId)
          + ' [' + match.start + ',' + match.end + ') ' + cell(match.uri)
          + ' · retrieved ' + cell(match.retrievedAt) + ' · ' + cell(match.quote));
      }
    }
    if (answer.evidenceVerifications?.length) {
      lines.push('- Provisional semantic assessments (not independent verification):');
      for (const verification of answer.evidenceVerifications) {
        lines.push('  - ' + cell(verification.claimId) + ': ' + verification.status);
        for (const assessment of verification.assessments) {
          lines.push('    - ' + cell(assessment.sourceRefId) + ' [' + assessment.start + ',' + assessment.end
            + '): ' + assessment.relation + ' — ' + cell(assessment.rationale));
        }
      }
    }
    if (answer.contradictions?.length) {
      lines.push('- Open evidence conflicts:');
      for (const conflict of answer.contradictions) {
        lines.push('  - ' + cell(conflict.id) + ' · claim ' + cell(conflict.claimId));
        const refs = (items: typeof conflict.supporting) => items.map(e => e.sourceRefId + ' [' + e.start + ',' + e.end + ')');
        lines.push('    - Supporting: ' + list(refs(conflict.supporting)));
        lines.push('    - Opposing: ' + list(refs(conflict.opposing)));
        lines.push('    - Follow-up: ' + cell(conflict.followUpQuestion));
      }
    }
    lines.push('- Depth: ' + answer.depthLevel);
    lines.push('- Perspectives: ' + list(answer.perspectiveTags));
    lines.push('- Implementation evidence: ' + list(answer.implementationEvidenceIds));
    lines.push('- Cross-check recorded: ' + (answer.crossCheckRecorded ? 'yes' : 'no'));
    lines.push('- Unresolved contradictions: ' + list(answer.unresolvedContradictionIds));
    lines.push('- Known unknowns: ' + list(answer.knownUnknowns), '', answer.content, '');
  }

  lines.push('## Source references', '');
  const sources = [...session.sources].sort((a, b) => a.id.localeCompare(b.id));
  if (!sources.length) lines.push('_No source references recorded._', '');
  for (const source of sources) {
    lines.push('- **' + heading(source.title) + '** (' + cell(source.id) + ')');
    lines.push('  - URI: ' + cell(source.uri));
    if (source.publisher) lines.push('  - Publisher: ' + cell(source.publisher));
    if (source.publicationDate) lines.push('  - Publication date: ' + cell(source.publicationDate));
    lines.push('  - Retrieved: ' + cell(source.retrievedAt));
    if (source.originClusterId) lines.push('  - Origin cluster: ' + cell(source.originClusterId));
    if (source.contentHash) lines.push('  - Content hash: ' + cell(source.contentHash));
  }

  lines.push('', '## Coverage Matrix', '');
  const snapshots = [...session.coverageSnapshots].sort((a, b) =>
    a.cycleNumber - b.cycleNumber || a.calculatedAt.localeCompare(b.calculatedAt) || a.id.localeCompare(b.id));
  if (!snapshots.length) lines.push('_No coverage snapshots recorded._', '');
  for (const snapshot of snapshots) {
    lines.push('### Cycle ' + snapshot.cycleNumber + ' — ' + cell(snapshot.id), '');
    lines.push('- Calculated: ' + cell(snapshot.calculatedAt));
    lines.push('- Profile/grid versions: ' + snapshot.profileVersion + '/' + snapshot.gridVersion);
    lines.push('- Dimensions: ' + list(snapshot.dimensions), '');
    const cells = [...snapshot.cells].sort((a, b) =>
      a.profileNodeId.localeCompare(b.profileNodeId) || a.dimension.localeCompare(b.dimension) || a.id.localeCompare(b.id));
    lines.push('| Profile node | Dimension | State | Questions | Answers | Claims | Sources | Explanation |');
    lines.push('|---|---|---|---|---|---|---|---|');
    for (const item of cells) {
      lines.push('| ' + cell(item.profileNodeId) + ' | ' + item.dimension + ' | ' + item.state + ' | '
        + cell(list(item.questionIds)) + ' | ' + cell(list(item.answerRevisionIds)) + ' | '
        + cell(list(item.claimIds)) + ' | ' + cell(list(item.sourceRefIds)) + ' | ' + cell(item.explanation) + ' |');
    }
    lines.push('', '**Known unknowns:** ' + list(snapshot.knownUnknowns), '');
    for (const item of cells.filter((candidate) => candidate.knownUnknowns.length)) {
      lines.push('- ' + cell(item.profileNodeId) + ' / ' + item.dimension + ': ' + list(item.knownUnknowns));
    }
    lines.push('');
  }

  lines.push('## Cycle history', '');
  const cycles = [...session.cycles].sort((a, b) => a.cycleNumber - b.cycleNumber);
  if (!cycles.length) lines.push('_No cycle history recorded._', '');
  for (const cycle of cycles) {
    lines.push('### Cycle ' + cycle.cycleNumber, '');
    lines.push('- Status: ' + cycle.status);
    lines.push('- Grid version: ' + cycle.gridVersion);
    lines.push('- Started: ' + cell(cycle.startedAt));
    lines.push('- Updated: ' + cell(cycle.updatedAt));
    if (cycle.completedAt) lines.push('- Completed: ' + cell(cycle.completedAt));
    if (cycle.checkpoint) lines.push('- Checkpoint JSON: ' + JSON.stringify(cycle.checkpoint));
    lines.push('');
  }

  lines.push('## Known unknowns and unresolved contradictions', '');
  const unknowns = [...new Set([
    ...session.answerRevisions.flatMap((answer) => answer.knownUnknowns),
    ...session.grid.nodes.flatMap((question) => question.knownUnknowns ?? []),
    ...session.coverageSnapshots.flatMap((snapshot) => snapshot.knownUnknowns),
  ])].sort((a, b) => a.localeCompare(b));
  const contradictions = [...new Set(session.answerRevisions.flatMap((answer) => answer.unresolvedContradictionIds))]
    .sort((a, b) => a.localeCompare(b));
  lines.push('- Known unknowns: ' + list(unknowns));
  lines.push('- Unresolved contradiction IDs: ' + list(contradictions));
  if (session.errorMessage) lines.push('- Session error: ' + cell(session.errorMessage));
  lines.push('', '_Generated deterministically from persisted TRS records. This export does not infer missing evidence or resolve contradictions._', '');
  return lines.join('\n');
}
