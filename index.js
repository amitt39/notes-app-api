require("dotenv").config();
const express = require("express");
const cors = require("cors");
const pg = require("pg");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const app = express();
app.use(cors());
const PORT = 5000;

const { Pool } = pg;
const pool = new Pool({
  host: "127.0.0.1",
  port: 5432,
  user: "notes_app",
  database: "notes_practice",
  password: process.env.DB_PASSWORD,
});

// async function testConnection() {
//   try {
//     const result = await pool.query("SELECT NOW()");
//     console.log(result.rows);
//   } catch (error) {
//     console.error(error);
//   }
// }
// testConnection();

// TEST Connection
// pool
//   .query("SELECT NOW()")
//   .then((result) => {
//     console.log(result.rows);
//   })
//   .catch((error) => console.error(error));

const passwordHashing = async (password) => {
  const hashString = await bcrypt.hash(password, 10);
  return hashString;
};

app.use(express.json());

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.status(401).json({ message: "Token Required." });
    return;
  }
  const token = authHeader.split(" ")[1];
  if (!token) {
    res.status(401).json({ message: "Token Missing." });
    return;
  }
  try {
    const decode = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decode;
    next();
  } catch (error) {
    res.status(401).json({ message: "Invalid or expired token" });
  }
};

app.post("/auth/register", async (req, res) => {
  const { email, password } = req.body;
  try {
    const hashedPassword = await passwordHashing(password);
    await pool.query("INSERT INTO users (email, password) VALUES ($1, $2)", [
      email,
      hashedPassword,
    ]);
    res.status(201).json({ message: "User registered." });
  } catch (error) {
    res.status(500).json({ error: "Couldn't register user." });
  }
});

app.post("/auth/login", async (req, res) => {
  const { email, password } = req.body;
  try {
    const result = await pool.query(
      "SELECT id, email, password FROM users WHERE email=$1",
      [email],
    );
    if (result.rows.length > 0) {
      if (!(await bcrypt.compare(password, result.rows[0].password))) {
        res.status(401).json({ message: "Invalid email or passsword" });
      } else {
        const token = jwt.sign(
          { user_id: result.rows[0].id },
          process.env.JWT_SECRET,
          { expiresIn: "1d" },
        );
        res.status(200).json({ message: "Logged in successfully.", token });
      }
    } else {
      res.status(401).json({ message: "Invalid email or passsword" });
    }
  } catch (error) {
    res.status(500).json({ error: "Couldn't login user." });
  }
});

app.get("/api/notes", authenticateToken, async (req, res) => {
  const user_id = req.user.user_id;
  try {
    const result = await pool.query("SELECT * FROM notes WHERE user_id=$1", [
      user_id,
    ]);
    res.status(200).json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch notes" });
  }
});

app.post("/api/notes", authenticateToken, async (req, res) => {
  const note = req.body.note;
  const user_id = req.user.user_id;
  try {
    await pool.query("INSERT INTO notes (note, user_id) VALUES ($1, $2)", [
      note,
      user_id,
    ]);
    res.status(201).json({ message: "Note saved." });
  } catch (error) {
    res.status(500).json({ error: "Failt to save the note" });
  }
});

app.delete("/api/notes/:id", authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  const user_id = req.user.user_id;
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ message: "Invalid id." });
    return;
  }
  try {
    const result = await pool.query(
      "DELETE FROM notes WHERE id=$1 AND user_id=$2",
      [id, user_id],
    );
    if (result.rowCount === 0) {
      res.status(404).json({ message: "Cannot find note." });
      return;
    }
    res.status(200).json({ message: "Note Deleted." });
  } catch (error) {
    res.status(500).json({ error: "Failt to delete the note" });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
