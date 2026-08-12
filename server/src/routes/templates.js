const express = require("express");
const { pool } = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

router.get("/templates", async (req, res) => {
  try {
    const result = await pool.query("SELECT data FROM templates WHERE user_id = $1", [req.user.id]);
    res.json(result.rows[0]?.data || {});
  } catch (err) {
    console.error("Erro ao buscar templates:", err);
    res.status(500).json({ error: "Erro ao carregar mensagens de automação." });
  }
});

router.put("/templates", async (req, res) => {
  const data = req.body || {};
  try {
    await pool.query(
      `INSERT INTO templates (user_id, data, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (user_id) DO UPDATE SET data = $2, updated_at = now()`,
      [req.user.id, data]
    );
    res.json(data);
  } catch (err) {
    console.error("Erro ao salvar templates:", err);
    res.status(500).json({ error: "Erro ao salvar mensagens de automação." });
  }
});

module.exports = router;
