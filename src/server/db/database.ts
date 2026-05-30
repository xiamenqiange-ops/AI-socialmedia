import { DatabaseSync } from "node:sqlite";

export type AppDatabase = DatabaseSync;

export function createDatabase(path: string): AppDatabase {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON");
  return db;
}
