import express from "express";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import authRouter from "./routes/auth.routes.js";
import morgan from "morgan";
import cors from "cors";
import chatRouter from "./routes/chat.routes.js";
import exploreRouter from "./routes/explore.routes.js";
import financeRouter from "./routes/finance.routes.js";

dotenv.config();

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan("dev"));
app.use(cors({
  origin: "http://localhost:5173", // Replace with your frontend URL
  credentials: true, // Allow cookies to be sent
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"], // Allowed HTTP methods
})
);

app.use("/api/chat", chatRouter);
app.use("/api/auth", authRouter);
app.use("/api/finance", financeRouter);
app.use("/api", exploreRouter); // news, images, library

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Perplexity backend server is running",
  });
});

export default app;