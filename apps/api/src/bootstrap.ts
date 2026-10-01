import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module.js';
import { type ApiConfig, loadApiConfig } from './config/api-config.js';
import { configureApp, fastifyAdapterOptions } from './http/configure-app.js';

/** Builds the fully configured application without listening (also used by HTTP tests). */
export async function createApp(config: ApiConfig): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.forRoot(config),
    new FastifyAdapter(fastifyAdapterOptions(config)),
    // Initialisation errors are rethrown to main.ts, which logs them and exits 1,
    // instead of Nest aborting the process before the logs are flushed.
    { bufferLogs: true, abortOnError: false },
  );
  app.useLogger(app.get(Logger));
  await configureApp(app, config);
  return app;
}

/** Parses the environment (failing fast with every problem listed), then serves. */
export async function bootstrap(): Promise<NestFastifyApplication> {
  const config = loadApiConfig();
  const app = await createApp(config);
  app.enableShutdownHooks(['SIGTERM', 'SIGINT']);
  await app.listen(config.http.port, config.http.host);
  return app;
}
