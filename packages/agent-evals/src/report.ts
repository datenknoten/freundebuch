import type { BatchMeta } from './batch-meta.js';
import { bootstrapInterval } from './bootstrap-interval.js';
import { ABLATION_PREFIX, BASE_CONDITIONS, CONDITIONS } from './conditions.js';
import { EARNS_PLACE, earnsPlace } from './earns-place.js';
import { mean } from './mean.js';
import type { RunRecord } from './run-record.js';
import { SECTIONS, type SectionId } from './sections.js';
import { TASKS } from './tasks/all-tasks.js';
import { wilsonInterval } from './wilson-interval.js';

const CONTRASTS = [
  ['old-legacy', 'old-none', 'value of the legacy text'],
  ['new-slim', 'new-none', 'value of the slim text'],
  ['new-slim', 'old-legacy', 'the whole change'],
] as const;

function number(value: number, digits = 2) {
  return Number.isNaN(value) === true ? '–' : value.toFixed(digits);
}

function table(header: string[], rows: string[][]) {
  const separator = header.map(() => '---');
  return [header, separator, ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');
}

function passRate(records: readonly RunRecord[]) {
  const passed = records.filter((record) => record.acceptancePass === true).length;
  const { rate, low, high } = wilsonInterval(passed, records.length);
  return `${number(rate)} [${number(low)}, ${number(high)}]`;
}

function summaryRow(label: string, records: readonly RunRecord[], seed: number) {
  const violations = records.map((record) => record.newViolationCount);
  const spread = bootstrapInterval(violations, [0], seed);
  function average(value: (record: RunRecord) => number, digits = 2) {
    return number(mean(records.map(value)), digits);
  }
  return [
    label,
    String(records.length),
    passRate(records),
    `${number(spread.difference)} [${number(spread.low)}, ${number(spread.high)}]`,
    average((record) => Number(record.ranVerification)),
    average((record) => Number(record.ranBareAubeCheck)),
    average((record) => record.costUsd, 3),
    average((record) => record.turns, 1),
    average((record) => record.inputTokens + record.outputTokens + record.cacheReadTokens, 0),
    average((record) => record.contextTokens, 0),
  ];
}

const SUMMARY_HEADER = [
  'Condition',
  'Runs',
  'Pass rate [95 % CI]',
  'New violations [95 % CI]',
  'Ran verification',
  'Ran bare aube-check',
  'Cost USD',
  'Turns',
  'Tokens',
  'Context tokens',
];

function difference(
  first: readonly RunRecord[],
  second: readonly RunRecord[],
  value: (record: RunRecord) => number,
  seed: number,
) {
  const result = bootstrapInterval(first.map(value), second.map(value), seed);
  return `${number(result.difference)} [${number(result.low)}, ${number(result.high)}]`;
}

/** The sentence that says whether one section earns its place. */
function verdict(records: readonly RunRecord[], section: SectionId) {
  const tasks = TASKS.filter((task) => task.sections.includes(section)).map((task) => task.id);
  const pooled = records.filter((record) => tasks.includes(record.task) === true);
  const withText = pooled.filter((record) => record.condition === 'new-slim');
  const without = pooled.filter((record) => record.condition === `${ABLATION_PREFIX}${section}`);
  let decision = 'no data';
  if (withText.length > 0 && without.length > 0) {
    decision =
      earnsPlace(withText, without, section === 'verify') === true ? 'earns its place' : 'delete';
  }
  // The context that the section takes, as the difference between the two conditions.
  const tokens =
    mean(withText.map((record) => record.contextTokens)) -
    mean(without.map((record) => record.contextTokens));
  return [
    section,
    tasks.join(', '),
    `${withText.length}/${without.length}`,
    difference(without, withText, (record) => record.newViolationCount, 1),
    difference(withText, without, (record) => Number(record.acceptancePass), 1),
    difference(withText, without, (record) => Number(record.ranVerification), 1),
    number(tokens, 0),
    decision,
  ];
}

/** `report.md` of one batch. */
export function renderReport(records: readonly RunRecord[], meta: BatchMeta) {
  const { seed } = meta;
  function inCondition(condition: string) {
    return records.filter((record) => record.condition === condition);
  }
  const conditions = CONDITIONS.filter((condition) => inCondition(condition).length > 0);
  function contrastRow([first, second, label]: (typeof CONTRASTS)[number]) {
    const left = inCondition(first);
    const right = inCondition(second);
    return [
      `${first} − ${second}`,
      label,
      difference(left, right, (record) => Number(record.acceptancePass), seed),
      difference(left, right, (record) => record.newViolationCount, seed),
      difference(left, right, (record) => Number(record.ranVerification), seed),
    ];
  }
  const contrasts = CONTRASTS.map(contrastRow);
  const perTask: string[][] = [];
  for (const task of TASKS) {
    for (const condition of BASE_CONDITIONS) {
      const cell = inCondition(condition).filter((record) => record.task === task.id);
      if (cell.length > 0) {
        perTask.push(summaryRow(`${task.id}: ${condition}`, cell, seed));
      }
    }
  }
  const slim = inCondition('new-slim');
  const none = inCondition('new-none');
  let noneVerdict = 'No data to say whether `new-none` is worse than `new-slim`.';
  if (slim.length > 0 && none.length > 0) {
    const comparison = earnsPlace(slim, none, true) === true ? 'worse than' : 'not worse than';
    noneVerdict = `Without any text, \`new-none\` is ${comparison} \`new-slim\` over all tasks by the same thresholds (verification rate included).`;
  }

  return [
    '# Agent context eval',
    '',
    `- Old ref: \`${meta.oldRef}\` (${meta.oldSha}); new ref: \`${meta.newRef}\` (${meta.newSha}).`,
    `- Model: ${[...new Set(records.map((record) => record.model))].join(', ')} (\`--model ${meta.model}\`, thinking ${meta.thinking}).`,
    `- ${records.length} runs, ${meta.reps} repetitions per cell, seed ${meta.seed}, cost cap ${meta.maxCost} USD. Total cost ${number(records.reduce((sum, record) => sum + record.costUsd, 0))} USD.`,
    `- Runs that hit the cost cap: ${records.filter((record) => record.stoppedBy === 'cost').length}. Runs that ended with another failure: ${records.filter((record) => record.stoppedBy === 'error').length}.`,
    `- ${meta.reps} repetitions per cell give a direction and wide intervals, not a measurement.`,
    '- New violations compare with the start commit by grader key. A test that already fails at the start hides further failures of the same test, more often on the old ref.',
    '',
    '## Conditions',
    '',
    table(
      SUMMARY_HEADER,
      conditions.map((condition) => summaryRow(condition, inCondition(condition), seed)),
    ),
    '',
    '## Contrasts (differences of means, bootstrap 95 % CI)',
    '',
    table(['Contrast', 'Question', 'Pass rate', 'New violations', 'Ran verification'], contrasts),
    '',
    '## Per task',
    '',
    table(SUMMARY_HEADER, perTask),
    '',
    '## Leave one out',
    '',
    `A section earns its place when, pooled over its tasks, new violations rise by at least ${EARNS_PLACE.violationRise} without it, or the pass rate drops by at least ${EARNS_PLACE.passRateDrop}, or (only \`verify\`) the verification rate drops by at least ${EARNS_PLACE.verificationRateDrop}.`,
    '',
    table(
      [
        'Section',
        'Tasks',
        'Runs with/without',
        'Violation rise without',
        'Pass rate drop without',
        'Verification drop without',
        'Context tokens',
        'Verdict',
      ],
      SECTIONS.map((section) => verdict(records, section)),
    ),
    '',
    noneVerdict,
    '',
  ].join('\n');
}
