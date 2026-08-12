require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const { ensureSchema } = require("./db");
const authRoutes = require("./routes/auth");
const clientsRoutes = require("./routes/clients");
const templatesRoutes = require("./routes/templates");

const app = express();
const PORT = process.env.PORT || 4000;

if (!process.env.JWT_SECRET) {
  console.error("ERRO: variável de ambiente JWT_SECRET não definida. Configure-a no arquivo .env (veja .env.example).");
  process.exit(1);
}

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use("/api", authRoutes);
app.use("/api", clientsRoutes);
app.use("/api", templatesRoutes);

// Serve o front-end (build do Vite) se ele existir — permite rodar tudo em um único serviço.
const clientDist = path.join(__dirname, "..", "..", "client", "dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

app.use((req, res) => res.status(404).json({ error: "Rota não encontrada." }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Erro interno do servidor." });
});

ensureSchema()
  .then(() => {
    app.listen(PORT, () => console.log(`✔ ZapFlow CRM API rodando na porta ${PORT}`));
  })
  .catch((err) => {
    console.error("Falha ao preparar o banco de dados:", err);
    process.exit(1);
  });
