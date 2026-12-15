import { loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { handleSignedUrl } from "./server/signed-url.mjs";

function signedUrlPlugin(): Plugin {
  return {
    name: "vt-signed-url",
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, "");
      if (!process.env.ELEVENLABS_API_KEY && env.ELEVENLABS_API_KEY) {
        process.env.ELEVENLABS_API_KEY = env.ELEVENLABS_API_KEY;
      }
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split("?")[0];
        if (path !== "/api/signed-url") {
          next();
          return;
        }
        if (req.method !== "GET") {
          res.statusCode = 405;
          res.end();
          return;
        }
        try {
          await handleSignedUrl(req, res);
        } catch {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.end();
          }
        }
      });
    },
    configurePreviewServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, "");
      if (!process.env.ELEVENLABS_API_KEY && env.ELEVENLABS_API_KEY) {
        process.env.ELEVENLABS_API_KEY = env.ELEVENLABS_API_KEY;
      }
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split("?")[0];
        if (path !== "/api/signed-url") {
          next();
          return;
        }
        if (req.method !== "GET") {
          res.statusCode = 405;
          res.end();
          return;
        }
        try {
          await handleSignedUrl(req, res);
        } catch {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.end();
          }
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), signedUrlPlugin()],
  server: { host: "127.0.0.1", port: 5173 },
  preview: { host: "127.0.0.1", port: 4173 },
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        embed: "embed.html",
      },
    },
  },
});
