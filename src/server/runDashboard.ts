import { createDashboardServer } from "./dashboardServer";

async function main(): Promise<void> {
  const requestedPort = Number(process.env.PORT ?? 4173);
  const app = await createDashboardServer();
  const port = await app.listen(requestedPort);

  console.log(`Dashboard listening on http://127.0.0.1:${port}`);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

