import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseTranscript } from './transcript.js';

/** A recorded run of omp 19: one `ls`, one read, then a reply. */
const EVENTS = readFileSync(new URL('./fixtures/events.jsonl', import.meta.url), 'utf-8');

describe('parseTranscript', () => {
  it('sums usage over the assistant messages and collects the tool calls', () => {
    const transcript = parseTranscript(EVENTS);

    expect(transcript).toMatchObject({
      inputTokens: 10,
      outputTokens: 108,
      cacheReadTokens: 10662,
      cacheWriteTokens: 10841,
      turns: 2,
      toolCalls: 2,
      bashCommands: ['ls'],
      readPaths: ['a.txt'],
    });
    expect(transcript.costUsd).toBeCloseTo(0.021847 + 0.0014512, 6);
    expect([...transcript.models]).toEqual(['claude-haiku-4-5']);
  });

  it('refuses a stream without a cost, instead of reporting zero', () => {
    const withoutCost = '{"type":"message_end","message":{"role":"user","content":[]}}';

    expect(() => parseTranscript(withoutCost)).toThrow('Cannot read the omp event stream');
  });
});
