import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const HOST_USERNAME = "Ana";
const HOST_AUTH_EMAIL = "ana@rebeca-sophia.test";
const pages = [...document.querySelectorAll("[data-page]")];
const pageNames = new Set(pages.map((page) => page.dataset.page));
const isConfigured = Boolean(SUPABASE_URL.trim() && SUPABASE_PUBLISHABLE_KEY.trim());
const transitionOverlay = document.getElementById("magic-transition");
let supabaseClient = null, supabaseClientPromise = null, realtimeChannel = null, confirmations = [], isHost = false, transitionBusy = false;
let preInviteFinishTimer = 0, preInviteStarted = false;
const PRE_INVITE_GIF = "./assets/bailarina%20e%20palco%20gif.gif";
const PRE_INVITE_PREVIEW = "./assets/pre-invite-preview.png";
let preInviteAnimationObjectUrl = null;
let preInviteGifBytesPromise = null;

function loadPreInviteGifBytes() {
  if (!preInviteGifBytesPromise) {
    preInviteGifBytesPromise = fetch(PRE_INVITE_GIF, { cache: "force-cache" })
      .then((response) => {
        if (!response.ok) throw new Error("Não foi possível carregar a animação do pré-convite.");
        return response.arrayBuffer();
      })
      .catch((error) => {
        preInviteGifBytesPromise = null;
        throw error;
      });
  }
  return preInviteGifBytesPromise;
}

function makeSinglePlayGif(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const marker = [78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48]; // NETSCAPE2.0
  let markerIndex = -1;
  for (let i = 3; i <= bytes.length - marker.length; i += 1) {
    if (marker.every((value, offset) => bytes[i + offset] === value)) {
      markerIndex = i;
      break;
    }
  }
  if (markerIndex < 3 || bytes[markerIndex - 3] !== 0x21 || bytes[markerIndex - 2] !== 0xff || bytes[markerIndex - 1] !== 0x0b) {
    throw new Error("Não foi possível preparar a animação para tocar uma única vez.");
  }
  const start = markerIndex - 3;
  let end = markerIndex + marker.length;
  while (end < bytes.length) {
    const blockSize = bytes[end++];
    if (blockSize === 0) break;
    end += blockSize;
  }
  if (end > bytes.length || end <= start) throw new Error("A extensão de repetição do GIF está inválida.");
  const singlePlay = new Uint8Array(bytes.length - (end - start));
  singlePlay.set(bytes.subarray(0, start), 0);
  singlePlay.set(bytes.subarray(end), start);
  return singlePlay;
}
const PRE_INVITE_STATIC = "./assets/bailarina%20e%20palco%20estatico1.png";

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
function replayLayers(page, { animatePage = true } = {}) {
  if (!page) return;
  page.classList.remove("play-layers", "is-entering"); void page.offsetWidth;
  page.classList.add("play-layers");
  if (animatePage) {
    page.classList.add("is-entering");
    window.setTimeout(() => page.classList.remove("is-entering"), 1050);
  }
}
function preparePreInvitePreview() {
  const page = document.getElementById("page-pre-invite");
  const preview = document.getElementById("pre-invite-preview");
  if (!page || !preview) return;
  preview.classList.remove("is-visible");
  const firstFrame = new Image();
  firstFrame.decoding = "async";
  firstFrame.onload = () => {
    if (!page.classList.contains("is-active")) return;
    const context = preview.getContext("2d");
    if (!context) return;
    preview.width = firstFrame.naturalWidth;
    preview.height = firstFrame.naturalHeight;
    context.clearRect(0, 0, preview.width, preview.height);
    context.drawImage(firstFrame, 0, 0);
    preview.classList.add("is-visible");
    firstFrame.onload = null;
    firstFrame.onerror = null;
  };
  firstFrame.onerror = () => {
    preview.classList.remove("is-visible");
    console.warn("Não foi possível preparar o primeiro quadro do pré-convite.");
  };
  firstFrame.src = PRE_INVITE_PREVIEW;
}
function resetPreInvite() {
  const art = document.getElementById("pre-invite-art");
  const animation = document.getElementById("pre-invite-animation");
  const preview = document.getElementById("pre-invite-preview");
  const trigger = document.getElementById("pre-invite-trigger");
  const status = document.getElementById("pre-invite-status");
  clearTimeout(preInviteFinishTimer);
  preInviteStarted = false;
  if (animation) {
    animation.onload = null;
    animation.onerror = null;
    animation.removeAttribute("src");
  }
  if (preInviteAnimationObjectUrl) {
    URL.revokeObjectURL(preInviteAnimationObjectUrl);
    preInviteAnimationObjectUrl = null;
  }
  if (preview) { preview.width = 0; preview.height = 0; preview.classList.remove("is-visible"); }
  art?.classList.remove("is-animating", "is-finished");
  if (trigger) { trigger.disabled = false; trigger.removeAttribute("aria-hidden"); }
  if (status) status.textContent = "";
  preparePreInvitePreview();
}
function showPage(name, { animatePage = true } = {}) {
  if (!pageNames.has(name)) return;
  if (name === "pre-invite") resetPreInvite();
  if (name === "admin" && !isHost) name = "admin-login";
  pages.forEach((page) => {
    const active = page.dataset.page === name;
    page.hidden = !active; page.classList.toggle("is-active", active);
    page.setAttribute("aria-hidden", String(!active));
  });
  replayLayers(pages.find((page) => page.dataset.page === name), { animatePage });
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
  if (!pageNames.has(name) || (transitionBusy && !options.force)) return;
  playTransition(() => showPage(name), { withCarriage: options.withCarriage ?? true });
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
    const actions = document.createElement("div"); actions.className = "guest-actions";
    const edit = document.createElement("button"); edit.type = "button"; edit.className = "guest-action guest-edit"; edit.textContent = "Editar"; edit.setAttribute("aria-label","Editar nome de " + entry.names);
    edit.addEventListener("click", () => editGuestName(entry));
    const remove = document.createElement("button"); remove.type = "button"; remove.className = "guest-action guest-delete"; remove.textContent = "Excluir"; remove.setAttribute("aria-label","Excluir confirmação de " + entry.names);
    remove.addEventListener("click", () => deleteGuest(entry));
    actions.append(edit,remove);
    row.append(number,details,actions); list.append(row);
  });
}
async function editGuestName(entry) {
  if (!isHost || !entry?.id) return;
  const nextName = window.prompt("Editar nome(s) da confirmação:", entry.names || "");
  if (nextName === null) return;
  const names = nextName.trim().replace(/\\s+/g," ");
  if (names.length < 2 || names.length > 200) { window.alert("Informe um nome entre 2 e 200 caracteres."); return; }
  try {
    const client = await getSupabase();
    const {data,error} = await client.from("confirmations").update({names}).eq("id",entry.id).select("id,names,created_at").single();
    if (error) throw error;
    confirmations = confirmations.map(item => item.id === entry.id ? data : item);
    renderGuestList();
  } catch (error) {
    console.error(error);
    window.alert("Não foi possível editar este nome. Verifique as permissões de atualização da tabela no Supabase.");
  }
}
async function deleteGuest(entry) {
  if (!isHost || !entry?.id) return;
  if (!window.confirm("Excluir a confirmação de \"" + entry.names + "\"? Esta ação não poderá ser desfeita.")) return;
  try {
    const client = await getSupabase();
    const {error} = await client.from("confirmations").delete().eq("id",entry.id);
    if (error) throw error;
    confirmations = confirmations.filter(item => item.id !== entry.id);
    renderGuestList();
  } catch (error) {
    console.error(error);
    window.alert("Não foi possível excluir esta confirmação. Verifique as permissões de exclusão da tabela no Supabase.");
  }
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
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"confirmations"},(payload)=>{
      confirmations = confirmations.map(item => item.id === payload.new.id ? payload.new : item);
      renderGuestList();
    })
    .on("postgres_changes",{event:"DELETE",schema:"public",table:"confirmations"},(payload)=>{
      confirmations = confirmations.filter(item => item.id !== payload.old.id);
      renderGuestList();
    })
    .subscribe((status)=>{
      if (status === "SUBSCRIBED") setLiveStatus("Ao vivo",true);
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setLiveStatus("Reconectando...");
    });
  const { data,error } = await client.from("confirmations").select("id,names,created_at").order("created_at",{ascending:true});
  if (error) throw error;
  (data || []).forEach(mergeConfirmation);
}
async function restoreHostSession() {
  if (!isConfigured) return false;
  try {
    const client = await getSupabase(), {data,error} = await client.auth.getSession();
    if (error) throw error;
    if (!data.session) return false;
    const host = await checkHostAccess(client);
    if (!host) { await client.auth.signOut(); return false; }
    isHost = true;
    showPage("admin");
    confirmations=[];
    renderGuestList();
    try { await loadConfirmations(); } catch (e) { console.error(e); setLiveStatus("Falha ao conectar"); }
    return true;
  } catch (e) {
    console.warn("Não foi possível restaurar a sessão da anfitriã:",e);
    return false;
  }
}
async function initializePublicOrHostView() {
  const hostSessionRestored = await restoreHostSession();
  if (hostSessionRestored) {
    document.body.classList.remove("is-booting");
    return;
  }
  isHost = false;
  showPage("pre-invite");
  document.body.classList.remove("is-booting");
}
document.addEventListener("click",(event)=>{
  const button = event.target.closest("[data-go]"); if (button) navigate(button.dataset.go);
});

const preInviteTrigger = document.getElementById("pre-invite-trigger");
const preInviteArt = document.getElementById("pre-invite-art");
const preInviteAnimation = document.getElementById("pre-invite-animation");
const preInvitePreview = document.getElementById("pre-invite-preview");
const preInviteStatus = document.getElementById("pre-invite-status");
const preInviteMusic = document.getElementById("pre-invite-music");
let preInviteMusicStarted = false;
let preInviteMusicAttempt = null;
function startPreInviteMusic() {
  if (!preInviteMusic || preInviteMusicStarted || preInviteMusicAttempt) return;
  try {
    preInviteMusic.muted = false;
    preInviteMusic.volume = 1;
    const playback = preInviteMusic.play();
    if (playback && typeof playback.then === "function") {
      preInviteMusicAttempt = playback.then(() => {
        preInviteMusicStarted = true;
        preInviteMusicAttempt = null;
      }).catch((error) => {
        preInviteMusicAttempt = null;
        console.warn("Não foi possível iniciar a música do convite:", error);
      });
    } else {
      preInviteMusicStarted = true;
    }
  } catch (error) {
    preInviteMusicAttempt = null;
    console.warn("Não foi possível iniciar a música do convite:", error);
  }
}
function finishPreInvite() {
  if (!preInviteArt?.classList.contains("is-animating")) return;
  preInviteAnimation.onload = null;
  preInviteAnimation.onerror = null;
  preInviteAnimation.src = PRE_INVITE_STATIC;
  if (preInviteAnimationObjectUrl) {
    URL.revokeObjectURL(preInviteAnimationObjectUrl);
    preInviteAnimationObjectUrl = null;
  }
  preInvitePreview?.classList.remove("is-visible");
  preInviteArt.classList.add("is-finished");
  if (preInviteStatus) preInviteStatus.textContent = "♡";
  window.setTimeout(() => {
    // A capa entra sem cortina/fade global: somente as camadas da arte surgem.
    if (preInviteArt.classList.contains("is-finished")) showPage("home", { animatePage: false });
  }, 620);
}
async function startPreInvite() {
  if (preInviteStarted || !preInviteAnimation || !preInviteArt) return;
  preInviteStarted = true;
  startPreInviteMusic();
  preInviteArt.classList.add("is-animating");
  preInvitePreview?.classList.remove("is-visible");
  if (preInviteTrigger) { preInviteTrigger.disabled = true; preInviteTrigger.setAttribute("aria-hidden", "true"); }
  if (preInviteStatus) preInviteStatus.textContent = "A surpresa está começando...";
  try {
    const originalGif = await loadPreInviteGifBytes();
    if (!preInviteArt.classList.contains("is-animating")) return;
    const singlePlayGif = makeSinglePlayGif(originalGif);
    preInviteAnimation.onload = () => {
      preInviteAnimation.onload = null;
      if (!preInviteArt.classList.contains("is-animating")) return;
      // O GIF tem 123 quadros e 4.090 ms, sem extensão de repetição.
      preInviteFinishTimer = window.setTimeout(finishPreInvite, 4200);
    };
    preInviteAnimation.onerror = () => {
      preInviteAnimation.onerror = null;
      if (preInviteAnimationObjectUrl) URL.revokeObjectURL(preInviteAnimationObjectUrl);
      preInviteAnimationObjectUrl = null;
      preInviteStarted = false;
      preInviteArt.classList.remove("is-animating");
      preInvitePreview?.classList.add("is-visible");
      if (preInviteTrigger) { preInviteTrigger.disabled = false; preInviteTrigger.removeAttribute("aria-hidden"); }
      if (preInviteStatus) preInviteStatus.textContent = "Não foi possível carregar a animação. Aperte para tentar novamente.";
    };
    preInviteAnimationObjectUrl = URL.createObjectURL(new Blob([singlePlayGif], { type: "image/gif" }));
    preInviteAnimation.src = preInviteAnimationObjectUrl;
  } catch (error) {
    console.warn("Não foi possível preparar a animação do pré-convite:", error);
    preInviteStarted = false;
    preInviteArt.classList.remove("is-animating");
    preInvitePreview?.classList.add("is-visible");
    if (preInviteTrigger) { preInviteTrigger.disabled = false; preInviteTrigger.removeAttribute("aria-hidden"); }
    if (preInviteStatus) preInviteStatus.textContent = "Não foi possível carregar a animação. Aperte para tentar novamente.";
  }
}
// Em celulares, tenta iniciar o áudio no começo do gesto (pointer/touch),
 // e mantém o click como fallback para Safari e navegadores sem Pointer Events.
preInviteTrigger?.addEventListener("pointerdown", startPreInviteMusic, { passive: true });
preInviteTrigger?.addEventListener("touchstart", startPreInviteMusic, { passive: true });
// Pré-carrega os bytes sem instanciar um GIF animado em segundo plano.
loadPreInviteGifBytes().catch(() => {});
preInviteTrigger?.addEventListener("click", startPreInvite);
document.getElementById("admin-open")?.addEventListener("click",()=>navigate(isHost?"admin":"admin-login"));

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
    if (error) throw error; form.reset(); navigate("thanks");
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
    isHost=true; form.reset(); confirmations=[]; renderGuestList(); navigate("admin"); await loadConfirmations();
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
  navigate("home");
});

applyArtworkSources();
// Restaura a sessão antes de decidir a tela inicial: anfitriã vai ao painel;
// visitantes sempre recomeçam pelo pré-convite e, ao concluir a abertura, chegam à capa.
if (isConfigured) getSupabase().catch((error) => console.warn("Pré-carregamento do Supabase:", error));
initializePublicOrHostView();