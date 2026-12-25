import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { calculateBurnout, generateInterventions, scoreBreakdown } from "./burnout";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // === API Routes ===

  // Create Log
  app.post(api.logs.create.path, async (req, res) => {
    try {
      const input = api.logs.create.input.parse(req.body);
      
      const { score, risk } = calculateBurnout(input);
      const userId = "default-user";

      const log = await storage.createDailyLog(userId, input, { 
        burnoutScore: score, 
        riskLevel: risk 
      });
      
      res.status(201).json(log);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      throw err;
    }
  });

  // List Logs
  app.get(api.logs.list.path, async (req, res) => {
    const userId = "default-user";
    const logs = await storage.getDailyLogs(userId);
    res.json(logs);
  });

  // Get Stats
  app.get(api.stats.get.path, async (req, res) => {
    const userId = "default-user";
    const stats = await storage.getStats(userId);
    res.json(stats);
  });

  // Get Interventions (based on latest log)
  app.get(api.interventions.get.path, async (req, res) => {
    const userId = "default-user";
    const logs = await storage.getDailyLogs(userId);
    const latestLog = logs[0];

    if (!latestLog) {
      return res.json([]);
    }

    const interventions = generateInterventions(latestLog.burnoutScore, {
      sleepHours: Number(latestLog.sleepHours),
      hoursStudied: Number(latestLog.hoursStudied),
    });
    res.json(interventions);
  });

  // What each input added to the latest log's score
  app.get(api.breakdown.get.path, async (req, res) => {
    const userId = "default-user";
    const logs = await storage.getDailyLogs(userId);
    const latestLog = logs[0];

    if (!latestLog) {
      return res.json({ score: 0, factors: [] });
    }

    res.json({
      score: latestLog.burnoutScore,
      factors: scoreBreakdown({
        hoursStudied: Number(latestLog.hoursStudied),
        assignmentsDue: latestLog.assignmentsDue,
        sleepHours: Number(latestLog.sleepHours),
        moodRating: latestLog.moodRating,
      }),
    });
  });

  // Sample data for trying the app on your own computer (never in production)
  if (process.env.NODE_ENV !== "production") {
    app.post("/api/seed", async (req, res) => {
      const userId = "default-user";
      const logs = await storage.getDailyLogs(userId);
      if (logs.length > 0) {
        return res.json({ message: "Data already exists" });
      }

      const seedData = [
        { hoursStudied: 4, assignmentsDue: 2, sleepHours: 7.5, moodRating: 8, extracurricularHours: 1, screenTime: 3, journalEntry: "Feeling pretty good today. Got some solid studying done early." },
        { hoursStudied: 5, assignmentsDue: 3, sleepHours: 7, moodRating: 7, extracurricularHours: 2, screenTime: 4, journalEntry: "A bit busier than yesterday but managing. ECs are fun." },
        { hoursStudied: 6, assignmentsDue: 4, sleepHours: 6.5, moodRating: 6, extracurricularHours: 1, screenTime: 5, journalEntry: "Stress is picking up. Assignments are starting to pile." },
        { hoursStudied: 8, assignmentsDue: 6, sleepHours: 6, moodRating: 5, extracurricularHours: 0, screenTime: 6, journalEntry: "Long day in the library. Feeling drained." },
        { hoursStudied: 10, assignmentsDue: 8, sleepHours: 5, moodRating: 4, extracurricularHours: 0, screenTime: 7, journalEntry: "Pushing through but I'm definitely hitting a wall. Need rest." },
      ];

      for (const data of seedData) {
        const { score, risk } = calculateBurnout(data);
        await storage.createDailyLog(userId, data, { burnoutScore: score, riskLevel: risk });
      }

      res.json({ message: "Seeded 5 logs" });
    });
  }

  return httpServer;
}
