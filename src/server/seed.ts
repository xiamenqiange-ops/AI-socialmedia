import type { AppDatabase } from "./db/database";
import { seedDefaultAccounts } from "./db/repositories";

export function seedDevelopmentData(db: AppDatabase): void {
  seedDefaultAccounts(db);
}
