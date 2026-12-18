const STORE_KEY = "youmi-mobile-v2";
const FREE_DELIVERY_DEFAULT = 150;
const STORE_COORDS = { lat: 33.7895, lng: -7.1597 };
const MAX_DELIVERY_KM = 12;
const stageTemplates = {
  delivery: [
    { title: "En attente de confirmation", detail: "La cuisine va valider votre commande", icon: "clock" },
    { title: "Acceptée · en préparation", detail: "Le chef prépare vos plats avec soin", icon: "utensils" },
    { title: "Prête", detail: "Votre commande attend le livreur", icon: "check" },
    { title: "En route vers vous", detail: "Le livreur a récupéré votre commande", icon: "bike" },
    { title: "Livrée, bon appétit !", detail: "On vous souhaite un bon moment Youmi", icon: "heart" }
  ],
  pickup: [
    { title: "En attente de confirmation", detail: "La cuisine va valider votre commande", icon: "clock" },
    { title: "Acceptée · en préparation", detail: "Le chef prépare vos plats avec soin", icon: "utensils" },
    { title: "Prête à retirer", detail: "Présentez-vous au comptoir Youmi", icon: "store" },
    { title: "Retirée, bon appétit !", detail: "On vous souhaite un bon moment Youmi", icon: "heart" }
  ]
};
const stagesFor = order => stageTemplates[order.mode];
const PAUSE_MESSAGE = "Les commandes sont momentanément en pause. Revenez dans quelques instants.";
const defaultData = () => ({
  addresses: [],
  addressId: null,
  favorites: [],
  cart: [],
  delivery: "delivery",
  promo: null,
  cartNote: "",
  ordersTab: "active",
  orders: [],
  ordersLoading: false,
  orderSubmitting: false,
  notifications: [],
  user: window.YoumiApi.session("client")?.user || null,
  branches: [],
  branchLoading: false,
  branchError: "",
  selectedBranchId: window.YoumiApi.getBranch(),
  afterBranch: "home",
  menuStatus: "loading",
  menuError: "",
  ordersError: "",
  settings: {},
  promoError: "",
  promoMessage: ""
});

const state = {
  ...defaultData(),
  favorites: new Set(),
  cart: [],
  view: "auth",
  category: "All",
  query: "",
  trackingId: null,
  orderCelebration: null,
  detail: null,
  panel: null,
  authMode: "login",
  authStep: "form",
  pendingUser: null,
  afterAuth: "home",
  orderPhone: "",
  phoneOverride: false,
  locating: false,
  locateError: ""
};

function hydrateCart(raw) {
  return (raw || []).map(line => {
    const product = products.find(item => item.id === (line.productId ?? line.product?.id));
    if (!product) return null;
    const sizeName = typeof line.size === "string" ? line.size : line.size?.name;
    const extraNames = (line.extras || []).map(extra => typeof extra === "string" ? extra : extra.name);
    return {
      product,
      size: product.sizes.find(size => size.name === sizeName) ?? product.sizes[0] ?? { name: "", delta: 0 },
      extras: product.extras.filter(extra => extraNames.includes(extra.name)),
      quantity: Math.max(1, Number(line.quantity) || 1)
    };
  }).filter(Boolean);
}

function loadState() {
  try {
    localStorage.removeItem("youmi-mobile-v1");
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (!saved || typeof saved !== "object") return;
    state.addresses = Array.isArray(saved.addresses) ? saved.addresses : [];
    state.addressId = saved.addressId || null;
    state.favorites = new Set(saved.favorites || []);
    state.delivery = saved.delivery === "pickup" ? "pickup" : "delivery";
    state.cartNote = typeof saved.cartNote === "string" ? saved.cartNote : "";
    state.cart = Array.isArray(saved.cart) ? saved.cart : [];
  } catch {
    state.addresses = [];
    state.cart = [];
    state.favorites = new Set();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      addresses: state.addresses,
      addressId: state.addressId,
      favorites: [...state.favorites],
      delivery: state.delivery,
      cartNote: state.cartNote,
      cart: state.cart.map(line => ({
        productId: line.product.id,
        size: line.size.name,
        extras: line.extras.map(extra => extra.name),
        quantity: line.quantity
      }))
    }));
  } catch {
    // Keep the current in-memory session usable when browser storage is unavailable.
  }
}

function resetState() {
  localStorage.removeItem(STORE_KEY);
  location.reload();
}

const formatPrice = amount => `${Number(amount || 0).toFixed(0)} MAD`;
const pad = value => String(value).padStart(2, "0");
const hhmm = ts => { const date = new Date(ts); return `${pad(date.getHours())}:${pad(date.getMinutes())}`; };
function formatDate(ts) {
  const date = new Date(ts);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return `Aujourd'hui · ${hhmm(ts)}`;
  return `${date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · ${hhmm(ts)}`;
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

const lineUnit = line => line.product.price + line.size.delta + line.extras.reduce((sum, extra) => sum + extra.price, 0);
const cartCount = () => state.cart.reduce((total, line) => total + line.quantity, 0);
const cartSubtotal = () => state.cart.reduce((total, line) => total + lineUnit(line) * line.quantity, 0);
const currentAddress = () => state.addresses.find(address => address.id === state.addressId) ?? state.addresses[0] ?? null;
const zoneOf = address => address ? (zones.find(zone => zone.id === address.zone) ?? zones[0] ?? null) : null;
function kmFromStore(address) {
  const lat = Number(address?.lat), lng = Number(address?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return Infinity;
  const rad = x => (x * Math.PI) / 180;
  const dLat = rad(lat - STORE_COORDS.lat), dLng = rad(lng - STORE_COORDS.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(STORE_COORDS.lat)) * Math.cos(rad(lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
function hasGps(address) {
  return Number.isFinite(Number(address?.lat)) && Number.isFinite(Number(address?.lng));
}
const currentPayment = () => ({ id: "cash", type: "cash", label: "Espèces à la réception" });
const isPaused = () => !!state.settings.paused;
const isConstruction = () => state.settings.opsMode === "construction";
const opsBanner = () => String(state.settings.opsMessage || "").trim();
const isSoldOut = productId => products.find(product => product.id === productId)?.available === false;
const freeDeliveryFrom = () => Number(state.settings.freeDelivery ?? FREE_DELIVERY_DEFAULT);

function deliveryFee() {
  if (!state.cart.length || state.delivery !== "delivery") return 0;
  const address = currentAddress();
  const zone = zoneOf(address);
  if (!zone) return 0;
  return cartSubtotal() >= Number(zone.freeFrom ?? freeDeliveryFrom()) ? 0 : zone.fee;
}
const cartTotal = () => Math.max(0, cartSubtotal() + deliveryFee() - Number(state.promo?.discount || 0));

function checkoutIssue() {
  if (state.menuStatus !== "loaded") return "Le menu n'est pas disponible. Réessayez après le chargement.";
  if (!state.cart.length) return "Votre panier est vide.";
  if (isConstruction()) return opsBanner() || "Youmi Food est en travaux. Revenez bientôt.";
  if (isPaused()) return PAUSE_MESSAGE;
  const soldOut = state.cart.find(line => isSoldOut(line.product.id));
  if (soldOut) return `${soldOut.product.name} n'est plus disponible : retirez-le de votre panier.`;
  if (state.delivery === "delivery") {
    const address = currentAddress();
    if (!hasGps(address)) return "Autorisez la localisation pour que le livreur vous trouve.";
    if (kmFromStore(address) > MAX_DELIVERY_KM) return "Cette position est hors zone de livraison.";
    const zone = zoneOf(address);
    if (!zone) return "Aucune zone de livraison n'est ouverte.";
    if (cartSubtotal() < zone.min) return `Commande minimum de ${zone.min} MAD pour la zone ${zone.name}.`;
  }
  return "";
}

function pushNotification(title, text) {
  state.notifications.unshift({ id: `n${Date.now()}`, title, text, time: Date.now(), read: false });
  state.notifications = state.notifications.slice(0, 30);
}
