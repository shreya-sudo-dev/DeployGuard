import mongoose from 'mongoose';

const SERVER_SELECTION_TIMEOUT_MS = 5000;

export async function connectDB(mongoUri) {
  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    });
  } catch {
    throw new Error('MongoDB connection failed');
  }

  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
