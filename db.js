const { MongoClient } = require("mongodb");

const URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017";
const DB_NAME = "bengkel_toyota_86";

let client;
let database;

async function connectDB() {
  if (database) {
    return database;
  }
  client = new MongoClient(URI);
  await client.connect();
  await client.db(DB_NAME).command({ ping: 1 });
  database = client.db(DB_NAME);
  return database;
}

function getDB() {
  if (!database) {
    throw new Error("Koneksi MongoDB belum diinisialisasi.");
  }
  return database;
}

async function closeDB() {
  if (client) {
    await client.close();
    client = null;
    database = null;
  }
}

module.exports = { connectDB, getDB, closeDB, URI, DB_NAME };
