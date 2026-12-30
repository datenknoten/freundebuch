import type { McpServer } from '@modelcontextprotocol/server';
import type { Services } from '../utils/service-factory.js';
import { textResult } from './text-result.js';
import { READ_ONLY_TOOL } from './tool-annotations.js';
import { jsonResult } from './tool-result.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';

const GetCircleInputSchema = toolScope.type({
  circleId: UuidSchema.describe('The circle ID (UUID)', 'self'),
});

export function registerCirclesTools(
  server: McpServer,
  services: Services,
  getUserId: () => string,
) {
  async function listCircles() {
    return jsonResult(await services.circles.listCircles(getUserId()));
  }

  async function getCircle({ circleId }: typeof GetCircleInputSchema.infer) {
    const circle = await services.circles.findCircle(getUserId(), circleId);
    if (circle === undefined) {
      return textResult('Circle not found.');
    }
    return jsonResult(circle);
  }

  server.registerTool(
    'list_circles',
    {
      description:
        'List all circles (categorization groups) for the user. Each circle has a name, color, and friend count. Circles are used to organize friends into groups.',
      annotations: READ_ONLY_TOOL,
    },
    listCircles,
  );

  server.registerTool(
    'get_circle',
    {
      description:
        'Get details for a single circle including its name, color, description, and friend count.',
      inputSchema: GetCircleInputSchema,
      annotations: READ_ONLY_TOOL,
    },
    getCircle,
  );
}
