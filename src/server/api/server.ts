import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { ApiDeps } from "./router";
import { createApiHandler, requestToApiRequest } from "./router";

export function createApiRequestListener(deps: ApiDeps) {
  const handler = createApiHandler(deps);

  return async (request: IncomingMessage, response: ServerResponse) => {
    try {
      const apiResponse = await handler(requestToApiRequest(request));
      response.statusCode = apiResponse.status;
      for (const [key, value] of Object.entries(apiResponse.headers)) {
        response.setHeader(key, value);
      }
      response.end(apiResponse.text ?? JSON.stringify(apiResponse.body ?? {}));
    } catch (error) {
      console.error(error);
      response.statusCode = 500;
      response.setHeader("content-type", "application/json; charset=utf-8");
      response.end(JSON.stringify({ error: "Internal server error" }));
    }
  };
}

export function startApiServer(deps: ApiDeps, port = 4174) {
  const server = createServer(createApiRequestListener(deps));
  server.listen(port, "127.0.0.1");
  return server;
}
