import React, { useState, useEffect, useRef, useMemo } from "react";
import { api } from "./api";
import {
  LayoutDashboard, LayoutGrid, Users, Zap, Search, Plus, X, Phone,
  MessageCircle, Calendar, Clock, TrendingUp, DollarSign, Bell,
  Edit2, Trash2, Instagram, Megaphone, UserPlus, CheckCircle2,
  AlertTriangle, Send, Sparkles, ChevronRight, Target, PhoneCall,
  RefreshCw, LogOut
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* Funil / status config                                               */
/* ------------------------------------------------------------------ */
/* 📲 Entrada → 📞 Cadência (1º–6º contato) → 📅 Conversão → 🔄 Recuperação */

const STATUS_META = {
  novo:        { label: "Lead novo",                 color: "#2F6FE0", group: "entrada" },
  contato1:    { label: "1º contato",                 color: "#F5C563", group: "cadencia" },
  contato2:    { label: "2º contato",                 color: "#F0B23E", group: "cadencia" },
  contato3:    { label: "3º contato",                 color: "#E9A11C", group: "cadencia" },
  contato4:    { label: "4º contato",                 color: "#D68F0F", group: "cadencia" },
  contato5:    { label: "5º contato",                 color: "#B87908", group: "cadencia" },
  contato6:    { label: "6º contato",                 color: "#9A6406", group: "cadencia" },
  agendou:     { label: "Agendou avaliação",           color: "#8B6BEB", group: "conversao" },
  compareceu:  { label: "Compareceu",                  color: "#7C4FE0", group: "conversao" },
  orcamento:   { label: "Recebeu orçamento",           color: "#6A3FE0", group: "conversao" },
  fechou:      { label: "Fechou",                      color: "#17805C", group: "conversao" },
  naofechou:   { label: "Não fechou",                  color: "#E17A4E", group: "recuperacao" },
  followup:    { label: "Follow-up de orçamento",      color: "#D2491F", group: "recuperacao" },
  perdido:     { label: "Perdido (reativação)",        color: "#A83417", group: "recuperacao" },
};

const STATUSES = Object.keys(STATUS_META);

const GROUPS = [
  { key: "entrada",     label: "Entrada do lead", emoji: "📲", color: "#2F6FE0" },
  { key: "cadencia",    label: "Cadência",        emoji: "📞", color: "#C8860A" },
  { key: "conversao",   label: "Conversão",       emoji: "📅", color: "#7C4FE0" },
  { key: "recuperacao", label: "Recuperação",     emoji: "🔄", color: "#D2491F" },
];

const soft = (hex) => `${hex}1A`;

const ORIGINS = ["Instagram", "Facebook Ads", "Google", "Indicação", "WhatsApp direto", "Site", "Outro"];

const ORIGIN_ICON = {
  "Instagram": Instagram,
  "Facebook Ads": Megaphone,
  "Google": Search,
  "Indicação": UserPlus,
  "WhatsApp direto": MessageCircle,
  "Site": ChevronRight,
  "Outro": Sparkles,
};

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

const todayISO = () => new Date().toISOString().slice(0, 10);

function formatDateBR(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function formatMoney(n) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n || 0);
}

function formatRelative(iso) {
  if (!iso) return "Nunca";
  const then = new Date(iso).getTime();
  const diffMs = Date.now() - then;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Agora há pouco";
  if (mins < 60) return `Há ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Há ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `Há ${days}d`;
}

function fillTemplate(tpl, client) {
  return tpl
    .replaceAll("{nome}", client.name || "")
    .replaceAll("{servico}", client.service || "")
    .replaceAll("{data}", formatDateBR(client.appointmentDate))
    .replaceAll("{hora}", client.appointmentTime || "");
}

function waLink(phone, message) {
  const digits = (phone || "").replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/* ------------------------------------------------------------------ */
/* Root component                                                      */
/* ------------------------------------------------------------------ */

export default function WhatsAppCRM({ user, onLogout }) {
  const [clients, setClients] = useState([]);
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState("dashboard");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const skipFirstTemplateSave = useRef(true);
  const templateSaveTimer = useRef(null);

  // Carrega clientes e templates do backend ao entrar
  useEffect(() => {
    (async () => {
      try {
        const [clientList, tpl] = await Promise.all([api.listClients(), api.getTemplates()]);
        setClients(clientList);
        setTemplates({ ...DEFAULT_TEMPLATES, ...tpl });
      } catch (err) {
        setLoadError(err.message || "Não foi possível carregar seus dados.");
      } finally {
        setReady(true);
      }
    })();
  }, []);

  // Salva os templates no backend (com pequeno atraso, evita 1 request por tecla)
  useEffect(() => {
    if (!ready) return;
    if (skipFirstTemplateSave.current) { skipFirstTemplateSave.current = false; return; }
    clearTimeout(templateSaveTimer.current);
    templateSaveTimer.current = setTimeout(() => {
      api.saveTemplates(templates).catch(() => showToast("Não foi possível salvar as mensagens"));
    }, 700);
    return () => clearTimeout(templateSaveTimer.current);
  }, [templates, ready]);

  function showToast(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }

  async function upsertClient(data) {
    try {
      if (data.id) {
        const updated = await api.updateClient(data.id, data);
        setClients(prev => prev.map(c => c.id === data.id ? updated : c));
        showToast("Cliente atualizado");
      } else {
        const created = await api.createClient(data);
        setClients(prev => [created, ...prev]);
        showToast("Novo lead cadastrado");
      }
      setModalOpen(false);
      setEditingId(null);
    } catch (err) {
      showToast(err.message || "Erro ao salvar cliente");
    }
  }

  async function deleteClient(id) {
    const prevClients = clients;
    setClients(prev => prev.filter(c => c.id !== id));
    setConfirmDelete(null);
    try {
      await api.deleteClient(id);
      showToast("Cliente removido");
    } catch (err) {
      setClients(prevClients);
      showToast(err.message || "Erro ao remover cliente");
    }
  }

  async function setStatus(id, status) {
    setClients(prev => prev.map(c => c.id === id ? { ...c, status } : c));
    try {
      const updated = await api.updateClient(id, { status });
      setClients(prev => prev.map(c => c.id === id ? updated : c));
    } catch (err) {
      showToast(err.message || "Erro ao mover cliente");
    }
  }

  async function touchContact(id) {
    const lastContact = new Date().toISOString();
    setClients(prev => prev.map(c => c.id === id ? { ...c, lastContact } : c));
    try {
      await api.updateClient(id, { lastContact });
    } catch {
      /* silencioso: não bloqueia o fluxo de envio no WhatsApp */
    }
  }

  function sendWhatsApp(client, tplKey) {
    const msg = fillTemplate(templates[tplKey], client);
    window.open(waLink(client.phone, msg), "_blank");
    touchContact(client.id);
    showToast(`Mensagem aberta no WhatsApp para ${client.name}`);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter(c => {
      const matchesQ = !q || c.name.toLowerCase().includes(q) || c.service.toLowerCase().includes(q) || c.phone.includes(q);
      const matchesStatus = statusFilter === "all" || c.status === statusFilter;
      return matchesQ && matchesStatus;
    });
  }, [clients, search, statusFilter]);

  const metrics = useMemo(() => {
    const total = clients.length;
    const fechou = clients.filter(c => c.status === "fechou");
    const agendou = clients.filter(c => c.status === "agendou");
    const emCadencia = clients.filter(c => STATUS_META[c.status].group === "cadencia");
    const emConversao = clients.filter(c => ["agendou", "compareceu", "orcamento"].includes(c.status));
    const conversion = total ? (fechou.length / total) * 100 : 0;
    const realizedRevenue = fechou.reduce((s, c) => s + (Number(c.value) || 0), 0);
    const projectedRevenue = emConversao.reduce((s, c) => s + (Number(c.value) || 0), 0);
    return {
      total, conversion, appointments: agendou.length, emCadencia: emCadencia.length,
      realizedRevenue, projectedRevenue, totalRevenue: realizedRevenue + projectedRevenue,
    };
  }, [clients]);

  const originBreakdown = useMemo(() => {
    const map = {};
    clients.forEach(c => { map[c.origin] = (map[c.origin] || 0) + 1; });
    const max = Math.max(1, ...Object.values(map));
    return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([origin, count]) => ({ origin, count, pct: (count / max) * 100 }));
  }, [clients]);

  const upcomingAppointments = useMemo(() => {
    return clients.filter(c => c.status === "agendou" && c.appointmentDate)
      .sort((a, b) => (a.appointmentDate + a.appointmentTime).localeCompare(b.appointmentDate + b.appointmentTime));
  }, [clients]);

  const reminderQueue = useMemo(() => {
    const now = Date.now();
    const in48h = now + 48 * 3600e3;
    return upcomingAppointments.filter(c => {
      const t = new Date(`${c.appointmentDate}T${c.appointmentTime || "00:00"}`).getTime();
      return t >= now - 3600e3 && t <= in48h;
    });
  }, [upcomingAppointments]);

  const editingClient = editingId ? clients.find(c => c.id === editingId) : null;

  if (!ready) {
    return (
      <div className="crm-root crm-loading">
        <style>{CSS}</style>
        <div className="crm-loading-inner">
          <MessageCircle size={28} />
          <span>{loadError ? "Não foi possível conectar ao servidor" : "Carregando seu CRM…"}</span>
          {loadError && <span className="crm-loading-error">{loadError}</span>}
        </div>
      </div>
    );
  }

  return (
    <div className="crm-root">
      <style>{CSS}</style>

      <aside className="crm-sidebar">
        <div className="crm-brand">
          <span className="crm-brand-mark"><MessageCircle size={18} /></span>
          <div>
            <div className="crm-brand-name">ZapFlow CRM</div>
            <div className="crm-brand-sub">Leads do WhatsApp</div>
          </div>
        </div>
        <nav className="crm-nav">
          <NavItem icon={LayoutDashboard} label="Dashboard" active={view === "dashboard"} onClick={() => setView("dashboard")} />
          <NavItem icon={LayoutGrid} label="Pipeline" active={view === "pipeline"} onClick={() => setView("pipeline")} />
          <NavItem icon={Users} label="Clientes" active={view === "clients"} onClick={() => setView("clients")} />
          <NavItem icon={Zap} label="Automação" active={view === "automation"} onClick={() => setView("automation")} />
        </nav>
        {reminderQueue.length > 0 && (
          <button className="crm-reminder-pill" onClick={() => setView("dashboard")}>
            <Bell size={14} /> {reminderQueue.length} lembrete{reminderQueue.length > 1 ? "s" : ""} pendente{reminderQueue.length > 1 ? "s" : ""}
          </button>
        )}
        <div className="crm-user-box">
          <div className="crm-user-avatar">{(user?.name || "?").slice(0, 1).toUpperCase()}</div>
          <div className="crm-user-info">
            <div className="crm-user-name">{user?.name}</div>
            <div className="crm-user-email">{user?.email}</div>
          </div>
          <button className="crm-logout-btn" title="Sair" onClick={onLogout}><LogOut size={15} /></button>
        </div>
      </aside>

      <div className="crm-main">
        <header className="crm-topbar">
          <div className="crm-search">
            <Search size={16} />
            <input placeholder="Buscar por nome, serviço ou telefone…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <button className="crm-btn crm-btn-primary" onClick={() => { setEditingId(null); setModalOpen(true); }}>
            <Plus size={16} /> Novo cliente
          </button>
        </header>

        <main className="crm-content">
          {view === "dashboard" && (
            <DashboardView metrics={metrics} originBreakdown={originBreakdown} upcoming={upcomingAppointments}
              reminderQueue={reminderQueue} onSendReminder={c => sendWhatsApp(c, "lembrete")} clients={clients} />
          )}
          {view === "pipeline" && (
            <PipelineView clients={filtered} dragOverCol={dragOverCol} setDragOverCol={setDragOverCol}
              onDrop={setStatus} onEdit={id => { setEditingId(id); setModalOpen(true); }} onWhatsApp={sendWhatsApp} />
          )}
          {view === "clients" && (
            <ClientsView clients={filtered} statusFilter={statusFilter} setStatusFilter={setStatusFilter}
              onEdit={id => { setEditingId(id); setModalOpen(true); }} onDelete={id => setConfirmDelete(id)}
              onWhatsApp={c => sendWhatsApp(c, "novoLead")} />
          )}
          {view === "automation" && (
            <AutomationView templates={templates} setTemplates={setTemplates} clients={clients} onSend={sendWhatsApp} />
          )}
        </main>
      </div>

      {modalOpen && (
        <ClientModal client={editingClient} onClose={() => { setModalOpen(false); setEditingId(null); }} onSave={upsertClient} />
      )}
      {confirmDelete && (
        <ConfirmDialog message="Remover este cliente do CRM? Essa ação não pode ser desfeita."
          onCancel={() => setConfirmDelete(null)} onConfirm={() => deleteClient(confirmDelete)} />
      )}
      {toast && <div className="crm-toast">{toast}</div>}
    </div>
  );
}

function NavItem({ icon: Icon, label, active, onClick }) {
  return (
    <button className={`crm-nav-item ${active ? "is-active" : ""}`} onClick={onClick}>
      <Icon size={17} /><span>{label}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

function DashboardView({ metrics, originBreakdown, upcoming, reminderQueue, onSendReminder, clients }) {
  const recent = [...clients].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  return (
    <div className="crm-view">
      <div className="crm-stats-grid">
        <StatCard icon={Users} label="Leads recebidos" value={metrics.total} accent="#2F6FE0" />
        <StatCard icon={PhoneCall} label="Em cadência de contato" value={metrics.emCadencia} accent="#C8860A" />
        <StatCard icon={Calendar} label="Agendamentos ativos" value={metrics.appointments} accent="#7C4FE0" />
        <StatCard icon={TrendingUp} label="Taxa de conversão" value={`${metrics.conversion.toFixed(1)}%`} accent="#17805C" />
        <StatCard icon={DollarSign} label="Receita estimada" value={formatMoney(metrics.totalRevenue)} accent="#D2491F"
          caption={`${formatMoney(metrics.realizedRevenue)} fechada · ${formatMoney(metrics.projectedRevenue)} em negociação`} />
      </div>

      <div className="crm-dash-grid">
        <section className="crm-card">
          <div className="crm-card-head"><h3>Origem dos leads</h3><span className="crm-card-sub">De onde seus clientes estão vindo</span></div>
          <div className="crm-origin-list">
            {originBreakdown.length === 0 && <p className="crm-empty-note">Nenhum lead cadastrado ainda.</p>}
            {originBreakdown.map(({ origin, count, pct }) => {
              const Icon = ORIGIN_ICON[origin] || Sparkles;
              return (
                <div className="crm-origin-row" key={origin}>
                  <div className="crm-origin-label"><Icon size={14} /> {origin}</div>
                  <div className="crm-origin-bar-track"><div className="crm-origin-bar" style={{ width: `${pct}%` }} /></div>
                  <span className="crm-origin-count">{count}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="crm-card">
          <div className="crm-card-head">
            <h3><Bell size={15} /> Lembretes de agendamento</h3>
            <span className="crm-card-sub">Próximas 48 horas — clique para enviar no WhatsApp</span>
          </div>
          {reminderQueue.length === 0 && <p className="crm-empty-note">Nenhum lembrete pendente no momento.</p>}
          <div className="crm-reminder-list">
            {reminderQueue.map(c => (
              <div className="crm-reminder-item" key={c.id}>
                <div>
                  <div className="crm-reminder-name">{c.name}</div>
                  <div className="crm-reminder-meta"><Clock size={12} /> {formatDateBR(c.appointmentDate)} às {c.appointmentTime || "--:--"} · {c.service}</div>
                </div>
                <button className="crm-btn crm-btn-ghost crm-btn-sm" onClick={() => onSendReminder(c)}><Send size={13} /> Enviar</button>
              </div>
            ))}
          </div>
        </section>

        <section className="crm-card crm-card-wide">
          <div className="crm-card-head"><h3>Leads recentes</h3><span className="crm-card-sub">Últimos contatos registrados</span></div>
          <div className="crm-recent-table">
            {recent.length === 0 && <p className="crm-empty-note">Nenhum lead cadastrado ainda.</p>}
            {recent.map(c => (
              <div className="crm-recent-row" key={c.id}>
                <div className="crm-recent-name">{c.name}</div>
                <div className="crm-recent-service">{c.service}</div>
                <StatusBadge status={c.status} />
                <div className="crm-recent-time">{formatRelative(c.createdAt)}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, accent, caption }) {
  return (
    <div className="crm-stat-card">
      <div className="crm-stat-icon" style={{ background: soft(accent), color: accent }}><Icon size={18} /></div>
      <div>
        <div className="crm-stat-value">{value}</div>
        <div className="crm-stat-label">{label}</div>
        {caption && <div className="crm-stat-caption">{caption}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pipeline (Kanban) — agrupado por etapa do funil                     */
/* ------------------------------------------------------------------ */

function PipelineView({ clients, dragOverCol, setDragOverCol, onDrop, onEdit, onWhatsApp }) {
  return (
    <div className="crm-view">
      <div className="crm-pipeline">
        {GROUPS.map(group => (
          <div className="crm-pipeline-group" key={group.key}>
            <div className="crm-group-label" style={{ color: group.color }}>
              <span>{group.emoji}</span> {group.label}
            </div>
            <div className="crm-pipeline-group-cols">
              {STATUSES.filter(s => STATUS_META[s].group === group.key).map(status => {
                const meta = STATUS_META[status];
                const items = clients.filter(c => c.status === status);
                return (
                  <div key={status}
                    className={`crm-column ${dragOverCol === status ? "is-drag-over" : ""}`}
                    onDragOver={e => { e.preventDefault(); setDragOverCol(status); }}
                    onDragLeave={() => setDragOverCol(prev => (prev === status ? null : prev))}
                    onDrop={e => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData("text/plain");
                      if (id) onDrop(id, status);
                      setDragOverCol(null);
                    }}>
                    <div className="crm-column-head">
                      <span className="crm-column-dot" style={{ background: meta.color }} />
                      <span className="crm-column-title">{meta.label}</span>
                      <span className="crm-column-count">{items.length}</span>
                    </div>
                    <div className="crm-column-body">
                      {items.length === 0 && <div className="crm-column-empty">Arraste um cliente para cá</div>}
                      {items.map(c => (
                        <div key={c.id} className="crm-kcard" draggable
                          onDragStart={e => e.dataTransfer.setData("text/plain", c.id)}
                          style={{ borderLeftColor: meta.color }}
                          onClick={() => onEdit(c.id)}>
                          <div className="crm-kcard-name">{c.name}</div>
                          <div className="crm-kcard-service">{c.service}</div>
                          <div className="crm-kcard-meta">
                            {(() => { const Icon = ORIGIN_ICON[c.origin] || Sparkles; return <Icon size={12} />; })()}
                            {c.origin}
                          </div>
                          {c.appointmentDate && (
                            <div className="crm-kcard-appt"><Calendar size={12} /> {formatDateBR(c.appointmentDate)} {c.appointmentTime}</div>
                          )}
                          <div className="crm-kcard-footer">
                            <span className="crm-kcard-contact">{formatRelative(c.lastContact)}</span>
                            <button className="crm-icon-btn crm-icon-btn-wa" title="Abrir WhatsApp"
                              onClick={e => { e.stopPropagation(); onWhatsApp(c, "novoLead"); }}>
                              <MessageCircle size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Clients table view                                                   */
/* ------------------------------------------------------------------ */

function ClientsView({ clients, statusFilter, setStatusFilter, onEdit, onDelete, onWhatsApp }) {
  return (
    <div className="crm-view">
      <div className="crm-filter-groups">
        <button className={`crm-chip ${statusFilter === "all" ? "is-active" : ""}`} onClick={() => setStatusFilter("all")}>Todos</button>
        {GROUPS.map(group => (
          <div className="crm-filter-group" key={group.key}>
            <span className="crm-filter-group-label" style={{ color: group.color }}>{group.emoji} {group.label}</span>
            <div className="crm-filter-row">
              {STATUSES.filter(s => STATUS_META[s].group === group.key).map(s => (
                <button key={s} className={`crm-chip ${statusFilter === s ? "is-active" : ""}`}
                  style={statusFilter === s ? { background: soft(STATUS_META[s].color), color: STATUS_META[s].color, borderColor: STATUS_META[s].color } : {}}
                  onClick={() => setStatusFilter(s)}>
                  {STATUS_META[s].label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="crm-table-wrap">
        <table className="crm-table">
          <thead>
            <tr>
              <th>Cliente</th><th>Serviço</th><th>Origem</th><th>Status</th>
              <th>Agendamento</th><th>Último contato</th><th></th>
            </tr>
          </thead>
          <tbody>
            {clients.length === 0 && (
              <tr><td colSpan={7} className="crm-empty-note" style={{ padding: "28px 0" }}>Nenhum cliente encontrado.</td></tr>
            )}
            {clients.map(c => (
              <tr key={c.id}>
                <td>
                  <div className="crm-table-name">{c.name}</div>
                  <div className="crm-table-phone"><Phone size={11} /> {c.phone}</div>
                </td>
                <td>{c.service}</td>
                <td>{c.origin}</td>
                <td><StatusBadge status={c.status} /></td>
                <td>{c.appointmentDate ? `${formatDateBR(c.appointmentDate)} ${c.appointmentTime}` : "—"}</td>
                <td>{formatRelative(c.lastContact)}</td>
                <td>
                  <div className="crm-row-actions">
                    <button className="crm-icon-btn crm-icon-btn-wa" title="Abrir WhatsApp" onClick={() => onWhatsApp(c)}><MessageCircle size={14} /></button>
                    <button className="crm-icon-btn" title="Editar" onClick={() => onEdit(c.id)}><Edit2 size={14} /></button>
                    <button className="crm-icon-btn crm-icon-btn-danger" title="Excluir" onClick={() => onDelete(c.id)}><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const meta = STATUS_META[status];
  return <span className="crm-badge" style={{ background: soft(meta.color), color: meta.color }}>{meta.label}</span>;
}

/* ------------------------------------------------------------------ */
/* Automation view                                                      */
/* ------------------------------------------------------------------ */

function AutomationView({ templates, setTemplates, clients, onSend }) {
  const [activeTab, setActiveTab] = useState("novoLead");
  const cards = [
    { key: "novoLead", title: "Novo lead", desc: "Disparada assim que um cliente entra em contato pela primeira vez.", icon: UserPlus,
      pool: clients.filter(c => c.status === "novo") },
    { key: "cadencia", title: "Reforço de cadência", desc: "Use nas tentativas de 1º ao 6º contato para reengajar quem ainda não respondeu.", icon: PhoneCall,
      pool: clients.filter(c => STATUS_META[c.status].group === "cadencia") },
    { key: "confirmacao", title: "Confirmação de agendamento", desc: "Enviada quando o horário da avaliação é confirmado.", icon: CheckCircle2,
      pool: clients.filter(c => c.status === "agendou") },
    { key: "lembrete", title: "Lembrete antes do atendimento", desc: "Enviada perto da data do compromisso para reduzir faltas.", icon: Bell,
      pool: clients.filter(c => c.status === "agendou") },
    { key: "recuperacao", title: "Follow-up de orçamento / reativação", desc: "Para quem não fechou, está em follow-up de orçamento ou virou lead perdido.", icon: RefreshCw,
      pool: clients.filter(c => c.status === "naofechou" || c.status === "followup" || c.status === "perdido") },
  ];
  const active = cards.find(c => c.key === activeTab);

  return (
    <div className="crm-view">
      <div className="crm-automation-note">
        <AlertTriangle size={15} />
        <span>O WhatsApp não permite disparo 100% automático sem a API oficial (Business API) e um servidor conectado. Aqui, cada mensagem é montada automaticamente para você — basta clicar em <strong>Enviar</strong> e o WhatsApp abre já com o texto pronto para aquele cliente.</span>
      </div>

      <div className="crm-automation-tabs">
        {cards.map(c => (
          <button key={c.key} className={`crm-auto-tab ${activeTab === c.key ? "is-active" : ""}`} onClick={() => setActiveTab(c.key)}>
            <c.icon size={15} /> {c.title}
          </button>
        ))}
      </div>

      <div className="crm-automation-grid">
        <section className="crm-card">
          <div className="crm-card-head"><h3>{active.title}</h3><span className="crm-card-sub">{active.desc}</span></div>
          <textarea className="crm-textarea" value={templates[active.key]}
            onChange={e => setTemplates(t => ({ ...t, [active.key]: e.target.value }))} rows={6} />
          <div className="crm-placeholder-legend">
            <span><code>{"{nome}"}</code> nome do cliente</span>
            <span><code>{"{servico}"}</code> serviço de interesse</span>
            <span><code>{"{data}"}</code> data do agendamento</span>
            <span><code>{"{hora}"}</code> hora do agendamento</span>
          </div>
        </section>

        <section className="crm-card">
          <div className="crm-card-head">
            <h3><Target size={15} /> Enviar agora</h3>
            <span className="crm-card-sub">{active.pool.length} cliente{active.pool.length !== 1 ? "s" : ""} nessa etapa</span>
          </div>
          <div className="crm-send-list">
            {active.pool.length === 0 && <p className="crm-empty-note">Nenhum cliente nessa etapa no momento.</p>}
            {active.pool.map(c => (
              <div className="crm-send-row" key={c.id}>
                <div>
                  <div className="crm-reminder-name">{c.name}</div>
                  <div className="crm-reminder-meta">{c.service} · <StatusBadge status={c.status} /></div>
                </div>
                <button className="crm-btn crm-btn-ghost crm-btn-sm" onClick={() => onSend(c, active.key)}><Send size={13} /> Enviar</button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Client modal (add / edit)                                            */
/* ------------------------------------------------------------------ */

function ClientModal({ client, onClose, onSave }) {
  const [form, setForm] = useState(() => client ? { ...client } : {
    name: "", phone: "", service: "", origin: ORIGINS[0], status: "novo",
    notes: "", appointmentDate: "", appointmentTime: "", value: "",
  });

  function update(field, val) { setForm(f => ({ ...f, [field]: val })); }

  function submit(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) return;
    onSave({ ...form, value: Number(form.value) || 0 });
  }

  return (
    <div className="crm-modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="crm-modal">
        <div className="crm-modal-head"><h3>{client ? "Editar cliente" : "Novo cliente"}</h3>
          <button className="crm-icon-btn" onClick={onClose}><X size={16} /></button></div>
        <form onSubmit={submit} className="crm-form">
          <div className="crm-form-grid">
            <label className="crm-field"><span>Nome *</span>
              <input value={form.name} onChange={e => update("name", e.target.value)} placeholder="Ex: Ana Souza" required /></label>
            <label className="crm-field"><span>Telefone / WhatsApp *</span>
              <input value={form.phone} onChange={e => update("phone", e.target.value)} placeholder="5548999999999" required /></label>
            <label className="crm-field"><span>Serviço de interesse</span>
              <input value={form.service} onChange={e => update("service", e.target.value)} placeholder="Ex: Corte de cabelo" /></label>
            <label className="crm-field"><span>Origem do lead</span>
              <select value={form.origin} onChange={e => update("origin", e.target.value)}>
                {ORIGINS.map(o => <option key={o} value={o}>{o}</option>)}
              </select></label>
            <label className="crm-field"><span>Etapa do funil</span>
              <select value={form.status} onChange={e => update("status", e.target.value)}>
                {GROUPS.map(g => (
                  <optgroup key={g.key} label={`${g.emoji} ${g.label}`}>
                    {STATUSES.filter(s => STATUS_META[s].group === g.key).map(s => (
                      <option key={s} value={s}>{STATUS_META[s].label}</option>
                    ))}
                  </optgroup>
                ))}
              </select></label>
            <label className="crm-field"><span>Valor estimado (R$)</span>
              <input type="number" min="0" step="0.01" value={form.value} onChange={e => update("value", e.target.value)} placeholder="0,00" /></label>
            <label className="crm-field"><span>Data do agendamento</span>
              <input type="date" value={form.appointmentDate} onChange={e => update("appointmentDate", e.target.value)} /></label>
            <label className="crm-field"><span>Hora do agendamento</span>
              <input type="time" value={form.appointmentTime} onChange={e => update("appointmentTime", e.target.value)} /></label>
          </div>
          <label className="crm-field"><span>Observações</span>
            <textarea rows={3} value={form.notes} onChange={e => update("notes", e.target.value)} placeholder="Preferências, contexto da conversa, detalhes importantes…" /></label>
          <div className="crm-modal-actions">
            <button type="button" className="crm-btn crm-btn-ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" className="crm-btn crm-btn-primary">{client ? "Salvar alterações" : "Cadastrar cliente"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ConfirmDialog({ message, onCancel, onConfirm }) {
  return (
    <div className="crm-modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="crm-modal crm-modal-sm">
        <p className="crm-confirm-text">{message}</p>
        <div className="crm-modal-actions">
          <button className="crm-btn crm-btn-ghost" onClick={onCancel}>Cancelar</button>
          <button className="crm-btn crm-btn-danger" onClick={onConfirm}>Excluir</button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Styles                                                               */
/* ------------------------------------------------------------------ */

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=Inter:wght@400;500;600;700&display=swap');

.crm-root {
  --bg: #F5F7F4; --surface: #FFFFFF; --ink: #16261F; --muted: #647268; --border: #E3E8E1;
  --jade: #17805C; --jade-dark: #0F5C41; --coral: #D2491F; --sidebar: #0E2A20; --sidebar-ink: #CFE6DA;
  font-family: 'Inter', -apple-system, sans-serif; color: var(--ink); background: var(--bg);
  display: flex; height: 100vh; width: 100%; overflow: hidden; box-sizing: border-box;
}
.crm-root * { box-sizing: border-box; }
.crm-loading { align-items: center; justify-content: center; }
.crm-loading-inner { display: flex; flex-direction: column; align-items: center; gap: 10px; color: var(--muted); }

.crm-sidebar { width: 216px; flex-shrink: 0; background: var(--sidebar); color: var(--sidebar-ink); display: flex; flex-direction: column; padding: 20px 14px; gap: 22px; }
.crm-brand { display: flex; align-items: center; gap: 10px; padding: 0 6px; }
.crm-brand-mark { width: 32px; height: 32px; border-radius: 9px; background: var(--jade); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.crm-brand-name { font-family: 'Sora', sans-serif; font-weight: 700; font-size: 14.5px; color: #fff; line-height: 1.2; }
.crm-brand-sub { font-size: 11px; color: #8FB3A2; }
.crm-nav { display: flex; flex-direction: column; gap: 3px; }
.crm-nav-item { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 8px; border: none; background: transparent; color: #B9D6C7; font-size: 13.5px; font-weight: 500; cursor: pointer; text-align: left; font-family: inherit; transition: background .15s ease, color .15s ease; }
.crm-nav-item:hover { background: rgba(255,255,255,0.06); color: #fff; }
.crm-nav-item.is-active { background: var(--jade); color: #fff; }
.crm-reminder-pill { display: flex; align-items: center; gap: 7px; background: rgba(210,73,31,0.18); color: #F4B79A; border: 1px solid rgba(210,73,31,0.35); padding: 8px 10px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; font-family: inherit; }
.crm-loading-error { font-size: 11.5px; color: var(--coral); max-width: 320px; text-align: center; }
.crm-user-box { margin-top: auto; display: flex; align-items: center; gap: 9px; padding: 9px 8px; border-radius: 9px; background: rgba(255,255,255,0.05); }
.crm-user-avatar { width: 30px; height: 30px; border-radius: 50%; background: var(--jade); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; flex-shrink: 0; }
.crm-user-info { flex: 1; min-width: 0; }
.crm-user-name { font-size: 12px; font-weight: 700; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.crm-user-email { font-size: 10.5px; color: #8FB3A2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.crm-logout-btn { width: 26px; height: 26px; border-radius: 7px; border: none; background: transparent; color: #B9D6C7; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
.crm-logout-btn:hover { background: rgba(255,255,255,0.1); color: #fff; }

.crm-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.crm-topbar { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 14px 22px; border-bottom: 1px solid var(--border); background: var(--surface); }
.crm-search { display: flex; align-items: center; gap: 8px; background: var(--bg); border: 1px solid var(--border); border-radius: 9px; padding: 8px 12px; flex: 1; max-width: 420px; color: var(--muted); }
.crm-search input { border: none; background: transparent; outline: none; font-size: 13.5px; width: 100%; color: var(--ink); font-family: inherit; }
.crm-content { flex: 1; overflow-y: auto; padding: 22px; }
.crm-view { display: flex; flex-direction: column; gap: 18px; }

.crm-btn { display: inline-flex; align-items: center; gap: 6px; border-radius: 8px; border: 1px solid transparent; padding: 9px 14px; font-size: 13px; font-weight: 600; cursor: pointer; font-family: inherit; white-space: nowrap; transition: transform .1s ease, background .15s ease; }
.crm-btn:active { transform: scale(0.97); }
.crm-btn-primary { background: var(--jade); color: #fff; }
.crm-btn-primary:hover { background: var(--jade-dark); }
.crm-btn-ghost { background: var(--surface); color: var(--ink); border-color: var(--border); }
.crm-btn-ghost:hover { background: var(--bg); }
.crm-btn-danger { background: var(--coral); color: #fff; }
.crm-btn-sm { padding: 6px 10px; font-size: 12px; }

.crm-icon-btn { width: 28px; height: 28px; border-radius: 7px; border: 1px solid var(--border); background: var(--surface); color: var(--muted); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.crm-icon-btn:hover { background: var(--bg); color: var(--ink); }
.crm-icon-btn-wa { color: var(--jade); border-color: rgba(23,128,92,0.3); }
.crm-icon-btn-wa:hover { background: rgba(23,128,92,0.1); }
.crm-icon-btn-danger:hover { color: var(--coral); border-color: rgba(210,73,31,0.4); background: rgba(210,73,31,0.08); }

.crm-stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; }
.crm-stat-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 16px; display: flex; align-items: flex-start; gap: 12px; }
.crm-stat-icon { width: 38px; height: 38px; border-radius: 9px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.crm-stat-value { font-family: 'Sora', sans-serif; font-size: 20px; font-weight: 700; line-height: 1.2; }
.crm-stat-label { font-size: 12px; color: var(--muted); margin-top: 2px; }
.crm-stat-caption { font-size: 10.5px; color: var(--muted); margin-top: 4px; }

.crm-dash-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.crm-card-wide { grid-column: 1 / -1; }
.crm-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 18px; }
.crm-card-head { margin-bottom: 12px; }
.crm-card-head h3 { font-family: 'Sora', sans-serif; font-size: 14px; font-weight: 700; margin: 0; display: flex; align-items: center; gap: 6px; }
.crm-card-sub { font-size: 11.5px; color: var(--muted); }
.crm-empty-note { font-size: 12.5px; color: var(--muted); }

.crm-origin-list { display: flex; flex-direction: column; gap: 10px; }
.crm-origin-row { display: grid; grid-template-columns: 118px 1fr 22px; align-items: center; gap: 10px; }
.crm-origin-label { font-size: 12px; display: flex; align-items: center; gap: 6px; color: var(--ink); }
.crm-origin-bar-track { height: 7px; background: var(--bg); border-radius: 4px; overflow: hidden; }
.crm-origin-bar { height: 100%; background: linear-gradient(90deg, var(--jade), #3FA982); border-radius: 4px; }
.crm-origin-count { font-size: 12px; font-weight: 700; text-align: right; }

.crm-reminder-list { display: flex; flex-direction: column; gap: 8px; }
.crm-reminder-item, .crm-send-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 10px; border: 1px solid var(--border); border-radius: 9px; }
.crm-reminder-name { font-size: 13px; font-weight: 600; }
.crm-reminder-meta { font-size: 11px; color: var(--muted); display: flex; align-items: center; gap: 5px; margin-top: 2px; }

.crm-recent-table { display: flex; flex-direction: column; gap: 2px; }
.crm-recent-row { display: grid; grid-template-columns: 1.4fr 1.4fr 150px 90px; align-items: center; gap: 10px; padding: 9px 4px; border-bottom: 1px solid var(--border); font-size: 12.5px; }
.crm-recent-row:last-child { border-bottom: none; }
.crm-recent-name { font-weight: 600; }
.crm-recent-service, .crm-recent-time { color: var(--muted); }

/* Pipeline grouped */
.crm-pipeline { display: flex; gap: 22px; overflow-x: auto; padding-bottom: 8px; }
.crm-pipeline-group { display: flex; flex-direction: column; gap: 10px; flex-shrink: 0; }
.crm-group-label { font-family: 'Sora', sans-serif; font-size: 12.5px; font-weight: 700; display: flex; align-items: center; gap: 6px; padding-left: 2px; }
.crm-pipeline-group-cols { display: flex; gap: 10px; }
.crm-column { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; width: 236px; flex-shrink: 0; display: flex; flex-direction: column; max-height: calc(100vh - 250px); }
.crm-column.is-drag-over { outline: 2px dashed var(--jade); outline-offset: -2px; background: rgba(23,128,92,0.04); }
.crm-column-head { display: flex; align-items: center; gap: 8px; padding: 11px 11px 9px; border-bottom: 1px solid var(--border); }
.crm-column-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.crm-column-title { font-size: 12px; font-weight: 700; flex: 1; line-height: 1.25; }
.crm-column-count { font-size: 11px; color: var(--muted); background: var(--bg); border-radius: 20px; padding: 1px 7px; }
.crm-column-body { padding: 9px; display: flex; flex-direction: column; gap: 9px; overflow-y: auto; }
.crm-column-empty { font-size: 11px; color: var(--muted); text-align: center; padding: 16px 8px; border: 1px dashed var(--border); border-radius: 8px; }

.crm-kcard { background: var(--bg); border: 1px solid var(--border); border-left: 3px solid; border-radius: 9px; padding: 10px 11px; cursor: grab; }
.crm-kcard:active { cursor: grabbing; }
.crm-kcard-name { font-size: 13px; font-weight: 700; }
.crm-kcard-service { font-size: 11.5px; color: var(--muted); margin-top: 1px; }
.crm-kcard-meta { font-size: 10.5px; color: var(--muted); display: flex; align-items: center; gap: 4px; margin-top: 6px; }
.crm-kcard-appt { font-size: 10.5px; color: var(--jade-dark); display: flex; align-items: center; gap: 4px; margin-top: 4px; font-weight: 600; }
.crm-kcard-footer { display: flex; align-items: center; justify-content: space-between; margin-top: 8px; }
.crm-kcard-contact { font-size: 10px; color: var(--muted); }

/* Filters */
.crm-filter-groups { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-start; }
.crm-filter-group { display: flex; flex-direction: column; gap: 6px; }
.crm-filter-group-label { font-size: 11px; font-weight: 700; }
.crm-filter-row { display: flex; flex-wrap: wrap; gap: 6px; }
.crm-chip { border: 1px solid var(--border); background: var(--surface); border-radius: 20px; padding: 6px 12px; font-size: 11.5px; font-weight: 600; cursor: pointer; font-family: inherit; color: var(--muted); }
.crm-chip.is-active { background: var(--ink); color: #fff; border-color: var(--ink); }

.crm-table-wrap { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; overflow-x: auto; }
.crm-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.crm-table th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; color: var(--muted); padding: 11px 14px; background: var(--bg); border-bottom: 1px solid var(--border); white-space: nowrap; }
.crm-table td { padding: 11px 14px; border-bottom: 1px solid var(--border); vertical-align: middle; }
.crm-table tr:last-child td { border-bottom: none; }
.crm-table-name { font-weight: 600; }
.crm-table-phone { font-size: 11px; color: var(--muted); display: flex; align-items: center; gap: 4px; margin-top: 2px; }
.crm-row-actions { display: flex; gap: 6px; }

.crm-badge { display: inline-block; padding: 3px 9px; border-radius: 20px; font-size: 10.5px; font-weight: 700; white-space: nowrap; }

.crm-automation-note { display: flex; gap: 10px; background: #FFF7EB; border: 1px solid #F0D9A6; color: #7A5A12; padding: 12px 14px; border-radius: 10px; font-size: 12.5px; line-height: 1.5; }
.crm-automation-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
.crm-auto-tab { display: flex; align-items: center; gap: 7px; padding: 9px 13px; border-radius: 9px; border: 1px solid var(--border); background: var(--surface); font-size: 12.5px; font-weight: 600; color: var(--muted); cursor: pointer; font-family: inherit; }
.crm-auto-tab.is-active { background: var(--sidebar); color: #fff; border-color: var(--sidebar); }
.crm-automation-grid { display: grid; grid-template-columns: 1.3fr 1fr; gap: 14px; align-items: start; }
.crm-textarea { width: 100%; border: 1px solid var(--border); border-radius: 9px; padding: 11px; font-family: inherit; font-size: 13px; resize: vertical; color: var(--ink); }
.crm-placeholder-legend { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; font-size: 11px; color: var(--muted); }
.crm-placeholder-legend code { background: var(--bg); border: 1px solid var(--border); border-radius: 4px; padding: 1px 5px; color: var(--jade-dark); font-weight: 700; }
.crm-send-list { display: flex; flex-direction: column; gap: 8px; }

.crm-modal-overlay { position: fixed; inset: 0; background: rgba(14,42,32,0.45); display: flex; align-items: center; justify-content: center; z-index: 50; padding: 20px; }
.crm-modal { background: var(--surface); border-radius: 14px; padding: 20px 22px 22px; width: 100%; max-width: 560px; max-height: 88vh; overflow-y: auto; }
.crm-modal-sm { max-width: 380px; }
.crm-modal-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.crm-modal-head h3 { font-family: 'Sora', sans-serif; font-size: 16px; margin: 0; }
.crm-form { display: flex; flex-direction: column; gap: 12px; }
.crm-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.crm-field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; font-weight: 600; color: var(--muted); }
.crm-field input, .crm-field select, .crm-field textarea { border: 1px solid var(--border); border-radius: 8px; padding: 9px 10px; font-size: 13px; font-family: inherit; color: var(--ink); outline: none; }
.crm-field input:focus, .crm-field select:focus, .crm-field textarea:focus { border-color: var(--jade); }
.crm-modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
.crm-confirm-text { font-size: 13.5px; color: var(--ink); margin: 4px 0 16px; }

.crm-toast { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); background: var(--sidebar); color: #fff; padding: 10px 18px; border-radius: 9px; font-size: 12.5px; font-weight: 600; box-shadow: 0 8px 24px rgba(0,0,0,0.18); z-index: 60; }

@media (max-width: 860px) {
  .crm-root { flex-direction: column; }
  .crm-sidebar { width: 100%; flex-direction: row; align-items: center; padding: 12px 14px; overflow-x: auto; }
  .crm-nav { flex-direction: row; }
  .crm-reminder-pill { margin-left: auto; }
  .crm-user-box { margin-top: 0; margin-left: 8px; }
  .crm-user-info { display: none; }
  .crm-dash-grid, .crm-automation-grid, .crm-form-grid { grid-template-columns: 1fr; }
}
`;
