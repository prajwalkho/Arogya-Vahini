import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { createApiApp } from "./server/app";

async function startServer() {
  const app = createApiApp();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === "production" || process.argv.includes("--prod");

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Arogya-Vahini running on http://localhost:${PORT} (${isProd ? "production" : "development"})`);
  });
}

startServer();
