# ZapFlow CRM — versão independente (self-hosted)

CRM completo para gestão de leads do WhatsApp, com login de usuário, banco de
dados persistente (PostgreSQL) e acesso pelo navegador em computador ou
celular. Não depende do Claude para funcionar — é uma aplicação web comum,
como qualquer outro sistema hospedado na internet.

Mantém exatamente o mesmo layout, funil (Entrada → Cadência → Conversão →
Recuperação), dashboard, integração com WhatsApp (`wa.me`) e automações da
versão anterior — a única mudança é que agora os dados ficam em um banco de
verdade, atrelados à conta de cada usuário.

## Como o sistema é dividido

```
whatsapp-crm-app/
├── server/     → API (Node.js + Express + PostgreSQL + login com JWT)
└── client/     → Interface (React + Vite) — o mesmo layout de antes
```

- **server**: guarda os dados (clientes, templates de mensagem, usuários),
  cuida do login/cadastro e da senha (criptografada com bcrypt).
- **client**: é a tela que você usa no navegador. Ela conversa com o
  `server` por meio de uma API (endereços começando com `/api/...`).

Você pode hospedar as duas partes juntas (mais simples) ou separadas (mais
flexível). As duas formas estão explicadas abaixo.

---

## 1. Rodando no seu computador primeiro (recomendado antes de publicar)

### Pré-requisitos
- [Node.js](https://nodejs.org) versão 18 ou mais recente
- Uma conta em um banco Postgres gratuito — a forma mais simples é usar o
  [Neon](https://neon.tech) ou o [Supabase](https://supabase.com) (ambos têm
  plano gratuito e você não precisa instalar nada no seu computador)

### 1.1 Crie o banco de dados
1. Crie uma conta gratuita no [Neon](https://neon.tech) (ou Supabase).
2. Crie um novo projeto/banco de dados.
3. Copie a **connection string** (string de conexão), algo como:
   `postgresql://usuario:senha@endereco.neon.tech/nomedobanco?sslmode=require`

### 1.2 Configure e rode o servidor (API)
```bash
cd server
cp .env.example .env
```
Abra o arquivo `.env` e preencha:
- `DATABASE_URL` → cole a connection string do passo 1.1
- `JWT_SECRET` → qualquer texto longo e aleatório (gere um com
  `openssl rand -base64 32`, ou apenas invente uma frase longa e única)

Depois rode:
```bash
npm install
npm start
```
Se tudo estiver certo, você verá:
```
✔ Schema do banco de dados verificado/criado.
✔ ZapFlow CRM API rodando na porta 4000
```
O servidor cria as tabelas automaticamente na primeira vez que roda —
não é preciso escrever nenhum SQL manualmente.

### 1.3 Configure e rode a interface (frontend)
Em **outro terminal**:
```bash
cd client
cp .env.example .env
npm install
npm run dev
```
Abra `http://localhost:5173` no navegador. Crie uma conta na tela de
cadastro e comece a usar — os dados já ficam salvos no banco.

---

## 2. Publicando na internet (para acessar de qualquer lugar)

Existem duas formas. A **Opção A** é mais simples (um único serviço para
gerenciar). A **Opção B** separa frontend e backend, com deploy automático
sempre que você atualizar o código.

### Banco de dados (necessário nas duas opções)
Use o mesmo banco Postgres gratuito do Neon ou Supabase que você criou no
passo 1.1 — ele já está pronto para produção, não precisa recriar nada.

---

### Opção A — Um único serviço no Render (mais simples)

Nessa opção, o próprio backend passa a servir também a interface (o
`server/src/index.js` já está preparado para isso: se encontrar uma pasta
`client/dist`, ele serve os arquivos do site automaticamente).

**Passo 1 — Suba o projeto para o GitHub**
1. Crie um repositório novo no GitHub.
2. Envie a pasta `whatsapp-crm-app` inteira para esse repositório (via
   GitHub Desktop, ou linha de comando com `git init`, `git add .`,
   `git commit -m "primeira versão"`, `git push`).

**Passo 2 — Crie o serviço no Render**
1. Crie uma conta em [render.com](https://render.com) (tem plano gratuito).
2. Clique em **New → Web Service** e conecte o repositório do GitHub.
3. Preencha:
   - **Root Directory**: deixe em branco (raiz do repositório)
   - **Build Command**:
     ```
     cd client && npm install && npm run build && cd ../server && npm install
     ```
   - **Start Command**:
     ```
     cd server && npm start
     ```
4. Em **Environment Variables**, adicione:
   - `DATABASE_URL` → a connection string do seu banco Postgres
   - `JWT_SECRET` → um valor aleatório e secreto
   - `PORT` → não precisa definir, o Render define automaticamente
5. Clique em **Create Web Service**. O Render vai instalar as dependências,
   gerar o build do frontend e iniciar o servidor.
6. Quando terminar, você recebe uma URL pública, por exemplo:
   `https://zapflow-crm.onrender.com` — é esse endereço que você acessa
   pelo computador ou celular.

Pronto — com essa opção só existe **um** endereço para lembrar, e o
próprio backend entrega a interface.

---

### Opção B — Backend e frontend separados (Render + Vercel)

Essa opção facilita atualizações independentes e costuma ter carregamento
mais rápido da interface.

**Passo 1 — Publique o backend no Render**
1. Siga os mesmos passos da Opção A, mas configure:
   - **Root Directory**: `server`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - Variáveis de ambiente: `DATABASE_URL` e `JWT_SECRET`
2. Anote a URL pública gerada, por exemplo:
   `https://zapflow-crm-api.onrender.com`

**Passo 2 — Publique o frontend no Vercel**
1. Crie uma conta em [vercel.com](https://vercel.com).
2. Clique em **Add New → Project** e conecte o mesmo repositório do GitHub.
3. Configure:
   - **Root Directory**: `client`
   - **Framework Preset**: Vite (o Vercel detecta automaticamente)
4. Em **Environment Variables**, adicione:
   - `VITE_API_URL` → a URL do backend que você anotou no passo anterior
     (ex: `https://zapflow-crm-api.onrender.com`)
5. Clique em **Deploy**. Você recebe uma URL pública, por exemplo:
   `https://zapflow-crm.vercel.app` — esse é o endereço que você acessa.

---

## 3. Acessando pelo celular

Como o sistema é uma aplicação web comum (não um app nativo), basta abrir
a URL publicada (`https://seu-crm...`) no navegador do celular — Chrome,
Safari, etc. A interface já é responsiva e se adapta à tela do celular.

Dica: no Android e no iPhone, você pode usar a opção do navegador
"Adicionar à tela inicial" para criar um ícone que abre o CRM como se
fosse um aplicativo instalado.

---

## 4. Segurança e manutenção

- **Senhas**: nunca são salvas em texto puro — passam por hash com bcrypt
  antes de ir para o banco.
- **Sessão**: o login usa JWT (token) válido por 30 dias, guardado no
  navegador. Ao clicar em "Sair", o token é apagado.
- **JWT_SECRET**: troque o valor de exemplo por um valor único e secreto
  antes de publicar. Se esse valor vazar, quem o tiver pode forjar sessões
  — trate-o como uma senha.
- **HTTPS**: tanto Render quanto Vercel fornecem HTTPS automaticamente,
  então os dados trafegam de forma criptografada.
- **Backup do banco**: Neon e Supabase mantêm backups automáticos nos
  planos gratuitos por um período limitado — vale conferir a política
  atual de cada um se os dados forem críticos para o negócio.
- **Múltiplos usuários**: cada pessoa que criar uma conta terá sua própria
  lista de clientes e templates — os dados não são compartilhados entre
  contas diferentes.

---

## 5. Referência rápida de variáveis de ambiente

### `server/.env`
| Variável | Descrição |
|---|---|
| `DATABASE_URL` | String de conexão do Postgres |
| `JWT_SECRET` | Texto secreto para assinar os tokens de login |
| `PORT` | Porta do servidor (opcional — hospedagens costumam definir sozinhas) |

### `client/.env`
| Variável | Descrição |
|---|---|
| `VITE_API_URL` | URL pública do backend (não é necessária na Opção A, onde tudo roda junto) |

---

## 6. O que fazer se algo der errado

- **Tela de login não carrega / erro de conexão**: confira se
  `VITE_API_URL` (frontend) aponta para a URL correta do backend, e se o
  backend está no ar (acesse `SUA_URL_DO_BACKEND/api/health` — deve
  responder `{"ok":true}`).
- **Erro ao criar conta ou salvar cliente**: confira se `DATABASE_URL` está
  correta e se o banco Postgres está ativo (bancos gratuitos às vezes
  "dormem" após um tempo sem uso e podem levar alguns segundos para
  responder na primeira requisição).
- **"Sessão inválida ou expirada" logo após publicar**: confirme que o
  `JWT_SECRET` não foi alterado depois que usuários já fizeram login —
  trocar o valor invalida todos os tokens existentes.
