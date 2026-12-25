import fs from "fs";
import path from "path";
import { eq, desc } from "drizzle-orm";
import { db } from "./db";
import { dailyLogs, type InsertDailyLog, type DailyLog } from "@shared/schema";
import { summarizeLogs, toDayKey, type Stats } from "./burnout";

type Calculated = { burnoutScore: number; riskLevel: string };

export interface IStorage {
  createDailyLog(userId: string, log: InsertDailyLog, calculated: Calculated): Promise<DailyLog>;
  getDailyLogs(userId: string): Promise<DailyLog[]>;
  getDailyLog(id: number): Promise<DailyLog | undefined>;
  getStats(userId: string): Promise<Stats>;
}

/** Saves logs in a PostgreSQL database. Used when DATABASE_URL is set. */
export class DatabaseStorage implements IStorage {
  constructor(private database: NonNullable<typeof db>) {}

  async createDailyLog(userId: string, log: InsertDailyLog, calculated: Calculated): Promise<DailyLog> {
    const [newLog] = await this.database
      .insert(dailyLogs)
      .values({
        ...log,
        hoursStudied: log.hoursStudied.toString(),
        sleepHours: log.sleepHours.toString(),
        extracurricularHours: log.extracurricularHours.toString(),
        screenTime: log.screenTime?.toString(),
        userId,
        burnoutScore: calculated.burnoutScore,
        riskLevel: calculated.riskLevel,
      })
      .returning();
    return newLog;
  }

  async getDailyLogs(userId: string): Promise<DailyLog[]> {
    return await this.database
      .select()
      .from(dailyLogs)
      .where(eq(dailyLogs.userId, userId))
      .orderBy(desc(dailyLogs.date), desc(dailyLogs.id));
  }

  async getDailyLog(id: number): Promise<DailyLog | undefined> {
    const [log] = await this.database.select().from(dailyLogs).where(eq(dailyLogs.id, id));
    return log;
  }

  async getStats(userId: string): Promise<Stats> {
    return summarizeLogs(await this.getDailyLogs(userId));
  }
}

/**
 * Saves logs in a JSON file on your own computer, so the app runs with no
 * database at all. Used when DATABASE_URL is not set.
 */
export class FileStorage implements IStorage {
  constructor(private filePath: string) {}

  private read(): DailyLog[] {
    if (!fs.existsSync(this.filePath)) return [];
    return JSON.parse(fs.readFileSync(this.filePath, "utf-8")) as DailyLog[];
  }

  private write(logs: DailyLog[]) {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(logs, null, 2));
  }

  async createDailyLog(userId: string, log: InsertDailyLog, calculated: Calculated): Promise<DailyLog> {
    const logs = this.read();
    const now = new Date();
    const newLog: DailyLog = {
      id: logs.reduce((max, l) => Math.max(max, l.id), 0) + 1,
      userId,
      date: log.date ?? toDayKey(now),
      hoursStudied: log.hoursStudied.toString(),
      assignmentsDue: log.assignmentsDue,
      sleepHours: log.sleepHours.toString(),
      moodRating: log.moodRating,
      extracurricularHours: log.extracurricularHours.toString(),
      screenTime: log.screenTime === undefined ? null : log.screenTime.toString(),
      journalEntry: log.journalEntry ?? null,
      drainedRating: log.drainedRating ?? null,
      burnoutScore: calculated.burnoutScore,
      riskLevel: calculated.riskLevel,
      createdAt: now,
    };
    logs.push(newLog);
    this.write(logs);
    return newLog;
  }

  async getDailyLogs(userId: string): Promise<DailyLog[]> {
    return this.read()
      .filter((l) => l.userId === userId)
      .sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1));
  }

  async getDailyLog(id: number): Promise<DailyLog | undefined> {
    return this.read().find((l) => l.id === id);
  }

  async getStats(userId: string): Promise<Stats> {
    return summarizeLogs(await this.getDailyLogs(userId));
  }
}

export const storage: IStorage = db
  ? new DatabaseStorage(db)
  : new FileStorage(process.env.DATA_FILE || path.resolve(process.cwd(), "data", "burnoutiq-logs.json"));
