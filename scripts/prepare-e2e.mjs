import setup from "./test-db.mjs";
import { spawn } from "node:child_process";

const cleanup = await setup();
process.on("exit", cleanup);
const server = spawn(process.execPath, [process.env.npm_execpath, "run", "test:e2e:servers"], { stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", code => { process.exitCode = code ?? 1; });
