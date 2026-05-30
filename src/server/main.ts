import { shutdownRuntime, startRuntime } from "./runtime";

const runtime = startRuntime();

process.once("SIGINT", () => {
  void shutdownRuntime(runtime, "SIGINT");
});

process.once("SIGTERM", () => {
  void shutdownRuntime(runtime, "SIGTERM");
});
