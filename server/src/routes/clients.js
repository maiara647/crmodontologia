const express = require("express");
const { pool } = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

function mapRow(row) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    service: row.service,
    origin: row.origin,
    status: row.status,
    notes: row.notes,
    lastContact: row.last_contact ? new Date(row.last_contact).toISOString() : null,
    appointmentDate: row.appointment_date || "",
    appointmentTime: row.appointment_time || "",
    value: row.value !== null ? Number(row.value) : 0,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

// Campos que o cliente pode enviar; mapeados para as colunas do banco
const FIELD_MAP = {
  name: "name",
  phone: "phone",
  service: "service",
  origin: "origin",
  status: "status",
  notes: "notes",
  lastContact: "last_contact",
  appointmentDate: "appointment_date",
  appointmentTime: "appointment_time",
  value: "value",
};

router.get("/clients", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM clients WHERE user_id = $1 ORDER BY created_at DESC",
      [req.user.id]
    );
    res.json(result.rows.map(mapRow));
  } catch (err) {
    console.error("Erro ao listar clientes:", err);
    res.status(500).json({ error: "Erro ao carregar clientes." });
  }
});

router.post("/clients", async (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.name.trim()) return res.status(400).json({ error: "Informe o nome do cliente." });
  if (!body.phone || !body.phone.trim()) return res.status(400).json({ error: "Informe o telefone/WhatsApp do cliente." });

  try {
    const result = await pool.query(
      `INSERT INTO clients
        (user_id, name, phone, service, origin, status, notes, appointment_date, appointment_time, value)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [
        req.user.id,
        body.name.trim(),
        body.phone.trim(),
        body.service || "",
        body.origin || "",
        body.status || "novo",
        body.notes || "",
        body.appointmentDate || "",
        body.appointmentTime || "",
        Number(body.value) || 0,
      ]
    );
    res.status(201).json(mapRow(result.rows[0]));
  } catch (err) {
    console.error("Erro ao criar cliente:", err);
    res.status(500).json({ error: "Erro ao criar cliente." });
  }
});

router.put("/clients/:id", async (req, res) => {
  const body = req.body || {};
  const sets = [];
  const values = [];
  let idx = 1;

  for (const [key, column] of Object.entries(FIELD_MAP)) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      sets.push(`${column} = $${idx}`);
      values.push(key === "value" ? Number(body[key]) || 0 : body[key]);
      idx += 1;
    }
  }

  if (sets.length === 0) return res.status(400).json({ error: "Nenhum campo para atualizar." });

  values.push(req.params.id, req.user.id);

  try {
    const result = await pool.query(
      `UPDATE clients SET ${sets.join(", ")} WHERE id = $${idx} AND user_id = $${idx + 1} RETURNING *`,
      values
    );
    if (result.rows.length === 0) return res.status(404).json({ error: "Cliente não encontrado." });
    res.json(mapRow(result.rows[0]));
  } catch (err) {
    console.error("Erro ao atualizar cliente:", err);
    res.status(500).json({ error: "Erro ao atualizar cliente." });
  }
});

router.delete("/clients/:id", async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM clients WHERE id = $1 AND user_id = $2 RETURNING id",
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: "Cliente não encontrado." });
    res.status(204).end();
  } catch (err) {
    console.error("Erro ao excluir cliente:", err);
    res.status(500).json({ error: "Erro ao excluir cliente." });
  }
});

module.exports = router;
