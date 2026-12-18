import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { loadConfig } from './config/env.js';

function waitForListening(server) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };

    server.once('error', onError);
    server.once('listening', onListening);
  });
}

function closeHttpServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

export async function startServer() {
  const config = loadConfig();
  await connectDB(config.mongoUri);

  const app = createApp({
    clientUrl: config.clientUrl,
    isDatabaseConnected: () => mongoose.connection.readyState === 1,
  });
  const server = app.listen(config.port);

  try {
    await waitForListening(server);
  } catch (error) {
    await disconnectDB();
    throw error;
  }

  console.log(`DeployGuard API listening on port ${config.port}`);

  let shutdownInProgress = false;
  const shutdown = async () => {
    if (shutdownInProgress) {
      return;
    }

    shutdownInProgress = true;
    let shutdownFailed = false;

    try {
      await closeHttpServer(server);
    } catch {
      shutdownFailed = true;
    }

    try {
      await disconnectDB();
    } catch {
      shutdownFailed = true;
    }

    if (shutdownFailed) {
      console.error('DeployGuard could not shut down cleanly.');
      process.exitCode = 1;
    } else {
      console.log('DeployGuard shut down cleanly.');
    }
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  return server;
}

const isMainModule = process.argv[1]
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  startServer().catch(() => {
    console.error('DeployGuard startup failed. Check configuration and database availability.');
    process.exitCode = 1;
  });
}