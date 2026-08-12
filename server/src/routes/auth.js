const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { pool } = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const DEFAULT_TEMPLATES = {
  novoLead:
    "Olá {nome}! 😊 Recebemos seu contato sobre *{servico}*. Em breve alguém da nossa equipe te atende por aqui. Pode nos contar mais detalhes do que você precisa?",
  cadencia:
    "Oi {nome}! Tudo bem? Ainda estou por aqui caso queira saber mais sobre *{servico}* 😊 Fico à disposição pra tirar qualquer dúvida!",
  confirmacao:
    "Oi {nome}! Seu horário para *{servico}* está confirmado para *{data} às {hora}*. Qualquer imprevisto, é só chamar por aqui 🙌",
  lembrete:
    "Oi {nome}! Passando pra lembrar do seu atendimento de *{servico}* no dia *{data} às {hora}*. Te esperamos! 💚",
  recuperacao:
    "Oi {nome}! Notei que ainda não fechamos sua avaliação de *{servico}*. Posso te ajudar com alguma dúvida sobre o orçamento? Ainda temos condições especiais essa semana 💚",
};

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: "30d" });
}

router.post("/auth/register", async (req, res) => {
  const { name, email, password } = req.body || {};

  if (!name || !name.trim()) return res.status(400).json({ error: "Informe seu nome." });
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: "Informe um e-mail válido." });
  if (!password || password.length < 6) return res.status(400).json({ error: "A senha deve ter pelo menos 6 caracteres." });

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const existing = await pool.query("SELECT id FROM users WHERE email = $1", [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "Já existe uma conta com esse e-mail." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
      [name.trim(), normalizedEmail, passwordHash]
    );
    const user = result.rows[0];

    await pool.query(
      "INSERT INTO templates (user_id, data) VALUES ($1, $2)",
      [user.id, DEFAULT_TEMPLATES]
    );

    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    console.error("Erro no registro:", err);
    res.status(500).json({ error: "Não foi possível criar a conta. Tente novamente." });
  }
});

router.post("/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "Informe e-mail e senha." });

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const result = await pool.query(
      "SELECT id, name, email, password_hash FROM users WHERE email = $1",
      [normalizedEmail]
    );
    const row = result.rows[0];
    if (!row) return res.status(401).json({ error: "E-mail ou senha incorretos." });

    const valid = await bcrypt.compare(password, row.password_hash);
    if (!valid) return res.status(401).json({ error: "E-mail ou senha incorretos." });

    const user = { id: row.id, name: row.name, email: row.email };
    const token = signToken(user);
    res.json({ token, user });
  } catch (err) {
    console.error("Erro no login:", err);
    res.status(500).json({ error: "Não foi possível entrar. Tente novamente." });
  }
});

router.get("/me", requireAuth, async (req, res) => {
  try {
    const result = await pool.query("SELECT id, name, email FROM users WHERE id = $1", [req.user.id]);
    const user = result.rows[0];
    if (!user) return res.status(401).json({ error: "Usuário não encontrado." });
    res.json(user);
  } catch (err) {
    console.error("Erro ao buscar usuário:", err);
    res.status(500).json({ error: "Erro ao buscar usuário." });
  }
});

module.exports = router;
