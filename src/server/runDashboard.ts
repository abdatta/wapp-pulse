import { createDashboardServer } from "./dashboardServer";

async function main(): Promise<void> {
  const requestedPort = Number(process.env.PORT ?? 4173);
  const app = await createDashboardServer();
  const port = await listenWithFallback(app, requestedPort);

  console.log(`Dashboard listening on http://127.0.0.1:${port}`);

  process.once("SIGINT", () => {
    void app.close().finally(() => {
      process.exit(0);
    });
  });
  process.once("SIGTERM", () => {
    void app.close().finally(() => {
      process.exit(0);
    });
  });
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

async function listenWithFallback(app: Awaited<ReturnType<typeof createDashboardServer>>, requestedPort: number): Promise<number> {
  try {
    return await app.listen(requestedPort);
  } catch (error) {
    if (!isAddressInUse(error)) {
      throw error;
    }

    console.warn(`Port ${requestedPort} is already in use; falling back to an available local port.`);
    return app.listen(0);
  }
}

function isAddressInUse(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "EADDRINUSE";
}
