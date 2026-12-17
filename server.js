const express = require("express");
const path = require("path");
const { connectDB, getDB, URI, DB_NAME } = require("./db");

const apiRouter = require("./routes/api");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", async (req, res) => {
  try {
    const db = getDB();
    const collections = await db.listCollections().toArray();
    res.json({
      status: "connected",
      uri: URI,
      database: DB_NAME,
      total_collections: collections.length,
      collections: collections.map((c) => c.name).sort()
    });
  } catch (err) {
    res.status(500).json({ status: "error", message: err.message });
  }
});

app.use("/api", apiRouter);

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server Bengkel Toyota 86 berjalan di http://localhost:${PORT}`);
      console.log(`Terhubung ke MongoDB: ${URI}/${DB_NAME}`);
    });
  })
  .catch((err) => {
    console.error("Gagal menghubungkan ke MongoDB:", err.message);
    process.exit(1);
  });
