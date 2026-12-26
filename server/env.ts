import fs from "fs";

// Reads settings such as DATABASE_URL from a .env file in the project folder,
// if there is one. Copy .env.example to .env to start.
if (fs.existsSync(".env")) {
  process.loadEnvFile(".env");
}
