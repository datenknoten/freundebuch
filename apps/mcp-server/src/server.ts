import { McpServer } from '@modelcontextprotocol/server';
import { registerCirclesTools } from './tools/circles.js';
import { registerCollectivesTools } from './tools/collectives.js';
import { registerDeleteRecordTool } from './tools/delete-record.js';
import { registerEncountersTools } from './tools/encounters.js';
import { registerFriendNotesTools } from './tools/friend-notes.js';
import { registerFriendsTools } from './tools/friends.js';
import { registerSaveFriendTool } from './tools/save-friend.js';
import type { Services } from './utils/service-factory.js';

export function createMcpServer(services: Services, getUserId: () => string, version: string) {
  const server = new McpServer({
    name: 'freundebuch',
    version,
  });

  registerFriendsTools(server, services, getUserId);
  registerSaveFriendTool(server, services, getUserId);
  registerDeleteRecordTool(server, services, getUserId);
  registerCirclesTools(server, services, getUserId);
  registerCollectivesTools(server, services, getUserId);
  registerEncountersTools(server, services, getUserId);
  registerFriendNotesTools(server, services, getUserId);

  return server;
}
