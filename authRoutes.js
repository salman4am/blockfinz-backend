const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// TEMPORARY USERS — later replace with DB
const users = [
  {
    id: 1,
    email: "test@blockfinz.com",
    password: bcrypt.hashSync("12345678", 10), // hashed password
    name: "Test User",
  },
];

// 🔹 Register route
router.post("/register", (req, res) => {
  const { name, email, password } = req.body;

  // Fix: Add missing logical operators (&&) and lowercase 'if'
  if (!name || !email || !password)
    return res.status(400).json({ status: "error", message: "Missing fields" });

  const exists = users.find((u) => u.email === email);
  // Fix: Lowercase 'if'
  if (exists)
    return res
      .status(400)
      .json({ status: "error", message: "Email already registered" });

  const hashed = bcrypt.hashSync(password, 10);
  const newUser = { id: Date.now(), name, email, password: hashed };
  users.push(newUser);

  res.json({ status: "ok", message: "User registered" });
});

// 🔹 Login route
router.post("/login", (req, res) => {
  const { email, password } = req.body;

  const user = users.find((u) => u.email === email);
  if (!user)
    return res
      .status(401)
      .json({ status: "error", message: "User not found" });

  const valid = bcrypt.compareSync(password, user.password);
  if (!valid)
    return res
      .status(401)
      .json({ status: "error", message: "Invalid password" });

  const token = jwt.sign({ id: user.id }, "BLOCKFINZ_SECRET_KEY", {
    expiresIn: "7d",
  });

  // Don't send hashed password back to client
  const { password: _, ...userWithoutPassword } = user;

  res.json({ status: "ok", token, user: userWithoutPassword });
});

module.exports = router;