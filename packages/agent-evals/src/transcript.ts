import { parseJson } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { UnreadableTranscriptError } from './errors/unreadable-transcript.error.js';

const EventSchema = type({ type: 'string' });

const MessageEndSchema = type({
  message: {
    role: 'string',
    'model?': 'string',
    'usage?': {
      input: 'number',
      output: 'number',
      cacheRead: 'number',
      cacheWrite: 'number',
      cost: { total: 'number' },
    },
    'content?': 'unknown',
  },
});

const ToolCallSchema = type({
  type: "'toolCall'",
  name: 'string',
  arguments: { 'command?': 'string', 'path?': 'string' },
});

/**
 * Sums up the event stream of `omp -p --mode json`: one `message_end` event per message, the
 * usage on the assistant's messages.
 *
 * @throws {UnreadableTranscriptError} when no assistant message has usage with a cost.
 * @throws {ValidationError} when a line is not JSON or a message has another shape.
 */
export function parseTranscript(jsonl: string) {
  const summary = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    costUsd: 0,
    turns: 0,
    toolCalls: 0,
    bashCommands: [] as string[],
    readPaths: [] as string[],
    models: new Set<string>(),
    eventTypes: new Set<string>(),
  };
  for (const line of jsonl.split('\n')) {
    if (line.trim() === '') {
      continue;
    }
    const { type: eventType } = parseJson(EventSchema, line);
    summary.eventTypes.add(eventType);
    if (eventType !== 'message_end') {
      continue;
    }
    const { message } = parseJson(MessageEndSchema, line);
    if (message.role !== 'assistant' || message.usage === undefined) {
      continue;
    }
    summary.turns += 1;
    summary.inputTokens += message.usage.input;
    summary.outputTokens += message.usage.output;
    summary.cacheReadTokens += message.usage.cacheRead;
    summary.cacheWriteTokens += message.usage.cacheWrite;
    summary.costUsd += message.usage.cost.total;
    if (message.model !== undefined) {
      summary.models.add(message.model);
    }
    addToolCalls(message.content);
  }
  if (summary.turns === 0) {
    throw new UnreadableTranscriptError('no assistant message with usage and cost');
  }
  return summary;

  function addToolCalls(content: unknown) {
    if (Array.isArray(content) === false) {
      return;
    }
    for (const item of content) {
      const call = ToolCallSchema(item);
      if (call instanceof type.errors) {
        continue;
      }
      summary.toolCalls += 1;
      if (call.name === 'bash' && call.arguments.command !== undefined) {
        summary.bashCommands.push(call.arguments.command);
      }
      if (call.name === 'read' && call.arguments.path !== undefined) {
        summary.readPaths.push(call.arguments.path);
      }
    }
  }
}
