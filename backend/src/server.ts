import { createApp } from './app.js';
import { getEnv } from './config/env.js';

try {
  const env = getEnv();
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(
      `[WriterAI Backend] Listening on port ${env.PORT} (${env.NODE_ENV}) | Allowed origin: ${env.FRONTEND_URL}`
    );
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Startup failed.');
  process.exit(1);
}
