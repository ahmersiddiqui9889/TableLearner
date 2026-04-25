import { MongoClient } from "mongodb";

const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB ?? "table-learner";

let clientPromise: Promise<MongoClient> | null = null;

function requireMongoUri(): string {
  if (!mongoUri) {
    throw new Error(
      "MONGODB_URI is not configured. Add it to .env.local before saving quiz results."
    );
  }

  return mongoUri;
}

export function getDatabaseName(): string {
  return databaseName;
}

export async function getMongoClient(): Promise<MongoClient> {
  if (!clientPromise) {
    clientPromise = new MongoClient(requireMongoUri()).connect();
  }

  return clientPromise;
}
