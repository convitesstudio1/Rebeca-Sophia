import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { bootPuzzle } from "./puzzle.js";

const HOST_USERNAME = "Ana";
const HOST_AUTH_EMAIL = "ana@rebeca-sophia.test";
const pages = [...document.querySelectorAll("[data-page]")];
const pageNames = new Set(pages.map((page) => page.dataset.page));
const isConfigured = Boolean(SUPABASE_URL.trim() && SUPABASE_PUBLISHABLE_KEY.trim());
const transitionOverlay = document.getElementById("magic-transition");
let supabaseClient = null, supabaseClientPromise = null, realtimeChannel = null, confirmations = [], isHost = false, transitionBusy = false;
let homeAdvanceTimer = 0, preInviteFinishTimer = 0, preInviteStarted = false;

const artworkMap = {
  background: "./assets/background.webp",
  sapatinhos: "./assets/sapatinhos-pequenos.webp",
  textos: "./assets/textos.webp",
  bailarina: "./assets/bailarina-pequena.webp",
  palco: "./assets/palco.webp"
};

function applyArtworkSources() {
  Object.entries(artworkMap).forEach(([name, src]) => {
    document.querySelectorAll('[data-layer="' + name + '"]').forEach((image) => {
      image.src = src; image.decoding = "async";
    });
  });
}
function replayLayers(page) {
  if (!page) return;
  page.classList.remove("play-layers", "is-entering"); void page.offsetWidth;
  page.classList.add("play-layers", "is-entering");
  window.setTimeout(() => page.classList.remove("is-entering"), 1050);
}
function resetPreInvite() {
  const art = document.getElementById("pre-invite-art");
  const animation = document.getElementById("pre-invite-animation");
  const trigger = document.getElementById("pre-invite-trigger");
  const status = document.getElementById("pre-invite-status");
  clearTimeout(preInviteFinishTimer);
  preInviteStarted = false;
  if (animation) animation.removeAttribute("src");
  art?.classList.remove("is-animating", "is-finished");
  if (trigger) { trigger.disabled = false; trigger.removeAttribute("aria-hidden"); }
  if (status) status.textContent = "";
}
function showPage(name) {
  if (!pageNames.has(name)) return;
  if (name === "pre-invite") resetPreInvite();
  if (name === "admin" && !isHost) name = "admin-login";
  pages.forEach((page) => {
    const active = page.dataset.page === name;
    page.hidden = !active; page.classList.toggle("is-active", active);
    page.setAttribute("aria-hidden", String(!active));
  });
  replayLayers(pages.find((page) => page.dataset.page === name));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function playTransition(callback, { withCarriage = false } = {}) {
  if (!transitionOverlay) { callback(); return; }
  transitionBusy = true;
  const currentPage = pages.find((page) => page.classList.contains("is-active"));
  currentPage?.classList.remove("is-entering"); currentPage?.classList.add("is-leaving");
  transitionOverlay.classList.remove("is-active", "with-carriage"); void transitionOverlay.offsetWidth;
  if (withCarriage) transitionOverlay.classList.add("with-carriage");
  transitionOverlay.classList.add("is-active");
  window.setTimeout(callback, withCarriage ? 480 : 320);
  window.setTimeout(() => {
    transitionOverlay.classList.remove("is-active", "with-carriage");
    currentPage?.classList.remove("is-leaving"); transitionBusy = false;
  }, withCarriage ? 2600 : 1320);
}
function navigate(name, options = {}) {
  if (name !== "home") clearTimeout(homeAdvanceTimer);
  if (!pageNames.has(name) || (transitionBusy && !options.force)) return;
  playTransition(() => showPage(name), { withCarriage: options.withCarriage ?? ["rsvp", "gifts"].includes(name) });
}
function setFeedback(el, message) { if (el) el.textContent = message; }
function setBusy(button, busy, label) {
  if (!button) return;
  button.disabled = busy; button.classList.toggle("is-busy", busy);
  if (busy) { button.dataset.originalHtml = button.innerHTML; button.textContent = label || "Aguarde..."; }
  else if (button.dataset.originalHtml) { button.innerHTML = button.dataset.originalHtml; delete button.dataset.originalHtml; }
}
async function getSupabase() {
  if (!isConfigured) throw new Error("O projeto Supabase ainda não foi configurado.");
  if (supabaseClient) return supabaseClient;
  if (!supabaseClientPromise) {
    supabaseClientPromise = import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")
      .then(({ createClient }) => {
        supabaseClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
        return supabaseClient;
      })
      .catch((error) => { supabaseClientPromise = null; throw error; });
  }
  return supabaseClientPromise;
}
function formatDate(value) {
  try { return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)); }
  catch { return "Data não disponível"; }
}
function setLiveStatus(message, online = false) {
  const status = document.getElementById("live-status"), dot = document.querySelector(".live-dot");
  if (status) status.textContent = message;
  if (dot) { dot.style.background = online ? "#8eb58d" : "#d6a36f"; dot.style.boxShadow = online ? "0 0 0 4px rgba(142,181,141,.13)" : "0 0 0 4px rgba(214,163,111,.13)"; }
}
function renderGuestList() {
  const list = document.getElementById("guest-list"), count = document.getElementById("confirmation-count");
  if (!list || !count) return;
  confirmations.sort((a,b) => new Date(a.created_at) - new Date(b.created_at));
  count.textContent = String(confirmations.length); list.replaceChildren();
  if (!confirmations.length) {
    const empty = document.createElement("div"); empty.className = "empty-state";
    const heart = document.createElement("span"); heart.textContent = "♡";
    const message = document.createElement("p"); message.textContent = "Ainda não há confirmações. Quando alguém confirmar, aparecerá aqui.";
    empty.append(heart,message); list.append(empty); return;
  }
  confirmations.forEach((entry,index) => {
    const row = document.createElement("article"); row.className = "guest-row";
    const number = document.createElement("span"); number.className = "guest-index"; number.textContent = String(index+1).padStart(2,"0");
    const details = document.createElement("div"); details.className = "guest-details";
    const name = document.createElement("span"); name.className = "guest-name"; name.textContent = entry.names;
    const date = document.createElement("span"); date.className = "guest-date"; date.textContent = "Confirmado em " + formatDate(entry.created_at);
    details.append(name,date);
    const heart = document.createElement("span"); heart.className = "guest-heart"; heart.textContent = "♡";
    row.append(number,details,heart); list.append(row);
  });
}
function mergeConfirmation(entry) {
  if (!entry?.id || confirmations.some((item) => item.id === entry.id)) return;
  confirmations.push(entry); renderGuestList();
}
async function checkHostAccess(client) {
  const { data,error } = await client.from("host_access").select("display_name").maybeSingle();
  if (error) throw error; return data;
}
async function loadConfirmations({ verifyHost = false } = {}) {
  const client = await getSupabase();
  if (verifyHost) {
    const host = await checkHostAccess(client);
    if (!host) throw new Error("Esta conta não está autorizada a visualizar as confirmações.");
  }
  setLiveStatus("Conectando...");
  if (realtimeChannel) await client.removeChannel(realtimeChannel);
  realtimeChannel = client.channel("rebeca-sophia-confirmations-live")
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"confirmations"},(payload)=>mergeConfirmation(payload.new))
    .subscribe((status)=>{
      if (status === "SUBSCRIBED") setLiveStatus("Ao vivo",true);
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setLiveStatus("Reconectando...");
    });
  const { data,error } = await client.from("confirmations").select("id,names,created_at").order("created_at",{ascending:true});
  if (error) throw error;
  (data || []).forEach(mergeConfirmation);
}
async function revealHome() {
  showPage(isHost ? "admin" : "home");
  if (!isHost) {
    clearTimeout(homeAdvanceTimer);
    homeAdvanceTimer = window.setTimeout(() => {
      const home = pages.find((page) => page.dataset.page === "home");
      if (home?.classList.contains("is-active")) navigate("pre-invite", { withCarriage: false });
    }, 1450);
  }
  if (isHost) { try { confirmations=[]; renderGuestList(); await loadConfirmations(); } catch(e) { console.error(e); setLiveStatus("Falha ao conectar"); } }
}
async function restoreHostSession() {
  if (!isConfigured) return;
  try {
    const client = await getSupabase(), {data,error} = await client.auth.getSession();
    if (error) throw error; if (!data.session) return;
    const host = await checkHostAccess(client);
    if (!host) { await client.auth.signOut(); return; }
    isHost = true; showPage("admin"); confirmations=[]; renderGuestList(); await loadConfirmations();
  } catch (e) { console.warn("Não foi possível restaurar a sessão da anfitriã:",e); }
}
document.addEventListener("click",(event)=>{
  const button = event.target.closest("[data-go]"); if (button) navigate(button.dataset.go);
});

const preInviteTrigger = document.getElementById("pre-invite-trigger");
const preInviteArt = document.getElementById("pre-invite-art");
const preInviteAnimation = document.getElementById("pre-invite-animation");
const preInviteStatus = document.getElementById("pre-invite-status");
function finishPreInvite() {
  if (!preInviteArt?.classList.contains("is-animating")) return;
  preInviteAnimation.src = "./assets/bailarina%20e%20palco%20estatico1.png";
  preInviteArt.classList.add("is-finished");
  if (preInviteStatus) preInviteStatus.textContent = "♡";
  window.setTimeout(() => {
    if (preInviteArt.classList.contains("is-finished")) navigate("invite", { withCarriage: false });
  }, 620);
}
function startPreInvite() {
  if (preInviteStarted || !preInviteAnimation || !preInviteArt) return;
  preInviteStarted = true;
  preInviteArt.classList.add("is-animating");
  if (preInviteTrigger) { preInviteTrigger.disabled = true; preInviteTrigger.setAttribute("aria-hidden", "true"); }
  if (preInviteStatus) preInviteStatus.textContent = "A surpresa está começando...";
  preInviteAnimation.addEventListener("load", () => {
    if (!preInviteArt.classList.contains("is-animating")) return;
    preInviteFinishTimer = window.setTimeout(finishPreInvite, 4090);
  }, { once: true });
  preInviteAnimation.addEventListener("error", () => {
    preInviteStarted = false;
    preInviteArt.classList.remove("is-animating");
    if (preInviteTrigger) { preInviteTrigger.disabled = false; preInviteTrigger.removeAttribute("aria-hidden"); }
    if (preInviteStatus) preInviteStatus.textContent = "Não foi possível carregar a animação. Toque para tentar novamente.";
  }, { once: true });
  preInviteAnimation.src = "./assets/bailarina%20e%20palco%20gif.gif";
}
preInviteTrigger?.addEventListener("click", startPreInvite);
document.getElementById("admin-open")?.addEventListener("click",()=>navigate(isHost?"admin":"admin-login",{withCarriage:false}));

document.getElementById("rsvp-form")?.addEventListener("submit",async(event)=>{
  event.preventDefault();
  const form=event.currentTarget, feedback=document.getElementById("rsvp-feedback"), submit=document.getElementById("rsvp-submit"), values=new FormData(form);
  if (String(values.get("website")||"").trim()) return;
  const names=String(values.get("names")||"").trim().replace(/\s+/g," ");
  if (names.length<2 || names.length>200) { setFeedback(feedback,"Informe os nomes (de 2 a 200 caracteres)."); return; }
  if (!isConfigured) { setFeedback(feedback,"O convite ainda está sendo conectado. Tente novamente mais tarde."); return; }
  setBusy(submit,true,"Enviando com carinho..."); setFeedback(feedback,"");
  try {
    const client=await getSupabase();
    const {error}=await client.from("confirmations").insert({names,confirmation_text:"Confirmo minha presença"});
    if (error) throw error; form.reset(); navigate("thanks",{withCarriage:false});
  } catch(e) { console.error(e); setFeedback(feedback,"Não foi possível registrar agora. Tente novamente em instantes."); }
  finally { setBusy(submit,false); }
});

document.getElementById("admin-form")?.addEventListener("submit",async(event)=>{
  event.preventDefault();
  const form=event.currentTarget, feedback=document.getElementById("admin-feedback"), submit=document.getElementById("admin-submit"), values=new FormData(form);
  const username=String(values.get("username")||"").trim(), password=String(values.get("password")||"");
  if (username.toLocaleLowerCase("pt-BR")!==HOST_USERNAME.toLocaleLowerCase("pt-BR")) { setFeedback(feedback,"Usuário ou senha incorretos."); return; }
  if (!password) { setFeedback(feedback,"Informe a senha."); return; }
  if (!isConfigured) { setFeedback(feedback,"O acesso ainda não está conectado ao Supabase."); return; }
  setBusy(submit,true,"Verificando acesso..."); setFeedback(feedback,"");
  try {
    const client=await getSupabase(), {error}=await client.auth.signInWithPassword({email:HOST_AUTH_EMAIL,password});
    if (error) throw error;
    const host=await checkHostAccess(client);
    if (!host) { await client.auth.signOut(); throw new Error("Esta conta ainda não foi autorizada como anfitriã."); }
    isHost=true; form.reset(); showPage("admin"); confirmations=[]; renderGuestList(); await loadConfirmations();
  } catch(e) {
    console.error(e); setFeedback(feedback,e.message==="Invalid login credentials"?"Usuário ou senha incorretos.":(e.message||"Não foi possível entrar."));
    if (supabaseClient) { try { await supabaseClient.auth.signOut(); } catch {} }
    isHost=false; showPage("admin-login");
  } finally { setBusy(submit,false); }
});

document.getElementById("admin-logout")?.addEventListener("click",async()=>{
  const client=supabaseClient;
  if (client && realtimeChannel) await client.removeChannel(realtimeChannel);
  realtimeChannel=null; confirmations=[]; isHost=false;
  if (client) await client.auth.signOut();
  navigate("home",{withCarriage:false});
});

applyArtworkSources(); showPage("home");
// Aquece o cliente enquanto o convidado explora o convite, evitando carregar a biblioteca no envio.
if (isConfigured) getSupabase().catch((error) => console.warn("Pré-carregamento do Supabase:", error));
bootPuzzle({
  overlay:document.getElementById("puzzle-intro"), art:document.getElementById("puzzle-art"),
  maskCanvas:document.getElementById("puzzle-mask"), effectsCanvas:document.getElementById("puzzle-effects"),
  transitionOverlay, startMusic:()=>{}, playTransition, revealVideo:revealHome
});
restoreHostSession();