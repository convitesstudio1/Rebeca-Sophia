import { SUPABASE_URL, SUPABASE_ANON_KEY, EVENT } from "./config.js";
import { bootPuzzle } from "./puzzle.js";

const pages = [...document.querySelectorAll("[data-page]")];
const pageNames = new Set(pages.map((page) => page.dataset.page));
const isConfigured = Boolean(SUPABASE_URL.trim() && SUPABASE_ANON_KEY.trim());
const transitionOverlay = document.getElementById("magic-transition");
let supabaseClient = null;
let realtimeChannel = null;
let confirmations = [];
let transitionBusy = false;

function setFeedback(element, message, type = "error") {
  if (!element) return;
  element.textContent = message;
  element.classList.toggle("success", type === "success");
}

function setBusy(button, busy, label) {
  if (!button) return;
  button.disabled = busy;
  button.classList.toggle("is-busy", busy);
  if (busy) {
    button.dataset.originalText = button.textContent.trim();
    button.textContent = label || "Aguarde...";
  } else if (button.dataset.originalText) {
    button.textContent = button.dataset.originalText;
    delete button.dataset.originalText;
  }
}

function applyEventDetails() {
  const date = document.getElementById("event-date");
  const time = document.getElementById("event-time");
  const location = document.getElementById("event-location");
  const note = document.getElementById("location-note");
  const link = document.getElementById("location-link");
  const pending = document.getElementById("location-pending");

  if (date) date.textContent = EVENT.date || "Data a confirmar";
  if (time) time.textContent = EVENT.time ? `Às ${EVENT.time}` : "Horário a confirmar";
  if (location) location.textContent = EVENT.location?.trim() || "Local a confirmar";

  const hasMap = Boolean(EVENT.mapsUrl?.trim());
  if (link && hasMap) {
    link.href = EVENT.mapsUrl;
    link.hidden = false;
  }
  if (pending) pending.hidden = hasMap;
  if (note) note.textContent = EVENT.location?.trim()
    ? "Confira o endereço e as orientações de chegada."
    : "Assim que o endereço for definido, atualizaremos esta informação.";
}

async function getSupabase() {
  if (!isConfigured) throw new Error("O banco exclusivo deste convite ainda não foi conectado.");
  if (supabaseClient) return supabaseClient;
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  return supabaseClient;
}

function showPage(name) {
  if (!pageNames.has(name)) return;
  pages.forEach((page) => {
    const active = page.dataset.page === name;
    page.hidden = !active;
    page.classList.toggle("is-active", active);
    page.classList.remove("is-leaving", "is-entering");
    page.setAttribute("aria-hidden", String(!active));
  });
  const activePage = pages.find((page) => page.dataset.page === name);
  if (activePage) {
    void activePage.offsetWidth;
    activePage.classList.add("is-entering");
    window.setTimeout(() => activePage.classList.remove("is-entering"), 800);
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function playTransition(callback) {
  if (!transitionOverlay) { callback(); return; }
  transitionBusy = true;
  const currentPage = pages.find((page) => page.classList.contains("is-active"));
  currentPage?.classList.remove("is-entering");
  currentPage?.classList.add("is-leaving");
  transitionOverlay.classList.remove("is-active");
  void transitionOverlay.offsetWidth;
  transitionOverlay.classList.add("is-active");
  window.setTimeout(callback, 340);
  window.setTimeout(() => {
    transitionOverlay.classList.remove("is-active");
    currentPage?.classList.remove("is-leaving");
    transitionBusy = false;
  }, 1320);
}

function navigate(name, options = {}) {
  if (!pageNames.has(name) || (transitionBusy && !options.force)) return;
  if (options.immediate) { showPage(name); return; }
  playTransition(() => showPage(name));
}

function formatDate(value) {
  try {
    return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
  } catch {
    return "Data não disponível";
  }
}

function setLiveStatus(message, online = false) {
  const status = document.getElementById("live-status");
  const dot = document.querySelector(".live-dot");
  if (status) status.textContent = message;
  if (dot) {
    dot.style.background = online ? "#8eb58d" : "#d6a36f";
    dot.style.boxShadow = online ? "0 0 0 4px rgba(142,181,141,.13)" : "0 0 0 4px rgba(214,163,111,.13)";
  }
}

function renderGuestList() {
  const list = document.getElementById("guest-list");
  const count = document.getElementById("confirmation-count");
  if (!list || !count) return;

  confirmations.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  count.textContent = String(confirmations.length);
  list.replaceChildren();

  if (!confirmations.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const symbol = document.createElement("span");
    symbol.textContent = "♡";
    const message = document.createElement("p");
    message.textContent = "Ainda não há confirmações. Quando alguém confirmar, aparecerá aqui.";
    empty.append(symbol, message);
    list.append(empty);
    return;
  }

  confirmations.forEach((entry, index) => {
    const row = document.createElement("article");
    row.className = "guest-row";
    const number = document.createElement("span");
    number.className = "guest-index";
    number.textContent = String(index + 1).padStart(2, "0");
    const details = document.createElement("div");
    details.className = "guest-details";
    const name = document.createElement("span");
    name.className = "guest-name";
    name.textContent = entry.names;
    const date = document.createElement("span");
    date.className = "guest-date";
    date.textContent = `Confirmado em ${formatDate(entry.created_at)}`;
    details.append(name, date);
    const heart = document.createElement("span");
    heart.className = "guest-heart";
    heart.textContent = "♡";
    row.append(number, details, heart);
    list.append(row);
  });
}

function mergeConfirmation(entry) {
  if (!entry?.id || confirmations.some((item) => item.id === entry.id)) return;
  confirmations.push(entry);
  renderGuestList();
}

async function verifyHostAccess(client, userId) {
  const { data, error } = await client
    .from("host_access")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data?.user_id);
}

async function loadConfirmations() {
  const client = await getSupabase();
  const { data: userResult, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  const user = userResult?.user;
  if (!user) throw new Error("Sua sessão expirou. Entre novamente.");
  if (!await verifyHostAccess(client, user.id)) {
    await client.auth.signOut();
    throw new Error("Esta conta não está autorizada a visualizar as confirmações.");
  }

  if (realtimeChannel) await client.removeChannel(realtimeChannel);
  confirmations = [];
  renderGuestList();
  setLiveStatus("Conectando...");

  realtimeChannel = client
    .channel("rebeca-sophia-confirmations-live")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "confirmations" }, (payload) => mergeConfirmation(payload.new))
    .subscribe((status) => {
      if (status === "SUBSCRIBED") setLiveStatus("Ao vivo", true);
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setLiveStatus("Reconectando...");
      else if (status === "CLOSED") setLiveStatus("Desconectado");
    });

  const { data, error } = await client
    .from("confirmations")
    .select("id,names,created_at")
    .order("created_at", { ascending: true });
  if (error) throw error;
  (data || []).forEach(mergeConfirmation);
}

// Navegação entre as telas.
document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-go]");
  if (trigger) navigate(trigger.dataset.go);
});

// Confirmação pública: convidados não precisam criar conta.
document.getElementById("rsvp-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const feedback = document.getElementById("rsvp-feedback");
  const submit = document.getElementById("rsvp-submit");
  const values = new FormData(form);
  if (String(values.get("website") || "").trim()) return;
  const names = String(values.get("names") || "").trim().replace(/\s+/g, " ");
  if (names.length < 2 || names.length > 200) {
    setFeedback(feedback, "Informe os nomes (de 2 a 200 caracteres).");
    return;
  }
  if (!isConfigured) {
    setFeedback(feedback, "O convite ainda não está conectado ao banco de confirmações. O envio não foi registrado.");
    return;
  }

  setBusy(submit, true, "Enviando com carinho...");
  setFeedback(feedback, "");
  try {
    const client = await getSupabase();
    const { error } = await client.from("confirmations").insert({ names });
    if (error) throw error;
    form.reset();
    navigate("thanks", { force: true });
  } catch (error) {
    console.error(error);
    setFeedback(feedback, "Não foi possível registrar agora. Tente novamente em instantes.");
  } finally {
    setBusy(submit, false);
  }
});

// Login real: nenhuma senha administrativa fica gravada no JavaScript público.
document.getElementById("admin-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const feedback = document.getElementById("admin-feedback");
  const submit = document.getElementById("admin-submit");
  const values = new FormData(form);
  const email = String(values.get("email") || "").trim();
  const password = String(values.get("password") || "");

  if (!isConfigured) {
    setFeedback(feedback, "O Supabase exclusivo deste convite ainda precisa ser configurado.");
    return;
  }
  if (!email || !password) {
    setFeedback(feedback, "Informe o e-mail e a senha do anfitrião.");
    return;
  }

  setBusy(submit, true, "Verificando acesso...");
  setFeedback(feedback, "");
  try {
    const client = await getSupabase();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user || !await verifyHostAccess(client, data.user.id)) {
      await client.auth.signOut();
      throw new Error("Esta conta não está autorizada para o painel deste convite.");
    }
    form.reset();
    await loadConfirmations();
    navigate("admin", { force: true });
  } catch (error) {
    console.error(error);
    setFeedback(feedback, error.message?.includes("autorizada")
      ? error.message
      : "Não foi possível entrar. Confira os dados e tente novamente.");
  } finally {
    setBusy(submit, false);
  }
});

async function openAdminArea() {
  if (!isConfigured) {
    navigate("admin-login", { force: true });
    setFeedback(document.getElementById("admin-feedback"), "O Supabase exclusivo deste convite ainda precisa ser configurado.");
    return;
  }
  try {
    const client = await getSupabase();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (!data.session?.user) {
      navigate("admin-login", { force: true });
      return;
    }
    await loadConfirmations();
    navigate("admin", { force: true });
  } catch (error) {
    console.error(error);
    const client = await getSupabase().catch(() => null);
    if (client) await client.auth.signOut().catch(() => {});
    navigate("admin-login", { force: true });
    setFeedback(document.getElementById("admin-feedback"), "A sessão não tem permissão para este painel. Entre com a conta correta.");
  }
}

document.getElementById("admin-open")?.addEventListener("click", openAdminArea);

document.getElementById("admin-logout")?.addEventListener("click", async () => {
  if (supabaseClient) {
    if (realtimeChannel) await supabaseClient.removeChannel(realtimeChannel);
    await supabaseClient.auth.signOut();
  }
  realtimeChannel = null;
  confirmations = [];
  renderGuestList();
  navigate("invite", { force: true });
});

applyEventDetails();
showPage("home");
bootPuzzle({
  overlay: document.getElementById("puzzle-intro"),
  art: document.getElementById("puzzle-art"),
  colorImage: document.getElementById("puzzle-color"),
  maskCanvas: document.getElementById("puzzle-mask"),
  effectsCanvas: document.getElementById("puzzle-effects"),
  skipButton: document.getElementById("puzzle-skip"),
  onComplete: () => showPage("home")
});
