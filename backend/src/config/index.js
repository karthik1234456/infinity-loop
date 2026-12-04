import dotenv from "dotenv";

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 8000),
  host: process.env.HOST || "0.0.0.0",
  jwtSecret: process.env.JWT_SECRET || "consortiumiq-dev-secret-key",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  dbPath: process.env.DB_PATH || "data/app.db",
  minGroupSize: Number(process.env.MIN_GROUP_SIZE || 10),
  minParticipatingOrgs: Number(process.env.MIN_PARTICIPATING_ORGS || 2),
};
