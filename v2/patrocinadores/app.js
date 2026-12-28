import { createClient } from '/v2/supabase-client.js';
import { nombreDelClub } from '/v2/club.js';
import { getSignedPhotoUrl, getSignedPhotoUrls } from '/v2/photo-cache.js';
import { datosDelReporte, reportePdf, nombreDelReporte } from '/v2/patrocinadores/reporte.js';
import { saludDeMarca, hoyToca, marcador, ordenTablero, efectivoDelMes, especieRecibida } from '/v2/patrocinadores/tablero.js';
import { propuestaPdf, nombreDePropuesta, ultimasMetricas, ETIQUETA_METRICA } from '/v2/patrocinadores/propuesta.js';
import { ligaDeMarca } from '/v2/patrocinadores/liga.js';
import { CATEGORIAS, categoriaDe, nombreCategoria, filtraCatalogo, renglonDe, totales, accionesDe, FILTROS_COT, filtraCotizaciones, mensajeWhatsApp, avisosDeCotizaciones, esPaquete, paquetesDe, totalesDePlan, avisoDePlan } from '/v2/patrocinadores/cotizar.js';
import { audienciaAlDia, rangoAudiencia } from '/v2/patrocinadores/audiencia.js';
import { hoyMexico } from '/v2/metricas/metricas.js';
import { datosDeHoja, hojaPdf, nombreDeHoja } from '/v2/patrocinadores/propuesta-mensual.js';
import { esTannery } from '/v2/plataforma.js';
import { encodeVariant, THUMB_MAX_SIDE, THUMB_MAX_BYTES, FULL_MAX_SIDE, FULL_MAX_BYTES, UPLOAD_CACHE_CONTROL} from '/v2/image-encode.js';

const supabase = createClient(
  'https://pacnegivzgxpanphrnwp.supabase.co',
  'sb_publishable_XG-mi_NVeit5BSco9t9AaQ_pk8CU0QG',
  { auth: { persistSession: true, autoRefreshToken: true } },
);

const $ = (id) => document.getElementById(id);
const money = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
});

const RELATIONSHIPS = {
  sponsorship: 'Patrocinio',
  commercial_alliance: 'Alianza comercial',
  exchange: 'Intercambio',
  benefit_agreement: 'Convenio / beneficio',
};
const STAGES = [
  ['radar', 'En radar'],
  ['contacted', 'Contactado'],
  ['talking', 'En plática'],
  ['agreement', 'Acuerdo'],
  ['closing', 'Por cerrar'],
  ['active', 'Activo'],
  ['paused', 'Pausado'],
  ['lost', 'No se cerró'],
  ['finished', 'Finalizado'],
];
const AGREEMENT_STATUSES = { draft: 'Borrador', active: 'Activo', completed: 'Finalizado', cancelled: 'Cancelado' };
const STAGE_PROBABILITY = { radar: 10, contacted: 25, talking: 40, agreement: 60, closing: 80, active: 100, paused: 15, lost: 0, finished: 100 };
const STALE_DAYS_THRESHOLD = 21;
const ASSET_CATEGORIES = {
  uniforms: 'Uniforme',
  park: 'Complejo',
  digital: 'Redes y contenido',
  content: 'Redes y contenido',
  sports: 'Eventos y transmisiones',
  other: 'Paquetes',
};
const ASSET_AVAILABILITY = { available: 'Disponible', partial: 'Parcial', occupied: 'Ocupado' };
const MOVEMENT_TYPES = { call: 'Llamada', whatsapp: 'WhatsApp', email: 'Email', meeting: 'Reunión', note: 'Nota' };
const PAYMENT_METHODS = { transferencia: 'Transferencia', efectivo: 'Efectivo', cheque: 'Cheque', deposito: 'Depósito', otro: 'Otro' };
const RECEIVE_TYPES = { money: 'Dinero', product: 'Producto', service: 'Servicio', discount: 'Descuento', benefit: 'Beneficio', other: 'Otro' };
const GIVE_TYPES = { advertising: 'Publicidad', banner: 'Lona', social: 'Redes sociales', jersey: 'Jersey', activation: 'Activación', tanner_asset: 'Activo Tanner', other: 'Otro' };
const BENEFICIARIES = { players: 'Jugadores', families: 'Familias', coaches: 'Entrenadores', staff: 'Staff', community: 'Comunidad Tanner' };

let ctx = null;
let canWrite = false;
let sponsors = [];
let agreements = [];
let assets = [];
let agreementItems = [];
let movements = [];
let itemEvidence = [];
let payments = [];
let socialAccounts = [];
let socialMetrics = [];
let audiencia = []; // lo capturado más la lectura diaria de redes
let cashGoal = 30000;
// Vender y cotizar (h44).
let quotes = [];
let quoteCap = 10;
let isPresidency = false;
let archivedSponsors = [];
let carrito = [];
let editingQuote = null;
let quoteFilter = 'all';
let descTipo = 'pct';
// Por mes (h101): el paquete elegido y el WhatsApp del club para el pie del PDF.
let planPaquete = '';
let quoteWhatsapp = '';
let editingPaymentId = null;
let editingMetricId = null;
let evidenceTargetItemId = null;
let paymentsAgreementId = null;
let billingPlayers = [];
let fundedPlayers = [];
const PHOTO_BUCKET = 'tanneros-private';
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
let selectedSponsorId = null;
let selectedStage = 'all';
let currentView = 'assets';
let drawerView = 'brand-summary';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[char]));

function show(id) {
  ['loadingView', 'deniedView', 'view'].forEach((viewId) => {
    $(viewId)?.classList.toggle('hidden', viewId !== id);
  });
}

function message(id, text = '', type = 'error') {
  const element = $(id);
  if (!element) return;
  element.textContent = text;
  element.dataset.type = type;
  element.classList.toggle('hidden', !text);
}

async function rpc(name, params = {}) {
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw error;
  return data;
}

function friendly(error) {
  const text = String(error?.message || error || 'No pudimos completar la acción.');
  const labels = {
    'Not authorized': 'No tienes permiso para realizar esta acción.',
    'Invalid website': 'Revisa la página o el Instagram de la marca.',
    'Sponsor name required': 'Escribe el nombre de la marca.',
    'Invalid sponsor phone': 'El teléfono no tiene un formato válido.',
    'Invalid sponsor email': 'El email no tiene un formato válido.',
    'Invalid relationship type': 'Selecciona un tipo de relación válido.',
    'Invalid sponsor stage': 'Selecciona una etapa válida.',
    'Potential value cannot be negative': 'El valor potencial no puede ser negativo.',
    'Agreement end cannot precede start': 'La fecha final no puede ser anterior al inicio.',
    'Agreement value cannot be negative': 'El valor del acuerdo no puede ser negativo.',
    'Discount must be between 0 and 100': 'El descuento debe estar entre 0 y 100.',
    'Agreement item description required': 'Describe cada elemento del acuerdo.',
    'Asset name required': 'Escribe el nombre del Activo Tanner.',
    'Asset price cannot be negative': 'El precio de referencia no puede ser negativo.',
    'Movement result required': 'Escribe el resultado del movimiento.',
    'Invalid photo path': 'No pudimos validar la foto. Vuelve a intentarlo.',
    'Photo upload not found': 'La foto no terminó de subir. Vuelve a intentarlo.',
    'Asset not found': 'No encontramos ese Activo Tanner.',
    'Invalid evidence path': 'No pudimos validar la evidencia. Vuelve a intentarlo.',
    'Evidence upload not found': 'La evidencia no terminó de subir. Vuelve a intentarlo.',
    'Agreement item not found': 'No encontramos ese compromiso del acuerdo.',
    'Invalid phone number': 'El teléfono no es válido. Usa 10 dígitos, por ejemplo 477 274 6136.',
    'Mexico phone must have exactly 10 digits': 'El teléfono debe tener exactamente 10 dígitos, sin anteponer 1 ni la lada del país.',
    'US/Canada phone must have exactly 10 digits': 'El teléfono de EE.UU./Canadá debe tener exactamente 10 dígitos.',
    'Invalid Argentina phone number': 'El teléfono de Argentina no es válido.',
    'Financial configuration requires Presidencia or Contabilidad': 'Solo Presidencia o Contabilidad pueden configurar becas de patrocinio.',
    'Monthly total must be zero or greater': 'El monto mensual total no puede ser negativo.',
    'Funding mode must be fixed_amount or percentage': 'Selecciona una modalidad válida.',
    'Sponsor value must be zero or greater': 'El aporte del patrocinador no puede ser negativo.',
    'Sponsor amount cannot exceed monthly total': 'El aporte no puede ser mayor al monto mensual total.',
    'Sponsor percentage cannot exceed 100': 'El porcentaje no puede ser mayor a 100.',
    'Funding source required': 'Falta el nombre de la fuente de patrocinio.',
    'Benefit end cannot precede start': 'La fecha final no puede ser anterior al inicio.',
    'Player not found': 'No encontramos a ese Tanner.',
    'Billing profile not found': 'Ese Tanner no tiene un perfil de cobranza configurado.',
    'Sponsor benefit not found': 'No encontramos esa beca de patrocinio.',
    'Agreement not found': 'No encontramos ese acuerdo.',
    'Payment amount must be greater than zero': 'El monto del pago debe ser mayor a cero.',
    'Invalid payment method': 'Selecciona un método de pago válido.',
    'Payment not found': 'No encontramos ese pago.',
    'Only presidency can remove sponsors': 'Sólo Presidencia puede quitar una marca. Puedes archivarla.',
    'Sponsor has agreements': 'Esta marca tiene acuerdos: archívala en lugar de quitarla.',
    'Sponsor has payments': 'Esta marca tiene pagos registrados: archívala en lugar de quitarla.',
    'Sponsor not found': 'No encontramos esa marca.',
    'Quote needs a brand': 'Elige la marca o escribe su nombre.',
    'Quote needs items': 'Agrega al menos un espacio a la cotización.',
    'Quote item needs a description': 'Cada espacio necesita su nombre.',
    'Quote already accepted': 'Esa cotización ya fue aceptada y es un acuerdo.',
    'Discount needs presidency approval': 'El descuento pasa del tope: Presidencia tiene que autorizarlo primero.',
    'Only presidency can approve discounts': 'Sólo Presidencia autoriza descuentos.',
    'Quote not found': 'No encontramos esa cotización.',
    'Movement not found': 'No encontramos ese movimiento.',
    'Metric not found': 'No encontramos ese dato.',
    'Evidence not found': 'No encontramos esa evidencia.',
  };
  return labels[text] || text;
}

function normalizeRelation(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (RELATIONSHIPS[raw]) return raw;
  if (raw.includes('alianza')) return 'commercial_alliance';
  if (raw.includes('intercambio')) return 'exchange';
  if (raw.includes('convenio') || raw.includes('beneficio')) return 'benefit_agreement';
  return 'sponsorship';
}

function normalizeStage(value, status) {
  const raw = String(value || '').trim().toLowerCase();
  const direct = STAGES.find(([code]) => code === raw);
  if (direct) return direct[0];
  if (raw.includes('radar')) return 'radar';
  if (raw.includes('contact')) return 'contacted';
  if (raw.includes('plática') || raw.includes('platica') || raw.includes('negocia')) return 'talking';
  if (raw.includes('por cerrar') || raw.includes('cierre')) return 'closing';
  if (raw.includes('acuerdo')) return 'agreement';
  if (raw.includes('pausa')) return 'paused';
  if (raw.includes('no se cerr') || raw.includes('perdid')) return 'lost';
  if (raw.includes('final')) return 'finished';
  if (raw.includes('activ') || status === 'active') return 'active';
  if (status === 'lost') return 'lost';
  if (status === 'inactive' || status === 'archived') return 'finished';
  return 'radar';
}

function stageLabel(value, status) {
  const normalized = normalizeStage(value, status);
  return STAGES.find(([code]) => code === normalized)?.[1] || 'En radar';
}

function statusFromStage(stage) {
  if (stage === 'radar') return 'prospect';
  if (stage === 'active') return 'active';
  if (stage === 'lost') return 'lost';
  if (stage === 'finished') return 'inactive';
  return 'negotiation';
}

function sponsorById(id) {
  return sponsors.find((sponsor) => sponsor.id === id);
}
function agreementsForSponsor(id) {
  return agreements.filter((agreement) => agreement.sponsorId === id);
}
function itemsForAgreement(id) {
  return agreementItems.filter((item) => item.agreementId === id);
}
function assetById(id) {
  return assets.find((asset) => asset.id === id);
}
function evidenceForItem(id) {
  return itemEvidence.filter((evidence) => evidence.itemId === id);
}
function paymentsForAgreement(id) {
  return payments.filter((payment) => payment.agreementId === id);
}
function paidTotalForAgreement(id) {
  return paymentsForAgreement(id).reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
}
function toDateInput(value) {
  return value ? String(value).slice(0, 10) : '';
}
function dateToIso(value) {
  return value ? new Date(value + 'T12:00:00').toISOString() : null;
}
function dateValue(value) {
  if (!value) return null;
  const date = new Date(String(value).length === 10 ? value + 'T12:00:00' : value);
  return Number.isNaN(date.getTime()) ? null : date;
}
function shortDate(value) {
  const date = dateValue(value);
  return date ? date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) : 'Sin fecha';
}
function longDate(value) {
  const date = dateValue(value);
  return date ? date.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Sin fecha';
}
function dayDiff(value) {
  const date = dateValue(value);
  if (!date) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);
  return Math.round((date - today) / 86400000);
}
function timingLabel(value, renewal = false) {
  const days = dayDiff(value);
  if (days === null) return 'Sin seguimiento';
  if (days < 0) return renewal ? 'Renovación vencida' : 'Atrasado';
  if (days === 0) return 'Hoy';
  if (days === 1) return 'Mañana';
  return renewal ? 'Renovación en ' + days + ' días' : 'En ' + days + ' días';
}
function isOpenSponsor(sponsor) {
  return !['active', 'lost', 'finished'].includes(normalizeStage(sponsor.stage, sponsor.status));
}
function daysSince(value) {
  const date = dateValue(value);
  if (!date) return null;
  return Math.floor((Date.now() - date.getTime()) / 86400000);
}
function buildWhatsAppLink(sponsor, detail) {
  if (!sponsor?.phone) return null;
  const digits = String(sponsor.phone).replace(/\D/g, '');
  if (!digits) return null;
  const greeting = sponsor.contactName ? 'Hola ' + sponsor.contactName : 'Hola';
  const message = greeting + ', te escribo de ' + nombreDelClub(ctx) + ' para dar seguimiento: ' + (detail || 'nuestra relación de patrocinio') + '.';
  return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message);
}
function formatMxPhoneDisplay(digits) {
  const d = digits.slice(0, 10);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 10)].filter(Boolean).join(' ');
}
function mxPhoneDisplayFromStored(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+52') && digits.length === 12) return formatMxPhoneDisplay(digits.slice(2));
  if (!raw.startsWith('+') && digits.length === 10) return formatMxPhoneDisplay(digits);
  return raw;
}
function bindPhoneMask(input) {
  input.addEventListener('input', () => {
    if (input.value.trim().startsWith('+')) return;
    const digits = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = formatMxPhoneDisplay(digits);
  });
}
function toggleLostReasonField(stage) {
  const isLost = stage === 'lost';
  $('sponsorLostReasonField').classList.toggle('hidden', !isLost);
  $('sponsorLostReason').required = isLost;
}
function agreementProgress(agreementId) {
  const items = itemsForAgreement(agreementId);
  return { done: items.filter((item) => item.fulfilled).length, total: items.length };
}
function writeControls() {
  document.querySelectorAll('.write-only').forEach((element) => {
    element.classList.toggle('hidden', !canWrite);
  });
}

async function boot() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    location.href = '/';
    return;
  }
  const rows = await rpc('v2_my_context');
  if (!rows?.length) {
    $('deniedText').textContent = 'Tu cuenta no tiene una organización activa.';
    show('deniedView');
    return;
  }
  ctx = rows[0];
  const modules = await rpc('v2_my_modules', { organization_id: ctx.organization_id });
  const moduleAccess = modules.find((item) => item.module_code === 'sponsors');
  if (!moduleAccess?.enabled || !moduleAccess?.can_read) {
    $('deniedText').textContent = 'Tu rol no tiene acceso a Patrocinios.';
    show('deniedView');
    return;
  }
  canWrite = Boolean(moduleAccess.can_write);
  $('orgName').textContent = ctx.organization_name||'';
  $('roleBadge').textContent = ctx.is_owner ? 'Presidencia' : ctx.role;
  writeControls();
  nombraEntidades();
  renderBeneficiaries();
  await load();
  const vista = new URLSearchParams(location.search).get('vista');
  switchView(vista === 'cotizaciones' ? 'quotes' : vista === 'marcas' ? 'summary' : vista === 'audiencia' ? 'audience' : 'assets');
  show('view');
}

// El responsable de cada marca es una persona del club (desde l2), no un
// texto: a esa persona le llegan los recordatorios de seguimiento. Si la marca
// no tiene responsable, le llegan a Presidencia.
let clubPeople = null;
async function loadPeople() {
  if (clubPeople) return clubPeople;
  try { clubPeople = await rpc('v2_club_people', { organization_id: ctx.organization_id }) || []; }
  catch (error) { clubPeople = []; }
  const select = $('sponsorOwner');
  if (select && select.options.length <= 1) {
    clubPeople.forEach(person => {
      const option = document.createElement('option');
      option.value = person.userId;
      option.textContent = person.name + (person.role ? ' · ' + person.role : '');
      option.dataset.name = person.name;
      select.appendChild(option);
    });
  }
  return clubPeople;
}

async function load() {
  loadPeople();
  const hoyMx = hoyMexico(), rAud = rangoAudiencia(hoyMx);
  const [data, cot, serie] = await Promise.all([
    rpc('v2_sponsor_admin', { organization_id: ctx.organization_id }),
    rpc('v2_sponsor_quotes', { organization_id: ctx.organization_id }).catch(() => null),
    // Sin permiso de Métricas (o si falla) queda lo capturado a mano.
    rpc('v2_bi_serie', { organization_id: ctx.organization_id, desde: rAud.desde, hasta: hoyMx }).catch(() => null),
  ]);
  quotes = Array.isArray(cot?.quotes) ? cot.quotes : [];
  quoteCap = Number(cot?.discountCapPct ?? 10);
  isPresidency = Boolean(data?.isPresidency ?? cot?.isPresidency ?? ctx.is_owner);
  archivedSponsors = Array.isArray(data?.archivedSponsors) ? data.archivedSponsors : [];
  sponsors = (Array.isArray(data?.sponsors) ? data.sponsors : []).map((s) => ({ ...s, website: data?.sponsorWebs?.[s.id] || null }));
  agreements = Array.isArray(data?.agreements) ? data.agreements : [];
  assets = Array.isArray(data?.assets) ? data.assets : [];
  // Lo del cotizador por mes que no viene en la lista general (h101).
  const extras = new Map((Array.isArray(cot?.assetExtras) ? cot.assetExtras : []).map((e) => [e.id, e]));
  assets = assets.map((a) => extras.has(a.id) ? { ...a, paquete: extras.get(a.id).paquete || null, foto: extras.get(a.id).foto || null, piezas: extras.get(a.id).piezas || null } : a);
  quoteWhatsapp = cot?.whatsapp || '';
  agreementItems = Array.isArray(data?.agreementItems) ? data.agreementItems : [];
  movements = Array.isArray(data?.movements) ? data.movements : [];
  itemEvidence = Array.isArray(data?.itemEvidence) ? data.itemEvidence : [];
  payments = Array.isArray(data?.payments) ? data.payments : [];
  socialAccounts = Array.isArray(data?.socialAccounts) ? data.socialAccounts : [];
  socialMetrics = Array.isArray(data?.socialMetrics) ? data.socialMetrics : [];
  audiencia = audienciaAlDia(socialMetrics, serie, hoyMx);
  cashGoal = Number(data?.cashGoalMonthly) || 30000;
  render();
}

function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No pudimos leer esa foto. Prueba con JPG, PNG o WebP.')); };
    img.src = url;
  });
}
async function preparePhotoFile(file) {
  if (!file) throw new Error('Selecciona una foto.');
  if (file.type && !String(file.type).startsWith('image/')) throw new Error('Selecciona una imagen válida.');
  const img = await loadImageFile(file);
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) throw new Error('No pudimos leer el tamaño de esa foto.');
  const full = await encodeVariant(img, FULL_MAX_SIDE, .82, FULL_MAX_BYTES);
  const thumb = await encodeVariant(img, THUMB_MAX_SIDE, .75, THUMB_MAX_BYTES);
  return { full, thumb };
}
async function signedUrl(bucket, path) {
  if (!path) return null;
  return getSignedPhotoUrl(supabase, bucket || PHOTO_BUCKET, path);
}
async function signedUrls(bucket, paths) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {};
  return getSignedPhotoUrls(supabase, bucket || PHOTO_BUCKET, unique);
}

async function hydrateAssetPhotos() {
  const withPhoto = assets.filter((asset) => asset.photoPath);
  if (!withPhoto.length) return;
  const map = await signedUrls(PHOTO_BUCKET, withPhoto.map((asset) => asset.photoThumbPath || asset.photoPath));
  withPhoto.forEach((asset) => {
    const url = map[asset.photoThumbPath || asset.photoPath];
    const box = document.querySelector('[data-photo-for="' + CSS.escape(asset.id) + '"]');
    if (url && box && !box.querySelector('img')) box.innerHTML = '<img src="' + url + '" alt="">';
  });
}

async function hydrateEvidenceThumbs() {
  if (!itemEvidence.length) return;
  const map = await signedUrls(PHOTO_BUCKET, itemEvidence.map((evidence) => evidence.photoThumbPath || evidence.photoPath));
  itemEvidence.forEach((evidence) => {
    const url = map[evidence.photoThumbPath || evidence.photoPath];
    const box = document.querySelector('[data-evidence-photo="' + CSS.escape(evidence.id) + '"]');
    if (url && box && !box.querySelector('img')) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = '';
      box.prepend(img);
    }
  });
}

// Al dar de alta todavía no hay id: la foto espera y se sube al guardar.
let pendingAssetPhoto = null;
function holdAssetPhoto(file) {
  if (!file) return;
  if (file.type && !String(file.type).startsWith('image/')) { message('assetPhotoMessage', 'Selecciona una imagen válida.'); return; }
  pendingAssetPhoto = file;
  const url = URL.createObjectURL(file);
  $('assetPhotoBox').innerHTML = '<img src="' + url + '" alt="">';
  $('assetPhotoAction').textContent = 'Cambiar foto';
  message('assetPhotoMessage', 'Se sube comprimida al guardar.', 'success');
}

async function uploadAssetPhoto(file) {
  const assetId = $('assetId').value;
  if (!canWrite || !file) return false;
  if (!assetId) { holdAssetPhoto(file); return true; }
  message('assetPhotoMessage');
  $('assetPhotoMessage').textContent = 'Subiendo…';
  $('assetPhotoMessage').dataset.type = 'success';
  $('assetPhotoMessage').classList.remove('hidden');
  try {
    const prepared = await preparePhotoFile(file);
    const stamp = Date.now();
    const prefix = 'organizations/' + ctx.organization_id + '/sponsors/assets/' + assetId + '/';
    const path = prefix + 'photo-' + stamp + '.' + prepared.full.ext;
    const thumbPath = prefix + 'photo-' + stamp + '-thumb.' + prepared.thumb.ext;
    const [{ error: uploadError }, { error: thumbUploadError }] = await Promise.all([
      supabase.storage.from(PHOTO_BUCKET).upload(path, prepared.full.blob, { contentType: prepared.full.mime, cacheControl: UPLOAD_CACHE_CONTROL, upsert: false }),
      supabase.storage.from(PHOTO_BUCKET).upload(thumbPath, prepared.thumb.blob, { contentType: prepared.thumb.mime, cacheControl: UPLOAD_CACHE_CONTROL, upsert: false }),
    ]);
    if (uploadError || thumbUploadError) {
      await Promise.all([
        supabase.storage.from(PHOTO_BUCKET).remove([path]).catch(() => {}),
        supabase.storage.from(PHOTO_BUCKET).remove([thumbPath]).catch(() => {}),
      ]);
      throw uploadError || thumbUploadError;
    }
    let updated;
    try {
      updated = await rpc('v2_set_sponsor_asset_photo', { organization_id: ctx.organization_id, asset_id: assetId, photo_path: path, thumb_path: thumbPath });
    } catch (rpcError) {
      await Promise.all([
        supabase.storage.from(PHOTO_BUCKET).remove([path]).catch(() => {}),
        supabase.storage.from(PHOTO_BUCKET).remove([thumbPath]).catch(() => {}),
      ]);
      throw rpcError;
    }
    const previous = assetById(assetId);
    const oldPath = previous?.photoPath;
    const oldThumbPath = previous?.photoThumbPath;
    if (oldPath && oldPath !== path && oldPath.startsWith(prefix)) {
      await supabase.storage.from(PHOTO_BUCKET).remove([oldPath]);
    }
    if (oldThumbPath && oldThumbPath !== thumbPath && oldThumbPath.startsWith(prefix)) {
      await supabase.storage.from(PHOTO_BUCKET).remove([oldThumbPath]);
    }
    await load();
    const url = await signedUrl(updated.photoBucket, updated.photoPath);
    if (url) $('assetPhotoBox').innerHTML = '<img src="' + url + '" alt="">';
    message('assetPhotoMessage', 'Foto actualizada.', 'success');
    return true;
  } catch (error) {
    message('assetPhotoMessage', friendly(error));
    return false;
  }
}

async function uploadItemEvidence(file) {
  const itemId = evidenceTargetItemId;
  evidenceTargetItemId = null;
  if (!canWrite || !itemId || !file) return;
  const item = agreementItems.find((candidate) => candidate.id === itemId);
  if (!item) return;
  try {
    const prepared = await preparePhotoFile(file);
    const stamp = Date.now();
    const prefix = 'organizations/' + ctx.organization_id + '/sponsors/agreements/' + item.agreementId + '/items/' + itemId + '/';
    const path = prefix + 'evidence-' + stamp + '.' + prepared.full.ext;
    const thumbPath = prefix + 'evidence-' + stamp + '-thumb.' + prepared.thumb.ext;
    const [{ error: uploadError }, { error: thumbUploadError }] = await Promise.all([
      supabase.storage.from(PHOTO_BUCKET).upload(path, prepared.full.blob, { contentType: prepared.full.mime, cacheControl: UPLOAD_CACHE_CONTROL, upsert: false }),
      supabase.storage.from(PHOTO_BUCKET).upload(thumbPath, prepared.thumb.blob, { contentType: prepared.thumb.mime, cacheControl: UPLOAD_CACHE_CONTROL, upsert: false }),
    ]);
    if (uploadError || thumbUploadError) {
      await Promise.all([
        supabase.storage.from(PHOTO_BUCKET).remove([path]).catch(() => {}),
        supabase.storage.from(PHOTO_BUCKET).remove([thumbPath]).catch(() => {}),
      ]);
      throw uploadError || thumbUploadError;
    }
    try {
      await rpc('v2_add_sponsor_item_evidence', { organization_id: ctx.organization_id, item_id: itemId, photo_path: path, note: null, thumb_path: thumbPath });
    } catch (rpcError) {
      await Promise.all([
        supabase.storage.from(PHOTO_BUCKET).remove([path]).catch(() => {}),
        supabase.storage.from(PHOTO_BUCKET).remove([thumbPath]).catch(() => {}),
      ]);
      throw rpcError;
    }
    await load();
  } catch (error) {
    await tosAlert({ kicker: 'PATROCINIOS', title: 'No se pudo guardar', message: friendly(error) });
  }
}

async function deleteEvidence(evidenceId, bucket, path) {
  if (!canWrite || !evidenceId) return;
  const ok = await tosConfirm({ kicker: 'PATROCINIOS', title: '¿Eliminar esta evidencia?',
    message: 'El archivo se borra y no se puede recuperar.', confirmText: 'Sí, eliminar', danger: true });
  if (!ok) return;
  try {
    await rpc('v2_delete_sponsor_item_evidence', { organization_id: ctx.organization_id, evidence_id: evidenceId });
    if (bucket && path) await supabase.storage.from(bucket).remove([path]);
    await load();
  } catch (error) {
    await tosAlert({ kicker: 'PATROCINIOS', title: 'No se pudo eliminar', message: friendly(error) });
  }
}

function render() {
  renderSummary();
  renderRoute();
  renderAudience();
  renderUniform();
  renderAssets();
  renderQuotes();
  renderCart();
  if (selectedSponsorId && !$('brandDrawer').classList.contains('hidden')) renderBrandDrawer();
  writeControls();
}

const hoyIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// "Pagado completo" en vez de un paso de cobro vencido (08/12/2026, Don Trapo).
function cobroCubiertoDe(sponsor) {
  return Boolean(sponsor?.nextAction) && saludDeMarca(sponsor, { agreements, items: agreementItems, payments, hoy: hoyIso(), etapa: normalizeStage(sponsor.stage, sponsor.status) }).cobroCubierto;
}
const PAGADO_COMPLETO = 'Pagado completo';
function saludes() {
  const hoy = hoyIso();
  return sponsors.map((sponsor) => saludDeMarca(sponsor, { agreements, items: agreementItems, payments, hoy, etapa: normalizeStage(sponsor.stage, sponsor.status) }));
}
let verTodoHoy = false;
const HOY_VISIBLES = 6;
const ACCION_TEXTO = { seguimiento: 'Registrar avance', pagos: 'Registrar pago', acuerdo: 'Ver acuerdo', compromisos: 'Palomear', editar: 'Definir paso', cotizacion: 'Ver cotización' };

// Desde "Hoy toca", cada aviso lleva directo a donde se resuelve.
function resolverAviso(sponsorId, accion) {
  if (accion === 'cotizacion') { quoteFilter = 'all'; switchView('quotes'); renderQuotes(); return; }
  if (accion === 'editar' && canWrite) { openSponsorForm(sponsorById(sponsorId)); return; }
  openBrand(sponsorId);
  if (accion === 'pagos') {
    const conValor = agreementsForSponsor(sponsorId).filter((a) => a.status !== 'cancelled')
      .sort((a, b) => (b.status === 'active') - (a.status === 'active') || Number(b.monetaryValue || 0) - Number(a.monetaryValue || 0))[0];
    switchDrawerView('brand-agreement');
    if (conValor && canWrite) openPaymentsModal(conValor.id);
  } else if (accion === 'acuerdo') switchDrawerView('brand-agreement');
  else if (accion === 'compromisos') { switchDrawerView('brand-summary'); $('brandExchangeSummary').scrollIntoView({ block: 'start' }); }
  else if (accion === 'seguimiento') { switchDrawerView('brand-followup'); if (canWrite) openMovementForm(); }
}

function barra(etiqueta, c) {
  const pct = c.total ? Math.round(c.hechos / c.total * 100) : 0;
  return '<span class="pt-barra"><span class="pt-barra-txt"><span>' + esc(etiqueta) + '</span><b>' + (c.total ? c.hechos + ' de ' + c.total : '—') + '</b></span>' +
    '<span class="pt-barra-fondo"><i style="width:' + pct + '%"></i></span></span>';
}

function renderSummary() {
  const salud = saludes();
  const m = marcador(salud);
  const abiertas = sponsors.filter(isOpenSponsor).length;
  $('ptMarcasSub').textContent = '· ' + m.marcas + ' con nosotros' + (abiertas ? ', ' + abiertas + ' en plática' : '');
  const ef = efectivoDelMes(payments, hoyIso(), cashGoal), es = especieRecibida(agreementItems, agreements);
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  $('ptMetaTitulo').textContent = 'Efectivo de ' + MESES[Number(ef.mes.slice(5, 7)) - 1];
  $('ptEfectivo').textContent = money.format(ef.cobrado);
  $('ptEfectivoSub').textContent = ef.falta ? 'meta ' + money.format(ef.meta) + ' · faltan ' + money.format(ef.falta) : 'meta ' + money.format(ef.meta) + ' cumplida';
  $('ptMetaBarra').style.width = ef.pct + '%';
  document.querySelector('.pt-meta')?.classList.toggle('ok', !ef.falta);
  $('ptEspecie').textContent = es.recibidos + ' de ' + es.total;
  $('ptEspecieSub').textContent = (es.valor ? 'valor estimado ' + money.format(es.valor) + ' · ' : '') + 'no cuenta para la meta';
  $('ptPorCobrar').textContent = money.format(m.porCobrar);
  $('ptCobradoSub').textContent = 'cobrado ' + money.format(m.cobrado);
  $('ptDebemos').textContent = m.debemos;
  document.querySelector('.pt-cobrar')?.classList.toggle('ok', m.porCobrar === 0);
  document.querySelector('.pt-debemos')?.classList.toggle('ok', m.debemos === 0);

  // Las cotizaciones por seguir van arriba de lo demás de su mismo nivel.
  const NIV = { alta: 0, media: 1, baja: 2 };
  const lista = [...avisosDeCotizaciones(quotes, hoyIso(), { esPresidencia: isPresidency }), ...hoyToca(salud)]
    .sort((a, b) => NIV[a.nivel] - NIV[b.nivel]);
  const visibles = verTodoHoy ? lista : lista.slice(0, HOY_VISIBLES);
  $('nextCount').textContent = lista.length;
  $('nextEmpty').classList.toggle('hidden', lista.length > 0);
  $('ptVerTodo').classList.toggle('hidden', lista.length <= HOY_VISIBLES);
  $('ptVerTodo').textContent = verTodoHoy ? 'Ver menos' : 'Ver los ' + lista.length;
  $('nextList').innerHTML = visibles.map((a) => {
    const sponsor = sponsorById(a.marcaId);
    const wa = a.accion === 'seguimiento' || a.accion === 'pagos' ? buildWhatsAppLink(sponsor, a.texto.split(' · ')[0]) : null;
    return '<div class="pt-aviso nivel-' + esc(a.nivel) + '">' +
      '<button class="pt-aviso-main" data-sponsor-id="' + esc(a.marcaId) + '" data-accion="' + esc(a.accion) + '" type="button">' +
        '<span class="pt-aviso-punto"></span>' +
        '<span class="pt-aviso-txt"><strong>' + esc(a.marca) + '</strong><span>' + esc(a.texto) + '</span></span>' +
        '<span class="pt-aviso-ir">' + esc(ACCION_TEXTO[a.accion] || 'Abrir') + '</span>' +
      '</button>' +
      (wa ? '<a class="next-wa-btn" href="' + esc(wa) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
    '</div>';
  }).join('');
  $('nextList').querySelectorAll('[data-accion]').forEach((b) => b.addEventListener('click', () => resolverAviso(b.dataset.sponsorId, b.dataset.accion)));

  const tablero = ordenTablero(salud);
  $('activeEmpty').classList.toggle('hidden', tablero.length > 0);
  $('ptTablero').innerHTML = tablero.map((h) => {
    const sponsor = sponsorById(h.id);
    const alta = h.avisos.find((a) => a.nivel === 'alta');
    // Sólo a las marcas con nosotros se les cobra; a las demás, su propuesta.
    const sinAcuerdo = !h.valor && !h.recibimos.total && !h.damos.total;
    const dineroTxt = sinAcuerdo ? 'Sin acuerdo todavía'
      : !h.conNosotros ? (h.valor ? 'Propuesta de ' + money.format(h.valor) : 'Propuesta de intercambio')
      : h.valor ? (h.porCobrar ? 'Falta cobrar ' + money.format(h.porCobrar) + ' de ' + money.format(h.valor) : 'Cobrado completo · ' + money.format(h.valor))
      : 'Intercambio en especie';
    const paso = h.cobroCubierto ? PAGADO_COMPLETO : sponsor?.nextAction ? sponsor.nextAction + (sponsor.nextActionAt ? ' · ' + timingLabel(sponsor.nextActionAt) : '') : (h.conNosotros ? '' : 'Sin siguiente paso');
    return '<button class="pt-marca' + (alta ? ' urge' : '') + '" data-sponsor-id="' + esc(h.id) + '" type="button">' +
      '<span class="pt-marca-top"><span class="brand-monogram small-monogram">' + esc(String(h.nombre || 'T').charAt(0).toUpperCase()) + '</span>' +
        '<span class="pt-marca-nombre"><strong>' + esc(h.nombre) + '</strong><small>' + esc(RELATIONSHIPS[normalizeRelation(sponsor?.relationshipType)] || '') + '</small></span>' +
        '<span class="stage-chip stage-' + esc(h.etapa) + '">' + esc(stageLabel(h.etapa)) + '</span></span>' +
      barra('Nos dan', h.recibimos) + barra('Les damos', h.damos) +
      '<span class="pt-marca-dinero' + (h.porCobrar ? ' falta' : '') + (sinAcuerdo || !h.conNosotros ? ' neutro' : '') + '">' + esc(dineroTxt) + '</span>' +
      (h.finActivo ? '<span class="pt-marca-meta">Vigente hasta ' + esc(shortDate(h.finActivo)) + '</span>' : '') +
      (paso ? '<span class="pt-marca-meta' + (alta?.tipo === 'atrasado' ? ' atrasado' : '') + '">Sigue: ' + esc(paso) + '</span>' : '') +
      (h.avisos.length ? '<span class="pt-marca-avisos">' + h.avisos.length + ' ' + (h.avisos.length === 1 ? 'pendiente' : 'pendientes') + '</span>' : '<span class="pt-marca-avisos ok">Al día</span>') +
    '</button>';
  }).join('');
  bindSponsorOpeners($('ptTablero'));
}

function renderRoute() {
  // Sólo las etapas que tienen marcas (y la elegida): diez botones vacíos estorban.
  const stageOptions = [['all', 'Todas'], ...STAGES.filter(([code]) => code === selectedStage || sponsors.some((sponsor) => normalizeStage(sponsor.stage, sponsor.status) === code))];
  $('stageRail').innerHTML = stageOptions.map(([code, label]) => {
    const count = code === 'all' ? sponsors.length : sponsors.filter((sponsor) => normalizeStage(sponsor.stage, sponsor.status) === code).length;
    return '<button class="' + (selectedStage === code ? 'active' : '') + '" data-stage="' + code + '" type="button"><span>' + esc(label) + '</span><b>' + count + '</b></button>';
  }).join('');
  $('stageRail').querySelectorAll('[data-stage]').forEach((button) => {
    button.addEventListener('click', () => {
      selectedStage = button.dataset.stage;
      renderRoute();
    });
  });
  const term = $('brandSearch').value.trim().toLowerCase();
  const filtered = (selectedStage === 'all' ? sponsors : sponsors.filter((sponsor) => normalizeStage(sponsor.stage, sponsor.status) === selectedStage))
    .filter((sponsor) => !term || [sponsor.name, sponsor.contactName, sponsor.email, RELATIONSHIPS[normalizeRelation(sponsor.relationshipType)]]
      .some((value) => String(value || '').toLowerCase().includes(term)));
  $('routeResultCount').textContent = filtered.length + ' marca' + (filtered.length === 1 ? '' : 's');
  $('routeEmpty').classList.toggle('hidden', filtered.length > 0);
  $('routeList').innerHTML = filtered.map(brandCard).join('');
  bindSponsorOpeners($('routeList'));
  $('archivedBox').classList.toggle('hidden', !archivedSponsors.length);
  $('archivedCount').textContent = archivedSponsors.length;
  $('archivedList').innerHTML = archivedSponsors.map((x) => '<div class="pt-archivada"><span><b>' + esc(x.name) + '</b><small>archivada ' + esc(shortDate(x.archivedAt)) + '</small></span>' +
    (canWrite ? '<button type="button" class="secondary mini" data-recupera="' + esc(x.id) + '">Recuperar</button>' : '') + '</div>').join('');
}

function brandCard(sponsor) {
  const stage = normalizeStage(sponsor.stage, sponsor.status);
  const relation = normalizeRelation(sponsor.relationshipType);
  const cubierto = cobroCubiertoDe(sponsor);
  const next = cubierto ? PAGADO_COMPLETO : sponsor.nextAction && sponsor.nextActionAt ? sponsor.nextAction + ' · ' + timingLabel(sponsor.nextActionAt) : 'Sin seguimiento';
  const staleDays = isOpenSponsor(sponsor) ? daysSince(sponsor.stageChangedAt) : null;
  const staleBadge = (staleDays !== null && staleDays >= STALE_DAYS_THRESHOLD) ? '<span class="stage-stale">' + staleDays + ' días sin avanzar</span>' : '';
  return '<button class="brand-card" data-sponsor-id="' + esc(sponsor.id) + '" type="button">' +
    '<span class="brand-card-top">' +
      '<span class="brand-monogram">' + esc(String(sponsor.name || 'T').charAt(0).toUpperCase()) + '</span>' +
      '<span class="brand-card-title"><strong>' + esc(sponsor.name || 'Marca') + '</strong><small>' + esc(RELATIONSHIPS[relation]) + '</small></span>' +
      '<span class="stage-cell"><span class="stage-chip stage-' + esc(stage) + '">' + esc(stageLabel(stage)) + '</span>' + staleBadge + '</span>' +
    '</span>' +
    '<span class="brand-card-next"><small>Próximo movimiento</small><strong class="' + (next === 'Sin seguimiento' ? 'missing' : cubierto ? 'pagado' : '') + '">' + esc(next) + '</strong></span>' +
    '<span class="brand-card-foot"><span>' + (sponsor.contactName ? esc(sponsor.contactName) : 'Sin contacto') + '</span><b>' + (sponsor.potentialValue != null ? money.format(Number(sponsor.potentialValue)) : '—') + '</b></span>' +
  '</button>';
}

// Activos (25/10/2026): por entidad y familia, con filtros; lo interno (precio
// sin aprobar, notas) sólo se ve aquí, nunca en lo que recibe la marca.
// TC es el club y TCP su complejo (Park). El nombre sale del club, nunca fijo.
const ENTIDADES = { TC: 'Club', TCP: 'Complejo deportivo', AMBOS: 'Club + complejo' };
function nombraEntidades() {
  const club = nombreDelClub(ctx);
  ENTIDADES.TC = club; ENTIDADES.TCP = /city/i.test(club) ? club.replace(/\s*(FC|F\.C\.)\s*$/i, '') + ' Park' : 'Complejo deportivo';
  ENTIDADES.AMBOS = 'Club + complejo';
  ['assetEntity', 'metricEntity'].forEach((id) => $(id)?.querySelectorAll('option').forEach((o) => { if (ENTIDADES[o.value]) o.textContent = ENTIDADES[o.value]; }));
}
const PRECIO_ESTADO = { por_cotizar: 'Por cotizar', propuesta: 'Propuesta', aprobado: 'Aprobado' };
let assetFilter = 'all';
function precioInterno(a) {
  if (a.price == null || a.price === '') return PRECIO_ESTADO[a.priceStatus] || 'Por cotizar';
  return money.format(Number(a.price)) + (a.unit === 'por mes' ? '/mes' : a.unit ? (/^por /.test(a.unit) ? ' ' : ' por ') + a.unit : '') + (a.priceStatus === 'aprobado' ? '' : ' · ' + (PRECIO_ESTADO[a.priceStatus] || '').toLowerCase());
}
/* VENDER (25/10/2026). Presidencia: "súper ultra mega sencillo para que
   cotice, para que vea, para que suba fotos, para vender". Cinco categorías
   con foto y precio; "+ Agregar" llena el carrito y "Cotizar" arma la
   cotización. El uniforme es una categoría más, con su mapa arriba. */
const enCarrito = (id) => carrito.some((l) => l.assetId === id);
function tarjetaDeActivo(asset) {
  const ocupado = asset.availability === 'occupied', dentro = enCarrito(asset.id);
  const sub = [asset.family, asset.channel].filter(Boolean).join(' · ') || nombreCategoria(categoriaDe(asset));
  const foto = asset.photoPath ? '<span class="pt-prod-img" data-photo-for="' + esc(asset.id) + '"></span>'
    : '<span class="pt-prod-sinfoto">' + (canWrite ? '+ Foto' : 'Sin foto') + '</span>';
  return '<article class="pt-prod' + (ocupado ? ' ocupado' : '') + (dentro ? ' en-carrito' : '') + '" data-asset-id="' + esc(asset.id) + '">' +
    '<button class="pt-prod-foto" type="button" data-abrir-activo="' + esc(asset.id) + '" aria-label="' + esc((canWrite ? 'Editar ' : 'Ver ') + asset.name) + '">' + foto + '</button>' +
    '<div class="pt-prod-cuerpo">' +
      '<small class="pt-prod-sub">' + esc(sub) + '</small>' +
      '<strong class="pt-prod-nom">' + esc(asset.name) + '</strong>' +
      '<span class="pt-prod-precio">' + esc(precioInterno(asset)) + '</span>' +
      '<span class="pt-prod-pie"><i class="availability ' + esc(asset.availability || 'available') + '">' + esc(ASSET_AVAILABILITY[asset.availability] || 'Disponible') + '</i>' +
        (ocupado && !dentro ? '<button type="button" class="pt-agregar" disabled>Ocupado</button>'
          : '<button type="button" class="pt-agregar' + (dentro ? ' dentro' : '') + '" data-carrito="' + esc(asset.id) + '">' + (dentro ? 'Agregado' : '+ Agregar') + '</button>') +
      '</span>' +
    '</div>' +
  '</article>';
}
function renderAssets() {
  const q = $('assetSearch')?.value || '';
  const cuenta = (k) => filtraCatalogo(assets, { categoria: k, q }).length;
  $('assetFilters').innerHTML = [{ k: 'all', t: 'Todo' }, ...CATEGORIAS].map(({ k, t }) =>
    '<button type="button" data-filtro="' + k + '" aria-pressed="' + (assetFilter === k) + '">' + esc(t) + ' <b>' + cuenta(k) + '</b></button>').join('');
  const lista = filtraCatalogo(assets, { categoria: assetFilter, q });
  $('assetEmpty').classList.toggle('hidden', assets.length > 0);
  $('uniformBlock').classList.toggle('hidden', assetFilter !== 'uniforms' || priceListOpen);
  const grupos = assetFilter === 'all' ? CATEGORIAS.map((c) => [c.t, lista.filter((a) => categoriaDe(a) === c.k)]).filter(([, l]) => l.length) : [[null, lista]];
  $('assetList').innerHTML = grupos.map(([titulo, l]) => (titulo ? '<h3 class="pt-grupo">' + esc(titulo) + ' <span>' + l.length + '</span></h3>' : '') +
    '<div class="pt-prod-grid">' + l.map(tarjetaDeActivo).join('') + '</div>').join('') +
    (assets.length && !lista.length ? '<p class="muted pt-sin-res">Nada con esa búsqueda.</p>' : '');
  hydrateAssetPhotos();
  renderPriceList();
}
function toggleCarrito(assetId) {
  const a = assetById(assetId); if (!a) return;
  if (enCarrito(assetId)) carrito = carrito.filter((l) => l.assetId !== assetId);
  else carrito.push(renglonDe(a));
  renderAssets(); renderCart();
}
function renderCart() {
  const bar = $('cartBar'); if (!bar) return;
  const visible = currentView === 'assets' && carrito.length > 0 && canWrite;
  bar.classList.toggle('hidden', !visible);
  document.body.classList.toggle('pt-con-carrito', visible);
  if (!visible) return;
  const t = totales(carrito, {}, quoteCap);
  $('cartCount').textContent = (editingQuote ? editingQuote.folio + ' · ' : '') + carrito.length + ' ' + (carrito.length === 1 ? 'espacio' : 'espacios');
  $('cartTotal').textContent = money.format(t.subtotal) + (carrito.some((l) => l.sinPrecio && !l.unitPrice) ? ' + por cotizar' : '');
  $('cartQuote').textContent = editingQuote ? 'Seguir con la cotización' : 'Cotizar';
}

/* La cotización: marca, cantidades, descuento con tope y vigencia. El tope
   lo cuida también el servidor (h44). Cambiar precios del catálogo sólo lo
   hace Presidencia; lo que no tiene precio se escribe aquí. */
const masDias = (d) => { const f = new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + d * 86400000); return f.toISOString().slice(0, 10); };
const paqueteDe = (id) => { const a = assetById(id); return esPaquete(a) ? a : null; };
// Pone el paquete hasta arriba del carrito (sólo uno) y acomoda los meses.
function eligePaquete(id) {
  carrito = carrito.filter((l) => !paqueteDe(l.assetId));
  planPaquete = paqueteDe(id) ? id : '';
  const p = paqueteDe(planPaquete);
  if (p) {
    carrito.unshift(renglonDe(p));
    const m = Number($('quoteMonths').value) || 12;
    $('quoteMonths').value = Math.min(Math.max(m, Number(p.paquete.min)), Number(p.paquete.max));
  }
}
function pintaPaquetes() {
  const paqs = paquetesDe(assets);
  $('quotePlan').classList.toggle('hidden', !paqs.length && !editingQuote?.months);
  $('quotePackages').innerHTML = paqs.map((p) => '<button type="button" role="radio" class="pt-cot-paq" data-paquete="' + esc(p.id) + '" aria-checked="' + (planPaquete === p.id) + '">' +
      '<b>' + esc(p.name) + '</b><small>' + esc(p.description || (money.format(Number(p.price || 0)) + '/mes')) + '</small></button>').join('') +
    (paqs.length ? '<button type="button" role="radio" class="pt-cot-paq sin" data-paquete="" aria-checked="' + (!planPaquete) + '"><b>Sin paquete</b><small>Sólo los espacios que elijas</small></button>' : '');
}
function openQuoteForm() {
  if (!canWrite) return;
  const paqs = paquetesDe(assets);
  if (!carrito.length && !paqs.length) { switchView('assets'); return; }
  const q = editingQuote;
  // Meses e IVA: lo guardado, o lo del diseño para una nueva (12 meses, IVA).
  $('quoteMonths').value = q ? (q.months || '') : (paqs.length ? 12 : '');
  $('quoteIva').checked = q ? Number(q.ivaPct) > 0 : paqs.length > 0;
  $('quoteContact').value = q?.contactName || '';
  const enCarritoPaq = carrito.find((l) => paqueteDe(l.assetId));
  planPaquete = q ? (q.packageAssetId && paqueteDe(q.packageAssetId) ? q.packageAssetId : '') : enCarritoPaq ? enCarritoPaq.assetId : '';
  if (!q && !planPaquete && !carrito.length && paqs.length) eligePaquete((paqs.find((p) => p.paquete.clave === 'oficial') || paqs[0]).id);
  pintaPaquetes();
  $('quoteTitle').textContent = q ? (vencidaHoy(q) ? 'Renovar ' : 'Editar ') + q.folio : 'Nueva cotización';
  $('quoteSub').textContent = q && q.status === 'sent' ? 'Al guardar regresa a borrador hasta que la vuelvas a enviar.' : '';
  const vivas = sponsors.filter((x) => !['lost', 'finished'].includes(normalizeStage(x.stage, x.status)));
  $('quoteSponsor').innerHTML = '<option value="">Elige la marca…</option>' + vivas.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') +
    '<option value="__nueva">+ Marca nueva…</option>';
  $('quoteSponsor').value = q?.sponsorId && sponsorById(q.sponsorId) ? q.sponsorId : q?.prospectName ? '__nueva' : (selectedSponsorId && sponsorById(selectedSponsorId) ? selectedSponsorId : '');
  $('quoteProspect').value = q?.sponsorId ? '' : q?.prospectName || '';
  $('quoteProspectField').classList.toggle('hidden', $('quoteSponsor').value !== '__nueva');
  descTipo = q?.discountType || 'pct';
  $('quoteDiscount').value = q?.discountValue ?? '';
  $('quoteValid').value = q?.validUntil || masDias(paqs.length ? 15 : 30);
  $('quoteNotes').value = q?.notes || '';
  message('quoteMessage');
  pintaLineas();
  openModal('quoteModal');
}
function pintaLineas() {
  $('quoteLines').innerHTML = carrito.map((l, i) => {
    const editable = isPresidency || l.sinPrecio;
    const porMes = Number($('quoteMonths').value) > 0;
    return '<div class="pt-cot-linea" data-linea="' + i + '">' +
      '<span class="pt-cot-nom"><b>' + esc(l.description) + '</b>' + (l.unit ? '<small>' + esc(/^por /.test(l.unit) ? l.unit : 'por ' + l.unit) + '</small>' : '') + '</span>' +
      '<label class="pt-cot-q"><span class="sr-only">Cantidad</span><input type="number" min="1" step="1" inputmode="numeric" value="' + esc(l.quantity) + '" data-campo="quantity"></label>' +
      (editable ? '<label class="pt-cot-p"><span class="sr-only">Precio</span><input type="number" min="0" step="50" inputmode="decimal" value="' + (l.unitPrice || '') + '" placeholder="' + (porMes ? 'Incluido' : 'Precio') + '" data-campo="unitPrice"></label>'
        : '<span class="pt-cot-p">' + (porMes && !Number(l.unitPrice) ? 'Incluido' : money.format(l.unitPrice)) + '</span>') +
      '<b class="pt-cot-imp">' + money.format(l.unitPrice * l.quantity) + '</b>' +
      '<button type="button" class="pt-cot-quita" data-quita="' + i + '" aria-label="Quitar ' + esc(l.description) + '">&times;</button>' +
    '</div>';
  }).join('');
  document.querySelectorAll('.pt-seg [data-desc]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.desc === descTipo)));
  recalcula();
}
function planActual() {
  return totalesDePlan(carrito, { tipo: $('quoteDiscount').value ? descTipo : null, valor: $('quoteDiscount').value,
    meses: $('quoteMonths').value, ivaPct: $('quoteIva').checked ? 16 : 0, paqueteId: planPaquete || null }, quoteCap);
}
function recalcula() {
  const t = planActual();
  const fila = (k, v, cls = '') => '<span' + (cls ? ' class="' + cls + '"' : '') + '>' + k + ' <b>' + v + '</b></span>';
  $('quoteTotals').innerHTML = (planPaquete ? fila('Base', money.format(t.base)) + fila('Activos extra', money.format(t.extras)) : fila('Subtotal', money.format(t.subtotal))) +
    (t.descuento ? fila('Descuento', '-' + money.format(t.descuento) + ' (' + t.pct + '%)', 'pt-cot-menos') : '') +
    (t.iva ? fila('IVA 16%', money.format(t.iva)) : '') +
    (t.meses ? fila('Total mensual', money.format(t.mensual), 'pt-cot-total-final') + fila('Total contrato · ' + t.meses + (t.meses === 1 ? ' mes' : ' meses'), money.format(t.contrato), 'pt-cot-contrato')
      : fila('Total', money.format(t.contrato), 'pt-cot-total-final'));
  const aviso = avisoDePlan(paqueteDe(planPaquete), $('quoteMonths').value, t.base);
  $('quotePlanWarn').textContent = aviso.texto;
  $('quotePlanWarn').classList.toggle('hidden', !aviso.texto);
  const w = $('quoteWarn');
  w.classList.toggle('hidden', !t.pideAutorizacion);
  w.textContent = !t.pideAutorizacion ? '' : isPresidency
    ? 'Pasa del tope de ' + quoteCap + '%: como Presidencia, queda autorizada al guardar.'
    : 'Pasa del tope de ' + quoteCap + '% (es ' + t.pct + '%). Se guarda y Presidencia tiene que autorizarla antes de enviarla.';
  w.classList.toggle('presidencia', isPresidency);
  carrito.forEach((l, i) => { const imp = document.querySelector('[data-linea="' + i + '"] .pt-cot-imp'); if (imp) imp.textContent = t.meses && !(l.unitPrice * l.quantity) ? 'Incluido' : money.format(l.unitPrice * l.quantity); });
}
async function saveQuote(event) {
  event.preventDefault(); message('quoteMessage');
  const sel = $('quoteSponsor').value, nueva = sel === '__nueva';
  if (!sel) { message('quoteMessage', 'Elige la marca.'); return; }
  if (nueva && $('quoteProspect').value.trim().length < 2) { message('quoteMessage', 'Escribe el nombre de la marca nueva.'); return; }
  if (!carrito.length) { message('quoteMessage', 'Elige el paquete o agrega al menos un espacio.'); return; }
  const meses = Number($('quoteMonths').value) || null;
  // Por mes, un precio en 0 es "Incluido"; de pago único, todo lleva precio.
  const sinPrecio = meses ? [] : carrito.filter((l) => !(Number(l.unitPrice) > 0));
  if (sinPrecio.length) { message('quoteMessage', 'Ponle precio a: ' + sinPrecio.map((l) => l.description).join(', ') + '.'); return; }
  if (!(planActual().subtotal > 0)) { message('quoteMessage', 'La cotización necesita al menos un precio.'); return; }
  if (meses && (meses < 1 || meses > 36)) { message('quoteMessage', 'Los meses van de 1 a 36.'); return; }
  const aviso = avisoDePlan(paqueteDe(planPaquete), meses, planActual().base);
  if (aviso.bloquea) { message('quoteMessage', aviso.texto); return; }
  const b = $('saveQuote'); b.disabled = true; b.textContent = 'Guardando…';
  try {
    const q = await rpc('v2_save_sponsor_quote', { organization_id: ctx.organization_id, quote_id: editingQuote?.id || null,
      sponsor_id: nueva ? null : sel, prospect_name: nueva ? $('quoteProspect').value.trim() : null,
      discount_type: $('quoteDiscount').value ? descTipo : null, discount_value: $('quoteDiscount').value ? Number($('quoteDiscount').value) : null,
      notes: $('quoteNotes').value.trim() || null, valid_until: $('quoteValid').value || null,
      items: carrito.map((l) => ({ assetId: l.assetId || null, description: l.description, unitPrice: Number(l.unitPrice), quantity: Number(l.quantity), unit: l.unit || null })),
      plan: { months: meses, ivaPct: $('quoteIva').checked ? 16 : 0, packageAssetId: planPaquete || null, contactName: $('quoteContact').value.trim() || null } });
    carrito = []; editingQuote = null;
    closeModal(); await load(); quoteFilter = 'all'; switchView('quotes');
    if (q?.approvalStatus === 'pending') {
      await tosAlert({ kicker: 'COTIZACIÓN ' + q.folio, title: 'Guardada · falta autorización', message: 'El descuento es de ' + q.discountPct + '%. Presidencia la autoriza y luego ya la puedes enviar. Le sale en su Inicio.' });
    } else if (q) {
      const ok = await tosConfirm({ kicker: 'COTIZACIÓN ' + q.folio, title: 'Lista: ' + (Number(q.months) > 0 ? money.format(q.monthlyTotal) + ' al mes' : money.format(q.total)), message: '¿Se la mandas ya a ' + (q.sponsorName || 'la marca') + '? Sale en PDF con fotos, precios y total.', confirmText: 'Enviar PDF', cancelText: 'Después' });
      if (ok) await enviarCotizacion(q, true);
    }
  } catch (error) { message('quoteMessage', friendly(error)); }
  finally { b.disabled = false; b.textContent = 'Guardar cotización'; }
}
// El PDF de la cotización: los espacios con su foto y precio, y la inversión.
// Se comparte (WhatsApp en el teléfono) y queda como Enviada.
// La hoja carta por mes (h101), con los logos y fotos del kit si es Tannery.
async function imagenPara(url, png) {
  if (!png) return fotoJpeg(url, 1000);
  const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d').drawImage(img, 0, 0);
  return { data: c.toDataURL('image/png'), w: c.width, h: c.height };
}
async function hojaDeCotizacion(q) {
  const club = nombreDelClub(ctx), hoy = hoyIso();
  const datos = datosDeHoja({ cot: q, activos: assets, club, hoy, whatsapp: quoteWhatsapp, esTannery: esTannery({ name: club }) });
  return { doc: await hojaPdf(datos, { cargar: imagenPara }), nombre: nombreDeHoja(q.folio, q.sponsorName) };
}
async function enviarCotizacion(q, marcar) {
  try {
    if (Number(q.months) > 0 || q.packageAssetId) return await compartirPdf(q, marcar, await hojaDeCotizacion(q));
    const activos = q.items.map((i) => assetById(i.assetId)).filter(Boolean);
    const fotos = {};
    await Promise.all(activos.filter((a) => a.photoPath).map(async (a) => {
      try { const url = await signedUrl(a.photoBucket, a.photoPath); if (url) fotos[a.id] = await fotoJpeg(url, 900); } catch { /* sin foto: va el nombre */ }
    }));
    const hoy = hoyIso();
    const doc = await propuestaPdf({ marca: q.sponsorName || 'Marca', club: nombreDelClub(ctx), entidades: ENTIDADES, activos, metricas: audiencia, fotos, hoy, cotizacion: q });
    const nombre = nombreDePropuesta(q.sponsorName, hoy).replace(/^Propuesta-/, 'Cotizacion-' + q.folio + '-');
    await compartirPdf(q, marcar, { doc, nombre });
  } catch (error) {
    await tosAlert({ kicker: 'COTIZACIÓN', title: 'No se pudo enviar', message: friendly(error) });
  }
}
async function compartirPdf(q, marcar, { doc, nombre }) {
  try {
    // Compartir necesita un toque nuevo: armar el PDF tarda y el navegador lo olvida.
    const ok = await tosConfirm({ kicker: 'COTIZACIÓN ' + q.folio, title: 'PDF listo', message: 'Compártelo por WhatsApp con ' + (sponsorById(q.sponsorId)?.contactName || q.sponsorName || 'la marca') + '.', confirmText: 'Compartir', cancelText: 'Cerrar' });
    if (!ok) return;
    const archivo = new File([doc.output('blob')], nombre, { type: 'application/pdf' });
    let compartido = false;
    try { if (navigator.canShare && navigator.canShare({ files: [archivo] })) { await navigator.share({ files: [archivo], title: nombre, text: mensajeWhatsApp(q, nombreDelClub(ctx)) }); compartido = true; } } catch (e) { if (e?.name === 'AbortError') return; }
    if (!compartido) doc.save(nombre);
    if (marcar && q.status !== 'sent') { await rpc('v2_set_sponsor_quote_status', { organization_id: ctx.organization_id, quote_id: q.id, status: 'sent' }); await load(); }
  } catch (error) {
    await tosAlert({ kicker: 'COTIZACIÓN', title: 'No se pudo enviar', message: friendly(error) });
  }
}

/* COTIZACIONES: de borrador a aceptada. Al aceptarse nace el acuerdo con todo
   lo cotizado (h44) y se abre la ficha de la marca. */
const dineroCorto = (n) => money.format(Number(n || 0));
const vencidaHoy = (q) => accionesDe(q, { hoy: hoyIso() }).etiqueta === 'Vencida';
function renderQuotes() {
  const box = $('quoteList'); if (!box) return;
  const hoy = hoyIso();
  const porAutorizar = filtraCotizaciones(quotes, 'pending').length;
  $('quotesBadge').textContent = porAutorizar;
  $('quotesBadge').classList.toggle('hidden', !porAutorizar);
  $('quoteCapText').textContent = quoteCap + '%';
  $('quoteFilters').innerHTML = FILTROS_COT.filter((f) => f.k === 'all' || f.k === quoteFilter || filtraCotizaciones(quotes, f.k, hoy).length).map((f) =>
    '<button type="button" data-cot-filtro="' + f.k + '" aria-pressed="' + (quoteFilter === f.k) + '">' + esc(f.t) + ' <b>' + filtraCotizaciones(quotes, f.k, hoy).length + '</b></button>').join('');
  const lista = filtraCotizaciones(quotes, quoteFilter, hoy);
  $('quoteEmpty').classList.toggle('hidden', lista.length > 0);
  const TXT = { enviar: 'Enviar PDF', reenviar: 'Reenviar PDF', editar: 'Editar', archivar: 'Archivar', autorizar: 'Autorizar descuento', noAutorizar: 'No autorizar',
    acepto: 'Aceptó', noAcepto: 'No aceptó', borrador: 'Regresar a borrador', verMarca: 'Ver la marca', renovar: 'Renovar' };
  const FUERTE = new Set(['enviar', 'autorizar', 'acepto', 'verMarca', 'renovar']);
  box.innerHTML = lista.map((q) => {
    const { etiqueta, tono, acciones } = accionesDe(q, { esPresidencia: isPresidency, puedeEscribir: canWrite, hoy });
    const porMes = Number(q.months) > 0;
    const resumen = q.items.slice(0, 3).map((i) => (Number(i.quantity) > 1 ? i.quantity + ' x ' : '') + i.description).join(', ') + (q.items.length > 3 ? '…' : '');
    return '<article class="pt-cot ' + esc(tono) + '" data-cot="' + esc(q.id) + '">' +
      '<header><span class="pt-cot-folio">' + esc(q.folio) + '</span><span class="pt-cot-chip ' + esc(tono) + '">' + esc(etiqueta) + '</span></header>' +
      '<strong class="pt-cot-marca">' + esc(q.sponsorName || 'Marca') + '</strong>' +
      '<small class="pt-cot-res">' + esc(resumen) + '</small>' +
      (porMes
        ? '<div class="pt-cot-dinero"><b>' + dineroCorto(q.monthlyTotal) + '<small> al mes</small></b><small>' + esc(q.months) + ' meses · ' + dineroCorto(q.contractTotal) + ' el contrato' + (Number(q.ivaPct) > 0 ? ' con IVA' : '') + '</small></div>' +
          (q.packageName || Number(q.discountAmount) > 0 ? '<small class="pt-cot-res">' + esc([q.packageName, Number(q.discountAmount) > 0 ? q.discountPct + '% de descuento' : null].filter(Boolean).join(' · ')) + '</small>' : '')
        : '<div class="pt-cot-dinero"><b>' + dineroCorto(q.total) + '</b>' + (Number(q.discountAmount) > 0 ? '<small>con ' + esc(q.discountPct) + '% de descuento (' + dineroCorto(q.discountAmount) + ')</small>' : '<small>sin descuento</small>') + '</div>') +
      '<small class="pt-cot-meta">' + esc([q.createdByName ? 'Hizo ' + q.createdByName : null, q.sentAt ? 'enviada ' + shortDate(q.sentAt) : null, q.validUntil ? 'válida al ' + shortDate(q.validUntil) : null].filter(Boolean).join(' · ')) + '</small>' +
      (q.approvalStatus === 'approved' && Number(q.discountPct) > quoteCap ? '<small class="pt-cot-ok">Descuento autorizado por ' + esc(q.approvedByName || 'Presidencia') + '</small>' : '') +
      (q.approvalStatus === 'rejected' ? '<small class="pt-cot-no">Presidencia no autorizó el descuento' + (q.approvalNote ? ': ' + esc(q.approvalNote) : '') + '. Bájalo y guárdala otra vez.</small>' : '') +
      (q.approvalStatus === 'pending' && !isPresidency ? '<small class="pt-cot-espera">Esperando a Presidencia.</small>' : '') +
      (acciones.length ? '<div class="pt-cot-acc">' + acciones.map((k) => '<button type="button" class="' + (FUERTE.has(k) ? 'primary' : k === 'archivar' || k === 'noAutorizar' || k === 'noAcepto' ? 'pt-link peligro' : 'secondary') + ' mini" data-cot-accion="' + k + '">' + esc(TXT[k] || k) + '</button>').join('') + '</div>' : '') +
    '</article>';
  }).join('');
}
async function accionCotizacion(id, accion) {
  const q = quotes.find((x) => x.id === id); if (!q) return;
  const org = ctx.organization_id;
  const estado = async (status) => { await rpc('v2_set_sponsor_quote_status', { organization_id: org, quote_id: q.id, status }); await load(); };
  try {
    if (accion === 'enviar' || accion === 'reenviar') await enviarCotizacion(q, accion === 'enviar');
    else if (accion === 'editar' || accion === 'renovar') {
      editingQuote = q; descTipo = q.discountType || 'pct';
      carrito = q.items.map((i) => ({ assetId: i.assetId || null, description: i.description, unit: i.unit || null, unitPrice: Number(i.unitPrice), quantity: Number(i.quantity), sinPrecio: false }));
      openQuoteForm();
      // Renovar: la vigencia vuelve a correr desde hoy.
      if (accion === 'renovar') $('quoteValid').value = masDias(15);
    } else if (accion === 'archivar') {
      if (await tosConfirm({ kicker: q.folio, title: '¿Archivar esta cotización?', message: 'Deja de verse en la lista. No afecta a la marca.', confirmText: 'Sí, archivar', danger: true })) {
        await rpc('v2_archive_sponsor_quote', { organization_id: org, quote_id: q.id }); await load();
      }
    } else if (accion === 'autorizar') {
      await rpc('v2_decide_sponsor_quote_discount', { organization_id: org, quote_id: q.id, approve: true, note: null }); await load();
    } else if (accion === 'noAutorizar') {
      const motivo = await tosPrompt({ kicker: q.folio, title: '¿Por qué no?', message: 'Se le avisa a quien la hizo para que baje el descuento.', placeholder: 'Ej. Máximo 10% en el pecho', confirmText: 'No autorizar', maxlength: 200 });
      if (motivo === null || motivo === undefined) return;
      await rpc('v2_decide_sponsor_quote_discount', { organization_id: org, quote_id: q.id, approve: false, note: motivo || null }); await load();
    } else if (accion === 'acepto') {
      if (!(await tosConfirm({ kicker: q.folio, title: '¡Cerramos! ¿La marca aceptó?', message: 'Se crea su acuerdo con todo lo cotizado (' + dineroCorto(q.total) + ') y lo del uniforme queda ocupado. Luego ponle fechas.', confirmText: 'Sí, aceptó' }))) return;
      const r = await rpc('v2_set_sponsor_quote_status', { organization_id: org, quote_id: q.id, status: 'accepted' });
      await load();
      if (r?.sponsorId) { openBrand(r.sponsorId); switchDrawerView('brand-agreement'); }
    } else if (accion === 'noAcepto') await estado('rejected');
    else if (accion === 'borrador') await estado('draft');
    else if (accion === 'verMarca' && q.sponsorId) openBrand(q.sponsorId);
  } catch (error) {
    await tosAlert({ kicker: q.folio, title: 'No se pudo', message: friendly(error) });
  }
}

/* Lista de precios (25/10/2026): Presidencia quiere "dónde editar y cambiar"
   los precios. Una tabla con todos los activos del filtro: precio y estado, y
   se guarda renglón por renglón. Sólo lo "Aprobado" sale en propuestas. */
let priceListOpen = false;
function renderPriceList() {
  const box = $('priceList'); if (!box) return;
  box.classList.toggle('hidden', !priceListOpen);
  $('assetList').classList.toggle('hidden', priceListOpen);
  $('priceListButton').textContent = priceListOpen ? 'Ver tarjetas' : 'Lista de precios';
  if (!priceListOpen) return;
  const lista = filtraCatalogo(assets, { categoria: assetFilter, q: $('assetSearch')?.value || '' });
  box.innerHTML = '<p class="muted tiny">Cambia el precio o el estado y toca Guardar. Sólo lo <b>Aprobado</b> sale en las propuestas; lo demás dice "A cotizar".</p>' +
    '<div class="pt-precios-tabla" role="table">' + lista.map((a) => (
    '<div class="pt-precio-fila" role="row" data-precio-id="' + esc(a.id) + '">' +
      '<span class="pt-precio-nom"><b>' + esc(a.name) + '</b><small>' + esc([ENTIDADES[a.entity], a.channel, a.unit].filter(Boolean).join(' · ')) + '</small></span>' +
      '<label class="pt-precio-val"><span class="sr-only">Precio</span><input type="number" min="0" step="50" inputmode="decimal" value="' + (a.price ?? '') + '" placeholder="$" data-campo="price"></label>' +
      '<label class="pt-precio-est"><span class="sr-only">Estado</span><select data-campo="status">' +
        Object.entries(PRECIO_ESTADO).map(([k, t]) => '<option value="' + k + '"' + (a.priceStatus === k ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
      '<button type="button" class="secondary mini" data-guardar-precio>Guardar</button>' +
    '</div>')).join('') + '</div>';
}
async function guardaPrecio(fila) {
  const a = assetById(fila.dataset.precioId); if (!a) return;
  const precio = fila.querySelector('[data-campo="price"]').value, estado = fila.querySelector('[data-campo="status"]').value;
  if (estado === 'aprobado' && precio === '') { await tosAlert({ kicker: 'PRECIOS', title: 'Falta el precio', message: 'Para aprobarlo, escribe el precio.' }); return; }
  const b = fila.querySelector('[data-guardar-precio]'); b.disabled = true; b.textContent = 'Guardando…';
  try {
    await rpc('v2_upsert_sponsor_asset_admin', { organization_id: ctx.organization_id, asset_id: a.id, name: a.name, category: a.category,
      price: precio === '' ? null : Number(precio), description: a.description || null, availability: a.availability || 'available',
      entity: a.entity || null, channel: a.channel || null, unit: a.unit || null, family: a.family || null, validation: a.validation || null,
      internal_notes: a.internalNotes || null, price_status: estado });
    await load();
    const nueva = document.querySelector('[data-precio-id="' + CSS.escape(a.id) + '"] [data-guardar-precio]');
    if (nueva) { nueva.textContent = 'Guardado'; setTimeout(() => { nueva.textContent = 'Guardar'; }, 1500); }
  } catch (error) { b.disabled = false; b.textContent = 'Guardar'; await tosAlert({ kicker: 'PRECIOS', title: 'No se pudo guardar', message: friendly(error) }); }
}

/* Audiencia (25/10/2026): la última foto de cada métrica por entidad y red.
   Nunca se suman redes ni se mezclan visualizaciones con personas. */
function renderAudience() {
  const box = $('audienceList'); if (!box) return;
  $('audienceEmpty').classList.toggle('hidden', audiencia.length > 0 || socialAccounts.length > 0);
  const ult = ultimasMetricas(audiencia);
  const bloques = new Map();
  ult.forEach((m) => { const k = m.entity + '|' + m.channel; if (!bloques.has(k)) bloques.set(k, []); bloques.get(k).push(m); });
  const fecha = (f) => f ? shortDate(f) : '';
  box.innerHTML = [...bloques.entries()].map(([k, l]) => {
    const [ent, red] = k.split('|');
    const cuenta = socialAccounts.find((a) => a.entity === ent && a.platform === red);
    return '<article class="pt-red"><header><span class="pt-red-ent">' + esc(ENTIDADES[ent] || ent) + '</span><h3>' + esc(red) + '</h3>' +
      (cuenta?.baseline && !l.some((m) => m.automatico) ? '<small>' + esc(cuenta.baseline) + '</small>' : '') + '</header><ul>' +
      l.map((m) => '<li><span class="pt-met-k">' + esc(ETIQUETA_METRICA[m.metric] || m.metric.replace(/_/g, ' ')) + '</span>' +
        '<b>' + esc(Number(m.value).toLocaleString('es-MX')) + (m.unit === 'porcentaje' ? '%' : '') + '</b>' +
        '<small>' + esc([m.unit !== 'porcentaje' ? m.unit : null, m.window, (m.periodStart ? fecha(m.periodStart) + ' – ' : 'al ') + fecha(m.periodEnd)].filter(Boolean).join(' · ')) + '</small>' +
        '<i class="pt-valida ' + esc(String(m.validation).toLowerCase()) + '">' + esc(m.validation) + '</i>' +
        '<small class="pt-met-f">' + esc(m.source) + (m.notes ? ' · ' + esc(m.notes) : '') + '</small>' +
        (canWrite && !m.automatico ? '<button type="button" class="pt-link pt-met-edita" data-metrica="' + esc(m.id) + '">Editar</button>' : '') + '</li>').join('') +
      '</ul></article>';
  }).join('') + (socialAccounts.filter((a) => !ult.some((m) => m.entity === a.entity && m.channel === a.platform)).length
    ? '<article class="pt-red pt-red-sin"><header><h3>Sin datos todavía</h3></header><ul>' + socialAccounts.filter((a) => !ult.some((m) => m.entity === a.entity && m.channel === a.platform))
      .map((a) => '<li><span class="pt-met-k">' + esc((ENTIDADES[a.entity] || a.entity) + ' · ' + a.platform) + '</span><small>' + esc([a.baseline, a.pending].filter(Boolean).join(' · ')) + '</small></li>').join('') + '</ul></article>' : '');
}
/* Mapa del uniforme (25/10/2026): Presidencia quiere ver los patrocinadores
   en el jersey. Cada lugar es un activo (familia Uniforme, external_ref
   TC-JER-*); quién lo tiene sale de los entregables ligados a ese activo. */
const LUGARES = {
  'TC-JER-MANGA-DER': { vista: 'frente', x: 13, y: 20, w: 16, h: 5 },
  'TC-JER-MANGA-IZQ': { vista: 'frente', x: 87, y: 20, w: 16, h: 5 },
  'TC-JER-PECHO': { vista: 'frente', x: 50, y: 34, w: 40, h: 7 },
  'TC-JER-ESPALDA-SUP': { vista: 'espalda', x: 50, y: 13, w: 44, h: 5 },
  'TC-JER-ESPALDA-INF': { vista: 'espalda', x: 50, y: 61, w: 40, h: 5 },
  'TC-JER-SHORT-DER': { vista: 'frente', x: 33, y: 86, w: 24, h: 8 },
  'TC-JER-SHORT-IZQ': { vista: 'frente', x: 67, y: 86, w: 24, h: 8 },
};
/* El uniforme como el mockup de Presidencia (25/10/2026): jersey rosa con
   vivos verde azulado, cuello en V al frente, y el short negro con puño
   verde azulado. Cada vista es el uniforme completo (jersey y short abajo). */
const TELA = { cuerpo: '#C9959C', ribete: '#1C8C99', short: '#1B1C1E' };
const SILUETA_UNI = 'M70 10 C82 18 118 18 130 10 L168 24 C180 30 188 44 194 62 L199 82 L170 94 L160 70 L161 204 C130 214 70 214 39 204 L40 70 L30 94 L1 82 L6 62 C12 44 20 30 32 24 Z';
const SHORT_UNI = 'M20 10 L180 10 L192 128 C168 134 132 134 108 128 L100 62 L92 128 C68 134 32 134 8 128 Z';
const luzUni = (id, forma, extra = '') => '<defs><linearGradient id="' + id + 'l" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".22" stop-color="#000" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".08"/><stop offset=".78" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>' +
  '<linearGradient id="' + id + 'v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient></defs>' +
  '<path d="' + forma + '" fill="url(#' + id + 'l)"' + extra + '/><path d="' + forma + '" fill="url(#' + id + 'v)" stroke="rgba(0,0,0,.28)" stroke-width="1.2"' + extra + '/>';
function dibujoUniforme(vista) {
  const id = 'uni' + vista, c = TELA;
  const cuello = vista === 'frente'
    ? '<path d="M70 10 C82 18 118 18 130 10 L100 38 Z" fill="#f2eeee"/><path d="M70 10 L100 38 L130 10" fill="none" stroke="' + c.ribete + '" stroke-width="6" stroke-linejoin="round"/>' +
      '<path d="M141 52 L153 52 L153 61 C153 66 147 69 147 69 C147 69 141 66 141 61 Z" fill="none" stroke="' + c.ribete + '" stroke-width="1.8"/><path d="M144 55 L150 55 M147 55 L147 64" stroke="' + c.ribete + '" stroke-width="1.4"/>'
    : '<path d="M70 10 C82 18 118 18 130 10" fill="none" stroke="' + c.ribete + '" stroke-width="5" stroke-linecap="round"/>' +
      '<text x="100" y="160" text-anchor="middle" font-family="\'Anton\',\'Bebas Neue\',\'Arial Narrow\',Impact,sans-serif" font-size="74" font-weight="900" fill="rgba(255,255,255,.6)">10</text>';
  const t = 'transform="translate(35 210) scale(.65)"';
  const shortPiernas = vista === 'frente' ? '<path d="M100 22 L100 62" stroke="rgba(255,255,255,.12)" stroke-width="1.2"/>' : '';
  return '<svg viewBox="0 0 200 300" aria-hidden="true">' +
    '<g ' + t + '><path d="' + SHORT_UNI + '" fill="' + c.short + '"/>' + luzUni(id + 's', SHORT_UNI) +
    '<path d="M8 128 C32 134 68 134 92 128 L91 118 C68 124 32 124 9 118 Z M192 128 C168 134 132 134 108 128 L109 118 C132 124 168 124 191 118 Z" fill="' + c.ribete + '"/>' +
    '<path d="M20 10 L180 10 L181 22 L19 22 Z" fill="rgba(255,255,255,.06)" stroke="rgba(0,0,0,.4)" stroke-width="1"/>' + shortPiernas +
    '<path d="M60 40 C64 70 62 96 58 116 M140 40 C136 70 138 96 142 116" fill="none" stroke="rgba(255,255,255,.05)" stroke-width="6" stroke-linecap="round"/></g>' +
    '<path d="' + SILUETA_UNI + '" fill="' + c.cuerpo + '"/>' + luzUni(id, SILUETA_UNI) +
    '<path d="M32 24 C46 34 52 52 40 70 M168 24 C154 34 148 52 160 70" fill="none" stroke="rgba(0,0,0,.2)" stroke-width="1.4"/>' +
    '<path d="M199 82 L170 94 M1 82 L30 94" stroke="' + c.ribete + '" stroke-width="5.5" stroke-linecap="butt"/>' +
    '<path d="M39 203 C70 213 130 213 161 203" fill="none" stroke="' + c.ribete + '" stroke-width="4"/>' +
    '<path d="M58 118 C64 150 62 180 56 200 M144 118 C138 150 140 180 146 200" fill="none" stroke="rgba(0,0,0,.08)" stroke-width="6" stroke-linecap="round"/>' +
    cuello + '</svg>';
}
const VISTAS = [['frente', 'Frente', () => dibujoUniforme('frente')], ['espalda', 'Espalda', () => dibujoUniforme('espalda')]];
function quienTiene(asset) {
  const vivos = new Set(agreements.filter((a) => a.status !== 'cancelled').map((a) => a.id));
  const ids = [...new Set(agreementItems.filter((i) => i.assetId === asset.id && vivos.has(i.agreementId) && i.auditStatus !== 'venta_aparte')
    .map((i) => agreements.find((a) => a.id === i.agreementId)?.sponsorId).filter(Boolean))];
  return ids.map(sponsorById).filter(Boolean);
}
function renderUniform() {
  const box = $('uniformMap'); if (!box) return;
  const lugares = assets.filter((a) => a.family === 'Uniforme' && LUGARES[a.externalRef]);
  $('uniformEmpty').classList.toggle('hidden', lugares.length > 0);
  const precio = (a) => a.price != null ? money.format(Number(a.price)) : 'Por cotizar';
  let vendido = 0, libre = 0;
  lugares.forEach((a) => { const n = Number(a.price || 0); if (quienTiene(a).length || a.availability === 'occupied') vendido += n; else libre += n; });
  $('uniformSummary').innerHTML = lugares.length ? '<span><b>' + money.format(vendido) + '</b> vendido</span><span><b>' + money.format(libre) + '</b> disponible</span><span class="muted">' +
    esc(lugares[0].unit ? 'precios por ' + lugares[0].unit : '') + (lugares.some((a) => a.priceStatus !== 'aprobado') ? ' · precios en propuesta' : '') + '</span>' : '';
  box.innerHTML = VISTAS.map(([vista, titulo, dibujo]) => {
    const aqui = lugares.filter((a) => LUGARES[a.externalRef].vista === vista);
    return '<figure class="pt-uni-pieza ' + vista + '"><figcaption>' + titulo + '</figcaption><div class="pt-uni-lienzo">' +
      dibujo() +
      aqui.map((a) => {
        const l = LUGARES[a.externalRef], marcas = quienTiene(a), ocupado = marcas.length || a.availability === 'occupied';
        const logo = marcas.find((m) => m.logoPath);
        const pos = 'left:' + l.x + '%;top:' + l.y + '%;';
        // Con logo, el logo va estampado en la tela; sin logo, su nombre en un parche.
        if (logo) return '<button type="button" class="pt-lugar ocupado con-logo" data-lugar="' + esc(a.id) + '" aria-label="' + esc(a.name + ': ' + logo.name) + '" title="' + esc(logo.name) + '" style="' + pos + 'width:' + l.w + '%;height:' + (l.h * 1.5) + '%">' +
          '<img data-logo-for="' + esc(logo.id) + '" alt=""></button>';
        return '<button type="button" class="pt-lugar' + (ocupado ? ' ocupado' : '') + '" data-lugar="' + esc(a.id) + '" style="' + pos + 'min-width:' + l.w + '%;max-width:' + (vista === 'frente' && l.w < 20 ? 30 : 52) + '%;min-height:' + l.h + '%">' +
          '<b>' + esc(ocupado ? (marcas[0]?.name || 'Ocupado') : precio(a)) + '</b>' +
          '<small>' + esc(ocupado ? 'Ocupado' : 'Disponible') + '</small></button>';
      }).join('') + '</div></figure>';
  }).join('');
  pintaLogos(box);
}
/* Logos de las marcas (h43): PNG/WebP con su transparencia, para que en la
   playera se vea el logo y no un cuadro blanco. */
// El botón sale cuando la base ya regresa logoPath (h43 aplicada); antes no.
const hayLogos = () => sponsors.some((s) => Object.prototype.hasOwnProperty.call(s, 'logoPath'));
const LOGO_MAX_SIDE = 600, LOGO_MAX_BYTES = 300 * 1024;
async function pintaLogos(root) {
  const imgs = [...root.querySelectorAll('img[data-logo-for]')];
  if (!imgs.length) return;
  const paths = imgs.map((img) => sponsorById(img.dataset.logoFor)?.logoPath).filter(Boolean);
  const map = await signedUrls(PHOTO_BUCKET, paths).catch(() => ({}));
  imgs.forEach((img) => { const url = map[sponsorById(img.dataset.logoFor)?.logoPath]; if (url) img.src = url; });
}
async function prepareLogo(file) {
  if (!file) throw new Error('Selecciona el logo.');
  if (file.type && !/^image\/(png|webp|jpeg)$/.test(file.type)) throw new Error('Sube el logo en PNG (mejor con fondo transparente), WebP o JPG.');
  const img = await loadImageFile(file);
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('No pudimos leer ese logo.');
  const r = Math.min(1, LOGO_MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * r); canvas.height = Math.round(h * r);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const toBlob = (type, q) => new Promise((res) => canvas.toBlob(res, type, q));
  let blob = await toBlob('image/webp', .9);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/png');
  if (!blob) throw new Error('Tu navegador no pudo preparar el logo.');
  if (blob.size > LOGO_MAX_BYTES) throw new Error('El logo pesa mucho. Prueba con uno más chico.');
  return { blob, mime: blob.type, ext: blob.type === 'image/webp' ? 'webp' : 'png' };
}
// Lo usan el uniforme y la ficha de la marca (h174: el logo también sale en Home).
async function guardaLogo(sponsorId, file) {
  const prepared = await prepareLogo(file);
  const path = 'organizations/' + ctx.organization_id + '/sponsors/logos/' + sponsorId + '/logo-' + Date.now() + '.' + prepared.ext;
  try {
    const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, prepared.blob, { contentType: prepared.mime, cacheControl: UPLOAD_CACHE_CONTROL, upsert: false });
    if (error) throw error;
    const r = await rpc('v2_set_sponsor_logo', { organization_id: ctx.organization_id, sponsor_id: sponsorId, logo_path: path });
    const m = sponsorById(sponsorId);
    if (m) { m.logoPath = r?.logoPath || path; m.logoBucket = PHOTO_BUCKET; }
  } catch (error) {
    supabase.storage.from(PHOTO_BUCKET).remove([path]).catch(() => {});
    throw error;
  }
}
async function subeLogo(sponsorId, file) {
  const m = sponsorById(sponsorId); if (!m) return;
  message('spotMessage', 'Subiendo el logo…', 'success');
  try {
    await guardaLogo(sponsorId, file);
    renderUniform();
    openSpot(spotAssetId);
    message('spotMessage', 'Listo: el logo de ' + m.name + ' ya está en el uniforme.', 'success');
  } catch (error) {
    message('spotMessage', friendly(error) || 'No se pudo subir el logo.');
  }
}
// Quita un activo de "Les damos" de los acuerdos vivos (de ciertas marcas o de todas).
const comoItemDeAcuerdo = (i) => ({ id: i.id, type: i.type, description: i.description, quantity: i.quantity ?? null, unit: i.unit || null, estimatedValue: i.estimatedValue ?? null, assetId: i.assetId || null, fulfilled: !!i.fulfilled });
async function quitaDeAcuerdos(assetId, sponsorIds = null) {
  const vivos = agreements.filter((x) => x.status !== 'cancelled' && (!sponsorIds || sponsorIds.includes(x.sponsorId)) && itemsForAgreement(x.id).some((i) => i.assetId === assetId));
  for (const ag of vivos) {
    const items = itemsForAgreement(ag.id);
    await rpc('v2_save_sponsor_agreement', { organization_id: ctx.organization_id, agreement_id: ag.id, sponsor_id: ag.sponsorId,
      starts_on: ag.startsOn || null, ends_on: ag.endsOn || null, agreement_value: ag.monetaryValue ?? null, status: ag.status,
      notes: ag.notes || null, benefit: ag.benefit || null, discount_percent: ag.discountPercent ?? null, beneficiaries: ag.beneficiaries || [],
      redemption_instructions: ag.redemptionInstructions || null,
      received_items: items.filter((i) => i.direction === 'receive').map(comoItemDeAcuerdo),
      given_items: items.filter((i) => i.direction === 'give' && i.assetId !== assetId).map(comoItemDeAcuerdo) });
  }
}
async function guardaDisponibilidad(a, availability) {
  await rpc('v2_upsert_sponsor_asset_admin', { organization_id: ctx.organization_id, asset_id: a.id, name: a.name, category: a.category, price: a.price ?? null,
    description: a.description || null, availability, entity: a.entity || null, channel: a.channel || null, unit: a.unit || null, family: a.family || null,
    validation: a.validation || null, internal_notes: a.internalNotes || null, price_status: a.priceStatus || 'por_cotizar' });
}
async function liberaLugar() {
  const a = assetById(spotAssetId); if (!a) return;
  const marcas = quienTiene(a);
  if (!(await tosConfirm({ kicker: 'UNIFORME', title: '¿Liberar ' + a.name.toLowerCase() + '?',
    message: (marcas.length ? 'Se quita de lo que le damos a ' + marcas.map((m) => m.name).join(', ') + '. ' : '') + 'El lugar queda disponible para venderse.',
    confirmText: 'Sí, liberar', danger: true }))) return;
  const b = $('spotFree'); b.disabled = true;
  try { await quitaDeAcuerdos(a.id); await guardaDisponibilidad(a, 'available'); closeModal(); await load(); }
  catch (error) { message('spotMessage', friendly(error)); }
  finally { b.disabled = false; }
}
async function quitaLogo(sponsorId) {
  const m = sponsorById(sponsorId); if (!m) return;
  if (!(await tosConfirm({ kicker: 'LOGO', title: '¿Quitar el logo de ' + m.name + '?', message: 'En el uniforme vuelve a salir su nombre.', confirmText: 'Sí, quitar', danger: true }))) return;
  try { await rpc('v2_set_sponsor_logo', { organization_id: ctx.organization_id, sponsor_id: sponsorId, logo_path: null }); m.logoPath = null; renderUniform(); openSpot(spotAssetId); }
  catch (error) { message('spotMessage', friendly(error)); }
}
let spotAssetId = null;
function openSpot(assetId) {
  const a = assetById(assetId); if (!a) return;
  spotAssetId = a.id;
  const marcas = quienTiene(a), ocupado = marcas.length || a.availability === 'occupied';
  $('spotTitle').textContent = a.name;
  $('spotSub').textContent = (a.price != null ? money.format(Number(a.price)) + (a.unit ? ' por ' + a.unit : '') : 'Por cotizar') + ' · ' + (PRECIO_ESTADO[a.priceStatus] || '');
  $('spotBody').innerHTML = ocupado
    ? '<p class="pt-spot-quien">Lo tiene ' + (marcas.length ? marcas.map((m) => '<button type="button" class="pt-link" data-spot-marca="' + esc(m.id) + '">' + esc(m.name) + '</button>').join(', ') : 'una marca (marcado como ocupado)') + '.</p>' +
      marcas.map((m) => '<div class="pt-logo-fila"><span class="pt-logo-caja">' + (m.logoPath ? '<img data-logo-for="' + esc(m.id) + '" alt="Logo de ' + esc(m.name) + '">' : '<em>Sin logo</em>') + '</span>' +
        (canWrite && hayLogos() ? '<label class="secondary pt-logo-subir">' + (m.logoPath ? 'Cambiar logo' : 'Subir logo de ' + esc(m.name)) + '<input type="file" accept="image/png,image/webp,image/jpeg" data-logo-sube="' + esc(m.id) + '" hidden></label>' : '') +
        (canWrite && m.logoPath ? '<button type="button" class="pt-link peligro" data-logo-quita="' + esc(m.id) + '">Quitar logo</button>' : '') + '</div>').join('') +
      (canWrite && hayLogos() && marcas.length ? '<small class="muted">Mejor en PNG con fondo transparente: así se ve estampado en la playera.</small>' : '')
    : '<p class="pt-spot-quien libre">Disponible.</p>';
  pintaLogos($('spotBody'));
  const sel = $('spotSponsor');
  sel.innerHTML = '<option value="">Elige la marca…</option>' + sponsors.filter((x) => !['lost', 'finished'].includes(normalizeStage(x.stage, x.status)))
    .map((x) => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('');
  $('spotForm').classList.toggle('hidden', !canWrite);
  $('spotFree').classList.toggle('hidden', !(canWrite && ocupado));
  $('spotProposal').textContent = enCarrito(a.id) ? 'Ya está en la cotización' : '+ Agregar a la cotización';
  $('spotProposal').disabled = enCarrito(a.id) || !canWrite;
  $('spotAssign').textContent = ocupado ? 'Cambiar a esta marca' : 'Asignar este lugar';
  message('spotMessage');
  openModal('spotModal');
}
// Asignar un lugar: entra como "Les damos" en el acuerdo principal de la marca
// (el vigente o su borrador más completo); si no tiene, se le abre un borrador.
async function asignaLugar(event) {
  event.preventDefault();
  const a = assetById(spotAssetId), sponsorId = $('spotSponsor').value;
  if (!a) return;
  if (!sponsorId) { message('spotMessage', 'Elige la marca.'); return; }
  // Cambiar de marca = liberar de la anterior y asignar a la nueva.
  const antes = quienTiene(a).filter((m) => m.id !== sponsorId);
  if (antes.length) {
    if (!(await tosConfirm({ kicker: 'UNIFORME', title: '¿Cambiar de marca?', message: 'Se le quita a ' + antes.map((m) => m.name).join(', ') + ' y se le asigna a ' + (sponsorById(sponsorId)?.name || 'la nueva marca') + '.', confirmText: 'Sí, cambiar' }))) return;
    try { await quitaDeAcuerdos(a.id, antes.map((m) => m.id)); await load(); } catch (error) { message('spotMessage', friendly(error)); return; }
  }
  const b = $('spotAssign'); b.disabled = true;
  const principal = agreementsForSponsor(sponsorId).filter((x) => x.status !== 'cancelled')
    .sort((x, y) => (y.status === 'active') - (x.status === 'active') || itemsForAgreement(y.id).length - itemsForAgreement(x.id).length)[0];
  const items = principal ? itemsForAgreement(principal.id) : [];
  const comoItem = (i) => ({ id: i.id, type: i.type, description: i.description, quantity: i.quantity ?? null, unit: i.unit || null, estimatedValue: i.estimatedValue ?? null, assetId: i.assetId || null, fulfilled: !!i.fulfilled });
  const nuevo = { type: 'jersey', description: a.name + ' del uniforme oficial', quantity: 1, unit: a.unit || null, estimatedValue: null, assetId: a.id, fulfilled: false };
  try {
    await rpc('v2_save_sponsor_agreement', { organization_id: ctx.organization_id, agreement_id: principal?.id || null, sponsor_id: sponsorId,
      starts_on: principal?.startsOn || null, ends_on: principal?.endsOn || null, agreement_value: principal?.monetaryValue ?? null, status: principal?.status || 'draft',
      notes: principal?.notes || null, benefit: principal?.benefit || null, discount_percent: principal?.discountPercent ?? null, beneficiaries: principal?.beneficiaries || [],
      redemption_instructions: principal?.redemptionInstructions || null,
      received_items: items.filter((i) => i.direction === 'receive').map(comoItem), given_items: [...items.filter((i) => i.direction === 'give').map(comoItem), nuevo] });
    await rpc('v2_upsert_sponsor_asset_admin', { organization_id: ctx.organization_id, asset_id: a.id, name: a.name, category: a.category, price: a.price ?? null,
      description: a.description || null, availability: 'occupied', entity: a.entity || null, channel: a.channel || null, unit: a.unit || null, family: a.family || null,
      validation: a.validation || null, internal_notes: a.internalNotes || null, price_status: a.priceStatus || 'por_cotizar' });
    closeModal(); await load(); switchView('assets');
  } catch (error) { message('spotMessage', friendly(error)); } finally { b.disabled = false; }
}

function openMetricForm(metricId = null) {
  if (!canWrite) return;
  $('metricForm').reset(); $('metricEnd').value = hoyIso(); message('metricMessage');
  const m = metricId ? socialMetrics.find((x) => x.id === metricId) : null;
  editingMetricId = m?.id || null;
  ['metricEntity', 'metricChannel', 'metricKey'].forEach((id) => { $(id).disabled = Boolean(m); });
  $('voidMetric').classList.toggle('hidden', !m);
  $('metricTitle').textContent = m ? 'Corregir dato' : 'Agregar dato de redes';
  $('saveMetric').textContent = m ? 'Guardar cambios' : 'Guardar dato';
  if (m) {
    $('metricEntity').value = m.entity; $('metricChannel').value = m.channel; $('metricKey').value = m.metric;
    $('metricValue').value = m.value; $('metricUnit').value = m.unit || 'conteo'; $('metricWindow').value = m.window || '';
    $('metricStart').value = m.periodStart || ''; $('metricEnd').value = m.periodEnd || ''; $('metricSource').value = m.source || '';
    $('metricValidation').value = m.validation || 'CONFIRMADO'; $('metricNotes').value = m.notes || '';
  }
  openModal('metricModal');
}
async function anulaMetrica() {
  const m = socialMetrics.find((x) => x.id === editingMetricId); if (!m) return;
  if (!(await tosConfirm({ kicker: 'AUDIENCIA', title: '¿Anular este dato?', message: 'Deja de usarse en propuestas. Úsalo para lo capturado por error.', confirmText: 'Sí, anular', danger: true }))) return;
  try {
    await rpc('v2_update_social_metric', { organization_id: ctx.organization_id, metric_id: m.id, value: m.value, unit: m.unit, window_label: m.window, period_start: m.periodStart,
      period_end: m.periodEnd, source: m.source, validation: m.validation, notes: m.notes, voided: true });
    closeModal(); await load(); switchView('audience');
  } catch (error) { message('metricMessage', friendly(error)); }
}
async function saveMetric(event) {
  event.preventDefault(); message('metricMessage');
  const b = $('saveMetric'); b.disabled = true;
  try {
    if (editingMetricId) {
      await rpc('v2_update_social_metric', { organization_id: ctx.organization_id, metric_id: editingMetricId, value: Number($('metricValue').value), unit: $('metricUnit').value,
        window_label: $('metricWindow').value.trim() || null, period_start: $('metricStart').value || null, period_end: $('metricEnd').value,
        source: $('metricSource').value.trim(), validation: $('metricValidation').value, notes: $('metricNotes').value.trim() || null, voided: false });
    } else await rpc('v2_add_social_metric', { organization_id: ctx.organization_id, entity: $('metricEntity').value, channel: $('metricChannel').value,
      metric: $('metricKey').value.trim(), value: Number($('metricValue').value), unit: $('metricUnit').value, window_label: $('metricWindow').value.trim() || null,
      period_start: $('metricStart').value || null, period_end: $('metricEnd').value, source: $('metricSource').value.trim(),
      validation: $('metricValidation').value, notes: $('metricNotes').value.trim() || null });
    closeModal(); await load(); switchView('audience');
  } catch (error) { message('metricMessage', friendly(error)); } finally { b.disabled = false; }
}

function bindSponsorOpeners(container) {
  container.querySelectorAll('[data-sponsor-id]').forEach((button) => {
    button.addEventListener('click', () => openBrand(button.dataset.sponsorId));
  });
}

function switchView(view) {
  currentView = view;
  document.querySelectorAll('.module-nav [data-view]').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
  });
  // Marcas junta lo de hoy y la lista completa; el uniforme vive en Vender.
  const visibles = view === 'summary' ? ['summary', 'route'] : [view];
  ['summary', 'route', 'assets', 'quotes', 'audience'].forEach((name) => {
    $(name + 'View').classList.toggle('hidden', !visibles.includes(name));
  });
  renderCart();
}

function openBrand(id) {
  if (!sponsorById(id)) return;
  selectedSponsorId = id;
  fundedPlayers = [];
  verTodosAcuerdos = false;
  switchDrawerView('brand-summary');
  renderBrandDrawer();
  $('brandDrawer').classList.remove('hidden');
  $('brandDrawer').setAttribute('aria-hidden', 'false');
  $('brandDrawer').scrollTop = 0;
  $('backdrop').classList.remove('hidden');
  document.body.classList.add('workspace-open');
}

function closeBrand() {
  $('brandDrawer').classList.add('hidden');
  $('brandDrawer').setAttribute('aria-hidden', 'true');
  selectedSponsorId = null;
  if (!document.querySelector('.workspace-modal:not(.hidden)')) {
    $('backdrop').classList.add('hidden');
    document.body.classList.remove('workspace-open');
  }
}

function switchDrawerView(view) {
  drawerView = view;
  document.querySelectorAll('[data-drawer-view]').forEach((button) => {
    button.classList.toggle('active', button.dataset.drawerView === view);
  });
  const panels = {
    'brand-summary': 'brandSummaryPanel',
    'brand-agreement': 'brandAgreementPanel',
    'brand-assets': 'brandAssetsPanel',
    'brand-followup': 'brandFollowupPanel',
  };
  Object.entries(panels).forEach(([name, id]) => $(id).classList.toggle('hidden', name !== view));
  $('brandDrawer').scrollTop = 0;
}

function renderBrandDrawer() {
  const sponsor = sponsorById(selectedSponsorId);
  if (!sponsor) {
    closeBrand();
    return;
  }
  const relation = normalizeRelation(sponsor.relationshipType);
  const stage = normalizeStage(sponsor.stage, sponsor.status);
  $('drawerMonogram').textContent = String(sponsor.name || 'T').charAt(0).toUpperCase();
  $('drawerRelationship').textContent = RELATIONSHIPS[relation];
  $('drawerBrandName').textContent = sponsor.name;
  $('drawerStage').textContent = stageLabel(stage);
  $('drawerStage').className = 'stage-chip stage-' + stage;
  const hasFollowup = sponsor.nextAction && sponsor.nextActionAt;
  $('drawerFollowup').textContent = cobroCubiertoDe(sponsor) ? PAGADO_COMPLETO : hasFollowup ? timingLabel(sponsor.nextActionAt) : 'Sin seguimiento';
  $('drawerFollowup').className = 'followup-chip ' + (hasFollowup ? '' : 'missing');
  renderBrandSummary(sponsor);
  renderExchangeSummary(sponsor);
  renderBrandAgreements(sponsor);
  renderCommitments(sponsor);
  renderMovements(sponsor);
  loadFundedPlayers(sponsor.id);
}

function contactLinks(sponsor) {
  const links = [];
  if (sponsor.phone) {
    const digits = String(sponsor.phone).replace(/\D/g, '');
    links.push('<a href="https://wa.me/' + esc(digits) + '" target="_blank" rel="noopener">WhatsApp</a>');
  }
  if (sponsor.email) links.push('<a href="mailto:' + esc(sponsor.email) + '">Email</a>');
  return links.join('<span>·</span>');
}

// Lo que Zul hace más seguido, a un toque y sin cambiar de pestaña.
function accionesRapidas(sponsor) {
  const wa = buildWhatsAppLink(sponsor, sponsor.nextAction || '');
  const conValor = agreementsForSponsor(sponsor.id).some((a) => a.status !== 'cancelled' && Number(a.monetaryValue || 0) > 0);
  return '<div class="pt-acciones">' +
    (canWrite ? '<button type="button" class="pt-accion fuerte" data-rapida="avance">' + (sponsor.nextAction ? 'Ya lo hice' : 'Definir qué sigue') + '</button>' : '') +
    (wa ? '<a class="pt-accion wa" href="' + esc(wa) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
    (canWrite && conValor ? '<button type="button" class="pt-accion" data-rapida="pago">Registrar pago</button>' : '') +
    (sponsor.email ? '<a class="pt-accion" href="mailto:' + esc(sponsor.email) + '">Email</a>' : '') +
  '</div>';
}
async function archivaMarca() {
  const m = sponsorById(selectedSponsorId); if (!m) return;
  if (!(await tosConfirm({ kicker: 'PATROCINIOS', title: '¿Archivar ' + m.name + '?', message: 'Deja de salir en Marcas y en Hoy toca. Sus acuerdos y pagos se quedan; la recuperas desde "Archivadas".', confirmText: 'Sí, archivar' }))) return;
  try { await rpc('v2_set_sponsor_archived', { organization_id: ctx.organization_id, sponsor_id: m.id, archived: true }); closeBrand(); await load(); }
  catch (error) { await tosAlert({ kicker: 'PATROCINIOS', title: 'No se pudo archivar', message: friendly(error) }); }
}
async function quitaMarca() {
  const m = sponsorById(selectedSponsorId); if (!m) return;
  if (!(await tosConfirm({ kicker: 'PRESIDENCIA', title: '¿Quitar ' + m.name + ' del todo?', message: 'Sólo para marcas capturadas por error: sin acuerdos ni pagos. No se puede recuperar desde aquí.', confirmText: 'Sí, quitar', danger: true }))) return;
  try { await rpc('v2_remove_sponsor', { organization_id: ctx.organization_id, sponsor_id: m.id }); closeBrand(); await load(); }
  catch (error) { await tosAlert({ kicker: 'PATROCINIOS', title: 'No se pudo quitar', message: friendly(error) }); }
}
async function recuperaMarca(id) {
  try { await rpc('v2_set_sponsor_archived', { organization_id: ctx.organization_id, sponsor_id: id, archived: false }); await load(); }
  catch (error) { await tosAlert({ kicker: 'PATROCINIOS', title: 'No se pudo recuperar', message: friendly(error) }); }
}
function bindAccionesRapidas() {
  $('brandSummaryBody').querySelector('[data-marca-archiva]')?.addEventListener('click', archivaMarca);
  $('brandSummaryBody').querySelector('[data-marca-quita]')?.addEventListener('click', quitaMarca);
  $('brandSummaryBody').querySelector('[data-rapida="avance"]')?.addEventListener('click', openMovementForm);
  $('brandSummaryBody').querySelector('[data-rapida="pago"]')?.addEventListener('click', () => {
    const a = agreementsForSponsor(selectedSponsorId).filter((x) => x.status !== 'cancelled')
      .sort((x, y) => (y.status === 'active') - (x.status === 'active') || Number(y.monetaryValue || 0) - Number(x.monetaryValue || 0))[0];
    if (a) openPaymentsModal(a.id);
  });
}

function renderBrandSummary(sponsor) {
  const relation = normalizeRelation(sponsor.relationshipType);
  const nextText = cobroCubiertoDe(sponsor)
    ? '<strong>' + PAGADO_COMPLETO + '</strong><span>«' + esc(sponsor.nextAction) + '» ya quedó cubierto con los pagos registrados. Toca «Ya lo hice» para poner lo que sigue.</span>'
    : sponsor.nextAction && sponsor.nextActionAt
    ? '<strong>' + esc(sponsor.nextAction) + '</strong><span>' + esc(longDate(sponsor.nextActionAt)) + ' · ' + esc(timingLabel(sponsor.nextActionAt)) + '</span>'
    : '<strong>Sin seguimiento</strong><span>Esta marca necesita próximo movimiento y fecha.</span>';
  $('brandSummaryBody').innerHTML =
    '<section class="next-action-card ' + (sponsor.nextAction && sponsor.nextActionAt ? '' : 'missing') + '">' +
      '<div><span>Lo que sigue</span>' + nextText + '</div>' +
      accionesRapidas(sponsor) +
    '</section>' +
    '<details class="pt-datos"><summary>Datos de la marca · ' + esc(sponsor.contactName || 'sin contacto') + '</summary>' +
    '<section class="drawer-summary-card">' +
      '<div class="summary-field"><span>Tipo</span><strong>' + esc(RELATIONSHIPS[relation]) + '</strong></div>' +
      '<div class="summary-field"><span>Estado</span><strong>' + esc(stageLabel(sponsor.stage, sponsor.status)) + '</strong></div>' +
      '<div class="summary-field"><span>Contacto</span><strong>' + esc(sponsor.contactName || 'Sin contacto') + '</strong></div>' +
      '<div class="summary-field"><span>Valor potencial</span><strong>' + (sponsor.potentialValue != null ? money.format(Number(sponsor.potentialValue)) : 'Sin definir') + '</strong></div>' +
      '<div class="summary-field"><span>Teléfono</span><strong>' + esc(sponsor.phone || '—') + '</strong></div>' +
      '<div class="summary-field"><span>Email</span><strong>' + esc(sponsor.email || '—') + '</strong></div>' +
      '<div class="summary-field"><span>Responsable</span><strong>' + esc(sponsor.ownerName || 'Sin asignar') + '</strong></div>' +
    '</section></details>' +
    (sponsor.notes ? '<section class="notes-card"><span>Nota</span><p>' + esc(sponsor.notes) + '</p></section>' : '') +
    (sponsor.lostReason ? '<section class="notes-card lost-reason-card"><span>Motivo de pérdida</span><p>' + esc(sponsor.lostReason) + '</p></section>' : '') +
    (canWrite ? '<div class="pt-marca-zona"><button type="button" class="secondary mini" data-marca-archiva>Archivar marca</button>' +
      (isPresidency ? '<button type="button" class="pt-link peligro" data-marca-quita>Quitar marca</button>' : '') +
      '<small class="muted">Archivada deja de salir en las listas; la recuperas cuando quieras.</small></div>' : '');
  bindAccionesRapidas();
}

// Seguimiento del entregable (25/10/2026): 7 de 20, quién lo lleva y si está por auditar.
function detalleItem(item) {
  const q = Number(item.quantity || 0), d = Number(item.deliveredQuantity || 0);
  const partes = [q ? (item.deliveredQuantity != null ? d + ' de ' + q : q + (item.unit ? ' ' + item.unit : '')) : null, item.frequency, item.ownerName].filter(Boolean);
  return (partes.length ? '<small class="pt-item-det">' + esc(partes.join(' · ')) + '</small>' : '') +
    (item.auditStatus === 'por_auditar' ? '<em class="pt-auditar">Por auditar</em>' : '');
}
function fotoDeItem(item) {
  const n = evidenceForItem(item.id).length;
  if (item.direction !== 'give' || !item.fulfilled) return '<b>' + (item.fulfilled ? 'Recibido' : 'Pendiente') + '</b>';
  if (!canWrite) return '<b>' + (n ? n + ' foto' + (n === 1 ? '' : 's') : 'Entregado') + '</b>';
  return '<button type="button" class="pt-foto' + (n ? ' con' : '') + '" data-foto-item="' + esc(item.id) + '">' + (n ? n + ' foto' + (n === 1 ? '' : 's') + ' · +' : '+ Foto') + '</button>';
}

function renderExchangeSummary(sponsor) {
  const box = $('brandExchangeSummary');
  if (!box) return;
  const sponsorAgreements = agreementsForSponsor(sponsor.id);
  const items = sponsorAgreements.flatMap((agreement) => itemsForAgreement(agreement.id));
  if (!items.length) {
    box.innerHTML = '<section class="exchange-summary-card empty"><div class="eyebrow">A CAMBIO</div><h3>Qué nos da / qué le damos</h3>' +
      '<p class="muted">Sin elementos capturados todavía. Agrégalos en la pestaña “Acuerdo”.</p></section>';
    return;
  }
  function group(direction, title) {
    const groupItems = items.filter((item) => item.direction === direction && item.auditStatus !== 'venta_aparte');
    if (!groupItems.length) return '';
    const done = groupItems.filter((item) => item.fulfilled).length;
    return '<div class="exchange-summary-group">' +
      '<div class="exchange-summary-head"><h4>' + esc(title) + '</h4><span>' + done + '/' + groupItems.length + ' cumplido(s)</span></div>' +
      '<ul class="exchange-summary-list">' + groupItems.map((item) => (
        '<li class="' + (item.fulfilled ? 'fulfilled' : 'pending') + '"><label class="pt-check">' +
          '<input class="fulfillment-toggle" data-item-id="' + esc(item.id) + '" data-direction="' + esc(item.direction) + '" type="checkbox" ' + (item.fulfilled ? 'checked' : '') + ' ' + (canWrite ? '' : 'disabled') + '>' +
          '<span>' + esc(item.description) + detalleItem(item) + '</span></label>' + fotoDeItem(item) +
          (canWrite && item.direction === 'give' ? '<button type="button" class="pt-mas-item" data-track-item="' + esc(item.id) + '" aria-label="Seguimiento de ' + esc(item.description) + '">···</button>' : '') + '</li>'
      )).join('') + '</ul>' +
    '</div>';
  }
  box.innerHTML = '<section class="exchange-summary-card">' +
    '<div class="drawer-section-head"><div><div class="eyebrow">A CAMBIO</div><h3>Qué nos da / qué le damos</h3><p class="muted tiny">Palomea lo entregado y súbele foto: sale en el reporte.</p></div></div>' +
    group('receive', 'Qué nos da') + group('give', 'Qué le damos') +
  '</section>';
  box.querySelectorAll('.fulfillment-toggle').forEach((input) => input.addEventListener('change', async () => {
    const entregado = input.checked, id = input.dataset.itemId, damos = input.dataset.direction === 'give';
    await setFulfillment(input);
    // Lo que le damos a la marca vale el doble con foto: se ofrece al momento.
    if (entregado && damos && canWrite && !evidenceForItem(id).length && agreementItems.find((i) => i.id === id)?.fulfilled) {
      const ok = await tosConfirm({ kicker: 'PATROCINIOS', title: '¿Le subes una foto?', message: 'La foto de lo entregado sale en el reporte para la marca. Es lo que más convence para renovar.', confirmText: 'Subir foto', cancelText: 'Después' });
      if (ok) { evidenceTargetItemId = id; $('evidenceUploadInput').click(); }
    }
  }));
  box.querySelectorAll('[data-foto-item]').forEach((b) => b.addEventListener('click', () => { evidenceTargetItemId = b.dataset.fotoItem; $('evidenceUploadInput').click(); }));
  box.querySelectorAll('[data-track-item]').forEach((b) => b.addEventListener('click', () => openTrackForm(b.dataset.trackItem)));
  const aparte = items.filter((i) => i.auditStatus === 'venta_aparte');
  if (aparte.length) box.querySelector('.exchange-summary-card')?.insertAdjacentHTML('beforeend', '<p class="pt-aparte">Fuera del patrocinio (venta aparte): ' + aparte.map((i) => esc(i.description)).join(', ') + '</p>');
}

async function openTrackForm(itemId) {
  const item = agreementItems.find((i) => i.id === itemId); if (!item || !canWrite) return;
  // Primero la gente del club (puede tardar); luego los valores, para no pisar lo que ya se escribió.
  const people = await loadPeople();
  const sel = $('trackOwner');
  sel.innerHTML = '<option value="">Sin responsable</option>' + people.map((p) => '<option value="' + esc(p.userId) + '">' + esc(p.name) + '</option>').join('');
  if ($('trackItemId').value === item.id && !$('trackModal').classList.contains('hidden')) return;
  $('trackItemId').value = item.id;
  $('trackTitle').textContent = item.description;
  $('trackSub').textContent = item.externalRef ? 'Referencia ' + item.externalRef : '';
  $('trackDelivered').value = item.deliveredQuantity ?? '';
  $('trackTotal').value = item.quantity != null ? item.quantity + (item.unit ? ' ' + item.unit : '') : 'Sin cantidad';
  sel.value = item.ownerUserId || '';
  $('trackFrequency').value = item.frequency || '';
  $('trackAudit').value = item.auditStatus || '';
  $('trackUrl').value = item.evidenceUrl || '';
  message('trackMessage');
  openModal('trackModal');
}
async function saveTrack(event) {
  event.preventDefault(); message('trackMessage');
  const b = $('saveTrack'); b.disabled = true;
  try {
    await rpc('v2_set_sponsor_item_tracking', { organization_id: ctx.organization_id, item_id: $('trackItemId').value,
      owner_user_id: $('trackOwner').value || null, delivered_quantity: $('trackDelivered').value === '' ? null : Number($('trackDelivered').value),
      frequency: $('trackFrequency').value.trim() || null, audit_status: $('trackAudit').value || null, evidence_url: $('trackUrl').value.trim() || null });
    closeModal(); await load();
  } catch (error) { message('trackMessage', friendly(error)); } finally { b.disabled = false; }
}

async function loadFundedPlayers(sponsorId) {
  try {
    fundedPlayers = await rpc('v2_sponsor_funded_players', { organization_id: ctx.organization_id, sponsor_id: sponsorId });
  } catch {
    fundedPlayers = [];
  }
  if (selectedSponsorId === sponsorId) renderFundedPlayers();
}

function renderFundedPlayers() {
  if (!$('fundedPlayersSection')) return;
  $('fundedPlayersEmpty').classList.toggle('hidden', fundedPlayers.length > 0);
  $('fundedPlayersList').innerHTML = fundedPlayers.map((row) => (
    '<div class="funded-player-row">' +
      '<span><strong>' + esc(row.player_name) + '</strong><small>' +
        (row.funding_mode === 'percentage'
          ? Number(row.sponsor_value) + '% de la mensualidad'
          : money.format(Number(row.sponsor_value)) + ' de ' + money.format(Number(row.monthly_total)) + ' mensuales') +
      '</small></span>' +
      '<b class="' + (row.active ? 'funded-active' : 'funded-inactive') + '">' + (row.active ? 'Activo' : 'Inactivo') + '</b>' +
    '</div>'
  )).join('');
}

async function openFundingModal() {
  if (!canWrite || !selectedSponsorId) return;
  const sponsor = sponsorById(selectedSponsorId);
  $('fundingForm').reset();
  $('fundingPlayerId').value = '';
  $('fundingPlayerResults').classList.add('hidden');
  $('fundingBrandName').textContent = sponsor.name;
  $('fundingMode').value = 'fixed_amount';
  message('fundingMessage');
  if (!billingPlayers.length) {
    try {
      billingPlayers = await rpc('v2_billing_players', { organization_id: ctx.organization_id });
    } catch {
      billingPlayers = [];
    }
  }
  openModal('fundingModal');
}

async function saveFunding(event) {
  event.preventDefault();
  message('fundingMessage');
  const playerId = $('fundingPlayerId').value;
  if (!playerId) {
    message('fundingMessage', 'Busca y selecciona un Tanner de la lista.');
    return;
  }
  const button = $('saveFunding');
  button.disabled = true;
  try {
    await rpc('v2_configure_sponsor_funding', {
      organization_id: ctx.organization_id,
      player_id: playerId,
      benefit_id: null,
      funding_source_name: sponsorById(selectedSponsorId)?.name || 'Patrocinador',
      monthly_total: Number($('fundingMonthlyTotal').value || 0),
      funding_mode: $('fundingMode').value,
      sponsor_value: Number($('fundingSponsorValue').value || 0),
      starts_on: $('fundingStart').value || null,
      ends_on: $('fundingEnd').value || null,
      notes: $('fundingNotes').value.trim() || null,
      sponsor_id: selectedSponsorId,
    });
    closeModal();
    await loadFundedPlayers(selectedSponsorId);
  } catch (error) {
    message('fundingMessage', friendly(error));
  } finally {
    button.disabled = false;
  }
}

let verTodosAcuerdos = false;
function renderBrandAgreements(sponsor) {
  // El vigente arriba; borradores repetidos, finalizados y cancelados, plegados.
  const orden = { active: 0, draft: 1, completed: 2, cancelled: 3 };
  const todos = [...agreementsForSponsor(sponsor.id)].sort((a, b) => (orden[a.status] ?? 9) - (orden[b.status] ?? 9)
    || itemsForAgreement(b.id).length - itemsForAgreement(a.id).length);
  const sponsorAgreements = verTodosAcuerdos ? todos : todos.slice(0, 1);
  $('brandAgreementEmpty').classList.toggle('hidden', sponsorAgreements.length > 0);
  $('brandAgreementList').innerHTML = sponsorAgreements.map((agreement) => {
    const received = itemsForAgreement(agreement.id).filter((item) => item.direction === 'receive');
    const given = itemsForAgreement(agreement.id).filter((item) => item.direction === 'give');
    const progress = agreementProgress(agreement.id);
    const period = agreement.startsOn || agreement.endsOn
      ? (agreement.startsOn ? shortDate(agreement.startsOn) : 'Sin inicio') + ' → ' + (agreement.endsOn ? shortDate(agreement.endsOn) : 'Sin fin')
      : 'Sin vigencia definida';
    const monetaryValue = Number(agreement.monetaryValue || 0);
    const paid = paidTotalForAgreement(agreement.id);
    const paymentStatus = monetaryValue > 0
      ? '<div class="payment-status ' + (paid >= monetaryValue ? '' : 'missing') + '">' +
          '<span>' + money.format(paid) + ' de ' + money.format(monetaryValue) + ' pagado</span>' +
          '<button class="secondary mini payments-button" data-payments-agreement-id="' + esc(agreement.id) + '" type="button">Pagos</button>' +
        '</div>'
      : '';
    return '<article class="agreement-card">' +
      '<div class="agreement-card-head"><span class="agreement-status ' + esc(agreement.status) + '">' + esc(AGREEMENT_STATUSES[agreement.status] || agreement.status) + '</span>' +
      '<strong>' + (agreement.monetaryValue != null ? money.format(Number(agreement.monetaryValue)) : 'Sin valor') + '</strong></div>' +
      '<span class="agreement-period">' + esc(period) + '</span>' +
      (agreement.benefit ? '<p class="agreement-benefit">' + esc(agreement.benefit) + (agreement.discountPercent != null ? ' · ' + esc(agreement.discountPercent) + '%' : '') + '</p>' : '') +
      '<div class="agreement-counts"><span><b>' + received.length + '</b> recibimos</span><span><b>' + given.length + '</b> damos</span><span><b>' + progress.done + '/' + progress.total + '</b> cumplidos</span></div>' +
      paymentStatus +
      (canWrite ? '<div class="pt-acuerdo-acc"><button class="secondary mini edit-agreement-button" data-agreement-id="' + esc(agreement.id) + '" type="button">Editar acuerdo</button>' +
        (agreement.status === 'draft' ? '<button class="pt-link pt-descartar" data-descartar="' + esc(agreement.id) + '" type="button">Descartar borrador</button>' : '') + '</div>' : '') +
    '</article>';
  }).join('');
  const ocultos = todos.length - sponsorAgreements.length;
  if (todos.length > 1) {
    $('brandAgreementList').insertAdjacentHTML('beforeend', '<button type="button" class="pt-link pt-mas-acuerdos">' +
      (verTodosAcuerdos ? 'Ver sólo el principal' : 'Ver ' + ocultos + ' acuerdo' + (ocultos === 1 ? '' : 's') + ' más (borradores e historial)') + '</button>');
    $('brandAgreementList').querySelector('.pt-mas-acuerdos').addEventListener('click', () => { verTodosAcuerdos = !verTodosAcuerdos; renderBrandAgreements(sponsor); });
  }
  $('brandAgreementList').querySelectorAll('[data-descartar]').forEach((b) => b.addEventListener('click', () => descartarBorrador(b.dataset.descartar)));
  $('brandAgreementList').querySelectorAll('[data-agreement-id]').forEach((button) => {
    button.addEventListener('click', () => openAgreementForm(agreements.find((agreement) => agreement.id === button.dataset.agreementId)));
  });
  $('brandAgreementList').querySelectorAll('[data-payments-agreement-id]').forEach((button) => {
    button.addEventListener('click', () => openPaymentsModal(button.dataset.paymentsAgreementId));
  });
}

function renderCommitments(sponsor) {
  const sponsorAgreements = agreementsForSponsor(sponsor.id);
  const items = sponsorAgreements.flatMap((agreement) => itemsForAgreement(agreement.id));
  const fulfilled = items.filter((item) => item.fulfilled).length;
  $('commitmentProgress').textContent = fulfilled + ' de ' + items.length;
  $('commitmentEmpty').classList.toggle('hidden', items.length > 0);
  if (!items.length) {
    $('commitmentList').innerHTML = '';
    return;
  }
  function group(direction, title) {
    const groupItems = items.filter((item) => item.direction === direction);
    if (!groupItems.length) return '';
    return '<section class="commitment-group">' +
      '<div class="commitment-group-head"><h4>' + esc(title) + '</h4><span>' + groupItems.filter((item) => item.fulfilled).length + '/' + groupItems.length + '</span></div>' +
      groupItems.map((item) => {
        const asset = assetById(item.assetId);
        const detail = [
          item.quantity != null ? (item.quantity + ' ' + (item.unit || '')).trim() : '',
          item.estimatedValue != null ? money.format(Number(item.estimatedValue)) : '',
          asset?.name || '',
        ].filter(Boolean).join(' · ');
        const evidence = evidenceForItem(item.id);
        const thumbs = evidence.map((item2) => (
          '<span class="evidence-thumb" data-evidence-photo="' + esc(item2.id) + '"' + (canWrite ? ' data-evidence-note="' + esc(item2.id) + '" role="button" tabindex="0"' : '') + ' title="' + esc(item2.note || (canWrite ? 'Toca para escribir una nota' : '')) + '">' +
            (canWrite ? '<button type="button" class="evidence-delete" data-evidence-id="' + esc(item2.id) + '" data-bucket="' + esc(item2.photoBucket || '') + '" data-path="' + esc(item2.photoPath || '') + '" aria-label="Eliminar evidencia">&times;</button>' : '') +
          '</span>'
        )).join('');
        return '<div class="commitment-item ' + (item.fulfilled ? 'fulfilled' : '') + '">' +
          '<label class="commitment-item-main">' +
            '<input class="fulfillment-toggle" data-item-id="' + esc(item.id) + '" type="checkbox" ' + (item.fulfilled ? 'checked' : '') + ' ' + (canWrite ? '' : 'disabled') + '>' +
            '<span><strong>' + esc(item.description) + '</strong><small>' + esc(detail || (item.fulfilled ? 'Entregado' : 'Pendiente')) + '</small></span>' +
            '<b>' + (item.fulfilled ? 'Entregado' : 'Pendiente') + '</b>' +
          '</label>' +
          '<div class="commitment-evidence">' +
            '<div class="evidence-thumbs">' + thumbs + '</div>' +
            (canWrite ? '<button type="button" class="evidence-add-btn" data-item-id="' + esc(item.id) + '">+ Evidencia</button>' : '') +
          '</div>' +
        '</div>';
      }).join('') +
    '</section>';
  }
  $('commitmentList').innerHTML = group('receive', 'Qué recibimos') + group('give', 'Qué damos');
  $('commitmentList').querySelectorAll('.fulfillment-toggle').forEach((input) => {
    input.addEventListener('change', () => setFulfillment(input));
  });
  $('commitmentList').querySelectorAll('.evidence-add-btn').forEach((button) => {
    button.addEventListener('click', () => {
      evidenceTargetItemId = button.dataset.itemId;
      $('evidenceUploadInput').click();
    });
  });
  $('commitmentList').querySelectorAll('[data-evidence-note]').forEach((el) => {
    el.addEventListener('click', (event) => { if (event.target.closest('.evidence-delete')) return; notaEvidencia(el.dataset.evidenceNote); });
  });
  $('commitmentList').querySelectorAll('.evidence-delete').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      deleteEvidence(button.dataset.evidenceId, button.dataset.bucket, button.dataset.path);
    });
  });
  hydrateEvidenceThumbs();
}

function bindMovimientos() {
  $('movementList').querySelectorAll('[data-mov-edita]').forEach((b) => b.addEventListener('click', () => editaMovimiento(b.dataset.movEdita, false)));
  $('movementList').querySelectorAll('[data-mov-anula]').forEach((b) => b.addEventListener('click', () => editaMovimiento(b.dataset.movAnula, true)));
}
async function notaEvidencia(id) {
  const ev = itemEvidence.find((x) => x.id === id); if (!ev) return;
  const nota = await tosPrompt({ kicker: 'EVIDENCIA', title: 'Nota de la foto', message: 'Sale en el reporte para la marca.', value: ev.note || '', placeholder: 'Ej. Lona en la final del 12 de octubre', confirmText: 'Guardar', maxlength: 300 });
  if (nota === null) return;
  try { await rpc('v2_update_sponsor_evidence_note', { organization_id: ctx.organization_id, evidence_id: id, note: nota || null }); await load(); }
  catch (error) { await tosAlert({ kicker: 'EVIDENCIA', title: 'No se pudo guardar', message: friendly(error) }); }
}
function renderMovements(sponsor) {
  const sponsorMovements = movements.filter((movement) => movement.sponsorId === sponsor.id);
  $('movementEmpty').classList.toggle('hidden', sponsorMovements.length > 0);
  $('movementList').innerHTML = sponsorMovements.map((movement) => (
    '<article class="timeline-item">' +
      '<span class="timeline-dot"></span><div>' +
        '<div class="timeline-head"><strong>' + esc(MOVEMENT_TYPES[movement.type] || movement.type) + '</strong><time>' + esc(longDate(movement.occurredAt)) + '</time></div>' +
        '<p>' + esc(movement.result) + '</p>' +
        (movement.nextAction ? '<small>Próximo: ' + esc(movement.nextAction) + ' · ' + esc(shortDate(movement.nextActionAt)) + '</small>' : '') +
        (canWrite ? '<span class="pt-mov-acc"><button type="button" class="pt-link" data-mov-edita="' + esc(movement.id) + '">Editar</button><button type="button" class="pt-link peligro" data-mov-anula="' + esc(movement.id) + '">Anular</button></span>' : '') +
      '</div>' +
    '</article>'
  )).join('');
  bindMovimientos();
}

async function editaMovimiento(id, anular) {
  const m = movements.find((x) => x.id === id); if (!m) return;
  try {
    if (anular) {
      if (!(await tosConfirm({ kicker: 'SEGUIMIENTO', title: '¿Anular este movimiento?', message: 'Deja de verse en el historial. Úsalo para lo capturado por error.', confirmText: 'Sí, anular', danger: true }))) return;
      await rpc('v2_update_sponsor_movement', { organization_id: ctx.organization_id, movement_id: id, movement_type: m.type, result: m.result, voided: true });
    } else {
      const texto = await tosPrompt({ kicker: 'SEGUIMIENTO · ' + (MOVEMENT_TYPES[m.type] || m.type), title: 'Corregir lo que pasó', value: m.result, multiline: true, required: true, requiredText: 'Escribe qué pasó.', confirmText: 'Guardar', maxlength: 2000 });
      if (texto === null) return;
      await rpc('v2_update_sponsor_movement', { organization_id: ctx.organization_id, movement_id: id, movement_type: m.type, result: texto, voided: false });
    }
    await load();
  } catch (error) { await tosAlert({ kicker: 'SEGUIMIENTO', title: 'No se pudo', message: friendly(error) }); }
}
function openModal(id) {
  document.querySelectorAll('.workspace-modal').forEach((modal) => modal.classList.add('hidden'));
  $(id).classList.remove('hidden');
  $(id).scrollTop = 0;
  $('backdrop').classList.remove('hidden');
  document.body.classList.add('workspace-open');
  setTimeout(() => $(id).querySelector('input:not([type="hidden"]),select,textarea')?.focus(), 30);
}

function closeModal() {
  document.querySelectorAll('.workspace-modal').forEach((modal) => modal.classList.add('hidden'));
  if ($('brandDrawer').classList.contains('hidden')) {
    $('backdrop').classList.add('hidden');
    document.body.classList.remove('workspace-open');
  }
}

function resetSponsorForm() {
  $('sponsorForm').reset();
  $('sponsorOwner').options[0].textContent = 'Sin responsable · le llega a Presidencia';
  $('sponsorId').value = '';
  $('sponsorRelationship').value = 'sponsorship';
  $('sponsorStage').value = 'radar';
  $('sponsorModalTitle').textContent = 'Nueva marca';
  $('saveSponsor').textContent = 'Guardar marca';
  $('sponsorLogoHint').textContent = 'PNG con fondo transparente, de preferencia.';
  toggleLostReasonField('radar');
  message('sponsorMessage');
}

function openSponsorForm(sponsor = null) {
  if (!canWrite) return;
  resetSponsorForm();
  if (sponsor) {
    $('sponsorId').value = sponsor.id;
    $('sponsorName').value = sponsor.name || '';
    $('sponsorRelationship').value = normalizeRelation(sponsor.relationshipType);
    $('sponsorStage').value = normalizeStage(sponsor.stage, sponsor.status);
    $('sponsorContact').value = sponsor.contactName || '';
    $('sponsorPhone').value = mxPhoneDisplayFromStored(sponsor.phone);
    $('sponsorEmail').value = sponsor.email || '';
    $('sponsorWeb').value = sponsor.website || '';
    if (sponsor.logoPath) $('sponsorLogoHint').textContent = 'Ya tiene logo. Elige otro sólo si lo quieres cambiar.';
    $('sponsorPotential').value = sponsor.potentialValue ?? '';
    loadPeople().then(() => { if ($('sponsorId').value === sponsor.id) $('sponsorOwner').value = sponsor.ownerUserId || ''; });
    // Una marca con responsable escrito a mano de antes: se ve, pero hay que elegir a la persona.
    if (sponsor.ownerName && !sponsor.ownerUserId) $('sponsorOwner').options[0].textContent = 'Antes: ' + sponsor.ownerName + ' · elige a la persona';
    $('sponsorNextAction').value = sponsor.nextAction || '';
    $('sponsorNextDate').value = toDateInput(sponsor.nextActionAt);
    $('sponsorLostReason').value = sponsor.lostReason || '';
    $('sponsorNotes').value = sponsor.notes || '';
    $('sponsorModalTitle').textContent = 'Editar marca';
    $('saveSponsor').textContent = 'Guardar cambios';
    toggleLostReasonField($('sponsorStage').value);
  }
  openModal('sponsorModal');
}

async function saveSponsor(event) {
  event.preventDefault();
  message('sponsorMessage');
  const phoneRaw = $('sponsorPhone').value.trim();
  let phoneValue = phoneRaw || null;
  if (phoneRaw && !phoneRaw.startsWith('+')) {
    const phoneDigits = phoneRaw.replace(/\D/g, '');
    if (phoneDigits.length !== 10) {
      message('sponsorMessage', 'El teléfono debe tener 10 dígitos. Ejemplo: 477 274 6136.');
      return;
    }
    phoneValue = phoneDigits;
  }
  let web = null;
  try { web = ligaDeMarca($('sponsorWeb').value); }
  catch (error) { message('sponsorMessage', error.message); return; }
  const logo = $('sponsorLogo').files?.[0] || null;
  const button = $('saveSponsor');
  button.disabled = true;
  try {
    const relationship = $('sponsorRelationship').value;
    const stage = $('sponsorStage').value;
    const id = await rpc('v2_upsert_sponsor_admin', {
      organization_id: ctx.organization_id,
      sponsor_id: $('sponsorId').value || null,
      name: $('sponsorName').value.trim(),
      sponsor_type: RELATIONSHIPS[relationship],
      contact_name: $('sponsorContact').value.trim() || null,
      phone: phoneValue,
      email: $('sponsorEmail').value.trim() || null,
      status: statusFromStage(stage),
      tier: null,
      relationship_type: relationship,
      stage,
      potential_value: $('sponsorPotential').value === '' ? null : Number($('sponsorPotential').value),
      next_action: $('sponsorNextAction').value.trim() || null,
      next_action_at: dateToIso($('sponsorNextDate').value),
      notes: $('sponsorNotes').value.trim() || null,
      owner_name: (clubPeople && clubPeople.length)
        ? ($('sponsorOwner').selectedOptions[0]?.dataset.name || null)
        : (sponsors.find(s => s.id === $('sponsorId').value)?.ownerName || null),
      lost_reason: stage === 'lost' ? ($('sponsorLostReason').value.trim() || null) : null,
    });
    // Si algo de aquí falla, al reintentar se edita esta marca: no se duplica.
    $('sponsorId').value = id;
    if (web !== (sponsors.find(s => s.id === id)?.website || null)) await rpc('v2_set_sponsor_web', { organization_id: ctx.organization_id, sponsor_id: id, website: web });
    if (logo) await guardaLogo(id, logo);
    const anterior = sponsors.find(s => s.id === id)?.ownerUserId || null;
    const elegido = $('sponsorOwner').value || null;
    // Si la lista de personas no cargó, no se toca el responsable (no se borra por accidente).
    if (clubPeople && clubPeople.length && elegido !== anterior) await rpc('v2_set_sponsor_owner', { organization_id: ctx.organization_id, sponsor_id: id, user_id: elegido });
    closeModal();
    await load();
    openBrand(id);
  } catch (error) {
    message('sponsorMessage', friendly(error));
  } finally {
    button.disabled = false;
  }
}

function renderBeneficiaries() {
  $('beneficiaryOptions').innerHTML = Object.entries(BENEFICIARIES).map(([code, label]) => (
    '<label><input type="checkbox" name="beneficiary" value="' + code + '"><span>' + esc(label) + '</span></label>'
  )).join('');
}

function resetAgreementForm() {
  $('agreementForm').reset();
  $('agreementId').value = '';
  $('agreementStatus').value = 'draft';
  $('agreementModalTitle').textContent = 'Nuevo acuerdo';
  $('receivedItems').innerHTML = '';
  $('givenItems').innerHTML = '';
  addItemRow('receive');
  addItemRow('give');
  message('agreementMessage');
}

function openAgreementForm(agreement = null) {
  if (!canWrite || !selectedSponsorId) return;
  const sponsor = sponsorById(selectedSponsorId);
  resetAgreementForm();
  $('agreementSponsorId').value = sponsor.id;
  $('agreementBrandName').textContent = sponsor.name;
  $('benefitFields').classList.toggle('hidden', normalizeRelation(sponsor.relationshipType) !== 'benefit_agreement');
  if (agreement) {
    $('agreementId').value = agreement.id;
    $('agreementStatus').value = agreement.status || 'draft';
    $('agreementValue').value = agreement.monetaryValue ?? '';
    $('agreementStart').value = agreement.startsOn || '';
    $('agreementEnd').value = agreement.endsOn || '';
    $('agreementBenefit').value = agreement.benefit || '';
    $('agreementDiscount').value = agreement.discountPercent ?? '';
    $('agreementRedemption').value = agreement.redemptionInstructions || '';
    const beneficiaries = Array.isArray(agreement.beneficiaries) ? agreement.beneficiaries : [];
    document.querySelectorAll('[name="beneficiary"]').forEach((input) => {
      input.checked = beneficiaries.includes(input.value);
    });
    $('agreementNotes').value = agreement.notes || '';
    $('receivedItems').innerHTML = '';
    $('givenItems').innerHTML = '';
    let received = itemsForAgreement(agreement.id).filter((item) => item.direction === 'receive');
    let given = itemsForAgreement(agreement.id).filter((item) => item.direction === 'give');
    if (!received.length && Array.isArray(agreement.benefitsReceived)) {
      received = agreement.benefitsReceived.map((description) => ({ type: 'other', description }));
    }
    if (!received.length && agreement.monetaryValue != null && Number(agreement.monetaryValue) > 0) {
      received = [{ type: 'money', description: 'Aportación económica', estimatedValue: agreement.monetaryValue }];
    }
    if (!given.length && Array.isArray(agreement.deliverables)) {
      given = agreement.deliverables.map((description) => ({ type: 'other', description }));
    }
    received.forEach((item) => addItemRow('receive', item));
    given.forEach((item) => addItemRow('give', item));
    $('agreementModalTitle').textContent = 'Editar acuerdo';
  }
  openModal('agreementModal');
}

function typeOptions(direction, selected) {
  const options = direction === 'receive' ? RECEIVE_TYPES : GIVE_TYPES;
  return Object.entries(options).map(([value, label]) => (
    '<option value="' + value + '" ' + (selected === value ? 'selected' : '') + '>' + esc(label) + '</option>'
  )).join('');
}

function assetOptions(selected) {
  return '<option value="">Sin Activo Tanner</option>' + assets.map((asset) => (
    '<option value="' + esc(asset.id) + '" ' + (selected === asset.id ? 'selected' : '') + '>' +
    esc(asset.name) + ' · ' + esc(ASSET_AVAILABILITY[asset.availability] || '') + '</option>'
  )).join('');
}

function addItemRow(direction, item = {}) {
  const container = direction === 'receive' ? $('receivedItems') : $('givenItems');
  const row = document.createElement('article');
  row.className = 'item-editor';
  // Con su id el servidor lo actualiza en su lugar y no se pierden sus fotos (h40).
  row.dataset.itemId = item.id || '';
  const defaultType = item.type || (direction === 'receive' ? 'money' : 'advertising');
  row.innerHTML =
    // Compacto (24/10/2026): qué es, en grande; tipo, cuánto y unidad en un renglón; valor y activo plegados.
    '<div class="item-editor-head"><input class="item-description" maxlength="500" required value="' + esc(item.description || '') + '" placeholder="' + (direction === 'receive' ? '¿Qué nos dan? Ej. 30 jerseys' : '¿Qué les damos? Ej. Lona en la cancha 1') + '" aria-label="Descripción">' +
      '<button class="remove-item" type="button" aria-label="Quitar elemento">Quitar</button></div>' +
    '<div class="item-editor-grid pt-item-fila">' +
      '<label>Tipo<select class="item-type">' + typeOptions(direction, defaultType) + '</select></label>' +
      '<label>Cantidad<input class="item-quantity" type="number" min="0" step="0.01" value="' + (item.quantity ?? '') + '" inputmode="decimal" placeholder="—"></label>' +
      '<label>Unidad<input class="item-unit" maxlength="60" value="' + esc(item.unit || '') + '" placeholder="piezas"></label>' +
    '</div>' +
    '<details class="pt-item-mas"' + (item.estimatedValue != null || item.assetId ? ' open' : '') + '><summary>Valor' + (direction === 'give' ? ' y activo Tanner' : '') + '</summary><div class="item-editor-grid">' +
      '<label>Valor estimado<input class="item-value" type="number" min="0" step="0.01" value="' + (item.estimatedValue ?? '') + '" inputmode="decimal" placeholder="$"></label>' +
      (direction === 'give' ? '<label>Activo Tanner<select class="item-asset">' + assetOptions(item.assetId || '') + '</select></label>' : '') +
    '</div></details>' +
    '<label class="item-done"><input class="item-fulfilled" type="checkbox" ' + (item.fulfilled ? 'checked' : '') + '><span>' +
    (direction === 'receive' ? 'Ya lo recibimos' : 'Ya lo entregamos') + '</span></label>';
  row.querySelector('.remove-item').addEventListener('click', () => row.remove());
  if (direction === 'give') {
    row.querySelector('.item-asset').addEventListener('change', (event) => {
      const asset = assetById(event.target.value);
      if (!asset) return;
      row.querySelector('.item-type').value = 'tanner_asset';
      if (!row.querySelector('.item-description').value.trim()) row.querySelector('.item-description').value = asset.name;
      if (!row.querySelector('.item-value').value && asset.price != null) row.querySelector('.item-value').value = asset.price;
    });
  }
  container.appendChild(row);
}

function collectItems(direction) {
  const container = direction === 'receive' ? $('receivedItems') : $('givenItems');
  return [...container.querySelectorAll('.item-editor')].map((row) => ({
    id: row.dataset.itemId || null,
    type: row.querySelector('.item-type').value,
    description: row.querySelector('.item-description').value.trim(),
    quantity: row.querySelector('.item-quantity').value === '' ? null : Number(row.querySelector('.item-quantity').value),
    unit: row.querySelector('.item-unit').value.trim() || null,
    estimatedValue: row.querySelector('.item-value').value === '' ? null : Number(row.querySelector('.item-value').value),
    assetId: row.querySelector('.item-asset')?.value || null,
    fulfilled: row.querySelector('.item-fulfilled').checked,
  }));
}

async function saveAgreement(event) {
  event.preventDefault();
  message('agreementMessage');
  const button = $('saveAgreement');
  button.disabled = true;
  try {
    const received = collectItems('receive');
    const given = collectItems('give');
    const calculatedValue = received.reduce((sum, item) => sum + Number(item.estimatedValue || 0), 0);
    await rpc('v2_save_sponsor_agreement', {
      organization_id: ctx.organization_id,
      agreement_id: $('agreementId').value || null,
      sponsor_id: $('agreementSponsorId').value,
      starts_on: $('agreementStart').value || null,
      ends_on: $('agreementEnd').value || null,
      agreement_value: $('agreementValue').value === '' ? (calculatedValue || null) : Number($('agreementValue').value),
      status: $('agreementStatus').value,
      notes: $('agreementNotes').value.trim() || null,
      benefit: $('agreementBenefit').value.trim() || null,
      discount_percent: $('agreementDiscount').value === '' ? null : Number($('agreementDiscount').value),
      beneficiaries: [...document.querySelectorAll('[name="beneficiary"]:checked')].map((input) => input.value),
      redemption_instructions: $('agreementRedemption').value.trim() || null,
      received_items: received,
      given_items: given,
    });
    closeModal();
    await load();
    switchDrawerView('brand-agreement');
  } catch (error) {
    message('agreementMessage', friendly(error));
  } finally {
    button.disabled = false;
  }
}

/* Descartar un borrador (25/10/2026): pasa a Cancelado con todo y sus
   elementos y fotos (no se borra nada); deja de contar en Hoy y en el reporte. */
async function descartarBorrador(agreementId) {
  const a = agreements.find((x) => x.id === agreementId); if (!a || a.status !== 'draft') return;
  const items = itemsForAgreement(a.id);
  const ok = await tosConfirm({ kicker: 'PATROCINIOS', title: '¿Descartar este borrador?',
    message: items.length ? 'Tiene ' + items.length + ' elementos. Queda como Cancelado (no se borra) y deja de contar.' : 'Queda como Cancelado y deja de contar.',
    confirmText: 'Sí, descartar', danger: true });
  if (!ok) return;
  const comoItem = (i) => ({ id: i.id, type: i.type, description: i.description, quantity: i.quantity ?? null, unit: i.unit || null, estimatedValue: i.estimatedValue ?? null, assetId: i.assetId || null, fulfilled: !!i.fulfilled });
  try {
    await rpc('v2_save_sponsor_agreement', { organization_id: ctx.organization_id, agreement_id: a.id, sponsor_id: a.sponsorId,
      starts_on: a.startsOn || null, ends_on: a.endsOn || null, agreement_value: a.monetaryValue ?? null, status: 'cancelled',
      notes: a.notes || null, benefit: a.benefit || null, discount_percent: a.discountPercent ?? null, beneficiaries: a.beneficiaries || [],
      redemption_instructions: a.redemptionInstructions || null,
      received_items: items.filter((i) => i.direction === 'receive').map(comoItem), given_items: items.filter((i) => i.direction === 'give').map(comoItem) });
    await load(); switchDrawerView('brand-agreement');
  } catch (error) { await tosAlert({ kicker: 'PATROCINIOS', title: 'No se pudo descartar', message: friendly(error) }); }
}

// Vigencia de 6 o 12 meses en un toque: desde el inicio (o desde hoy).
function ponVigencia(meses) {
  const ini = $('agreementStart').value || hoyIso();
  $('agreementStart').value = ini;
  const [y, m, d] = ini.split('-').map(Number);
  const fin = new Date(Date.UTC(y, m - 1 + Number(meses), d));
  fin.setUTCDate(fin.getUTCDate() - 1);
  $('agreementEnd').value = fin.toISOString().slice(0, 10);
}

async function setFulfillment(input) {
  input.disabled = true;
  try {
    await rpc('v2_set_sponsor_item_fulfillment', {
      organization_id: ctx.organization_id,
      item_id: input.dataset.itemId,
      fulfilled: input.checked,
    });
    await load();
  } catch (error) {
    input.checked = !input.checked;
    await tosAlert({ kicker: 'PATROCINIOS', title: 'No se pudo actualizar', message: friendly(error) });
  } finally {
    input.disabled = !canWrite;
  }
}

function resetAssetForm() {
  $('assetForm').reset();
  $('assetId').value = '';
  $('assetCategory').value = 'digital';
  $('assetAvailability').value = 'available';
  $('assetEntity').value = 'TC';
  $('assetPriceStatus').value = 'por_cotizar';
  $('assetModalTitle').textContent = 'Agregar Activo Tanner';
  $('saveAsset').textContent = 'Guardar activo';
  $('archiveAsset').classList.add('hidden');
  pendingAssetPhoto = null;
  $('assetPhotoSection').classList.remove('hidden');
  $('assetPhotoAction').textContent = 'Agregar foto';
  $('assetPhotoBox').innerHTML = '<span>Sin foto</span>';
  $('assetPhotoRemove').classList.add('hidden');
  message('assetMessage');
  message('assetPhotoMessage');
}

function openAssetForm(asset = null) {
  if (!canWrite) return;
  resetAssetForm();
  if (asset) {
    $('assetId').value = asset.id;
    $('assetName').value = asset.name || '';
    $('assetCategory').value = categoriaDe(asset);
    $('assetAvailability').value = ASSET_AVAILABILITY[asset.availability] ? asset.availability : 'available';
    $('assetPrice').value = asset.price ?? '';
    $('assetEntity').value = asset.entity || 'TC';
    $('assetChannel').value = asset.channel || '';
    $('assetUnit').value = asset.unit || '';
    $('assetFamily').value = asset.family || '';
    $('assetValidation').value = asset.validation || '';
    $('assetPriceStatus').value = asset.priceStatus || 'por_cotizar';
    $('assetInternalNotes').value = asset.internalNotes || '';
    $('assetDescription').value = asset.description || '';
    $('assetModalTitle').textContent = 'Editar Activo Tanner';
    $('saveAsset').textContent = 'Guardar cambios';
    $('archiveAsset').classList.remove('hidden');
    if (asset.photoPath) {
      $('assetPhotoAction').textContent = 'Cambiar foto';
      $('assetPhotoRemove').classList.remove('hidden');
      signedUrl(asset.photoBucket, asset.photoPath).then((url) => {
        if (url) $('assetPhotoBox').innerHTML = '<img src="' + url + '" alt="">';
      }).catch(() => {});
    }
  }
  openModal('assetModal');
}

async function saveAsset(event) {
  event.preventDefault();
  message('assetMessage');
  const button = $('saveAsset');
  button.disabled = true;
  try {
    const id = await rpc('v2_upsert_sponsor_asset_admin', {
      organization_id: ctx.organization_id,
      asset_id: $('assetId').value || null,
      name: $('assetName').value.trim(),
      category: $('assetCategory').value,
      price: $('assetPrice').value === '' ? null : Number($('assetPrice').value),
      description: $('assetDescription').value.trim() || null,
      availability: $('assetAvailability').value,
      entity: $('assetEntity').value,
      channel: $('assetChannel').value.trim() || null,
      unit: $('assetUnit').value.trim() || null,
      family: $('assetFamily').value.trim() || null,
      validation: $('assetValidation').value.trim() || null,
      internal_notes: $('assetInternalNotes').value.trim() || null,
      price_status: $('assetPriceStatus').value,
    });
    if (pendingAssetPhoto && id) {
      // El activo ya existe: si la foto falla, queda abierto como edición para reintentar.
      const file = pendingAssetPhoto;
      pendingAssetPhoto = null;
      $('assetId').value = id;
      $('assetModalTitle').textContent = 'Editar Activo Tanner';
      $('saveAsset').textContent = 'Guardar cambios';
      if (!(await uploadAssetPhoto(file))) { await load(); return; }
    }
    closeModal();
    await load();
    switchView('assets');
  } catch (error) {
    message('assetMessage', friendly(error));
  } finally {
    button.disabled = false;
  }
}

async function quitaFotoActivo() {
  const id = $('assetId').value; if (!id) return;
  if (!(await tosConfirm({ kicker: 'ACTIVO', title: '¿Quitar la foto?', message: 'El activo queda sin foto en el catálogo y en las cotizaciones.', confirmText: 'Sí, quitar', danger: true }))) return;
  try { await rpc('v2_clear_sponsor_asset_photo', { organization_id: ctx.organization_id, asset_id: id }); await load(); openAssetForm(assetById(id)); }
  catch (error) { message('assetPhotoMessage', friendly(error)); }
}
async function archiveAsset() {
  const id = $('assetId').value;
  if (!id) return;
  const ok = await tosConfirm({ kicker: 'PATROCINIOS', title: '¿Retirar este activo?',
    message: 'Deja de ofrecerse en el inventario. Los acuerdos anteriores conservan su historial.',
    confirmText: 'Sí, retirar', danger: true });
  if (!ok) return;
  $('archiveAsset').disabled = true;
  try {
    await rpc('v2_archive_sponsor_asset_admin', { organization_id: ctx.organization_id, asset_id: id });
    closeModal();
    await load();
  } catch (error) {
    message('assetMessage', friendly(error));
  } finally {
    $('archiveAsset').disabled = false;
  }
}

function openMovementForm() {
  if (!canWrite || !selectedSponsorId) return;
  const sponsor = sponsorById(selectedSponsorId);
  $('movementForm').reset();
  $('movementBrandName').textContent = sponsor.name;
  $('movementNextAction').value = sponsor.nextAction || '';
  $('movementNextDate').value = toDateInput(sponsor.nextActionAt);
  message('movementMessage');
  openModal('movementModal');
}

async function saveMovement(event) {
  event.preventDefault();
  message('movementMessage');
  const button = $('saveMovement');
  button.disabled = true;
  try {
    await rpc('v2_register_sponsor_movement', {
      organization_id: ctx.organization_id,
      sponsor_id: selectedSponsorId,
      movement_type: $('movementType').value,
      result: $('movementResult').value.trim(),
      next_action: $('movementNextAction').value.trim() || null,
      next_action_at: dateToIso($('movementNextDate').value),
    });
    closeModal();
    await load();
    switchDrawerView('brand-followup');
  } catch (error) {
    message('movementMessage', friendly(error));
  } finally {
    button.disabled = false;
  }
}

function openPaymentsModal(agreementId) {
  const agreement = agreements.find((candidate) => candidate.id === agreementId);
  if (!agreement) return;
  paymentsAgreementId = agreementId;
  const sponsor = sponsorById(agreement.sponsorId);
  $('paymentsBrandName').textContent = sponsor?.name || '';
  $('paymentForm').reset();
  $('paymentPaidOn').value = new Date().toISOString().slice(0, 10);
  editingPaymentId = null; $('savePayment').textContent = 'Registrar pago'; $('paymentCancelEdit').classList.add('hidden');
  message('paymentMessage');
  $('paymentForm').classList.toggle('hidden', !canWrite);
  renderPaymentsModal();
  openModal('paymentsModal');
}

function renderPaymentsModal() {
  const agreement = agreements.find((candidate) => candidate.id === paymentsAgreementId);
  if (!agreement) return;
  const monetaryValue = Number(agreement.monetaryValue || 0);
  const rows = paymentsForAgreement(paymentsAgreementId).slice().sort((a, b) => (b.paidOn || '').localeCompare(a.paidOn || ''));
  const paid = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  $('paymentsSummary').textContent = money.format(paid) + ' de ' + money.format(monetaryValue) + ' pagado';
  $('paymentsSummary').className = 'payments-summary ' + (paid >= monetaryValue && monetaryValue > 0 ? '' : 'missing');
  $('paymentEmpty').classList.toggle('hidden', rows.length > 0);
  $('paymentList').innerHTML = rows.map((payment) => (
    '<div class="payment-row">' +
      '<div><strong>' + money.format(Number(payment.amount || 0)) + '</strong>' +
      '<small>' + esc(shortDate(payment.paidOn)) + (payment.method ? ' · ' + esc(PAYMENT_METHODS[payment.method] || payment.method) : '') +
      (payment.reference ? ' · ' + esc(payment.reference) : '') + '</small>' +
      (payment.note ? '<small class="payment-note">' + esc(payment.note) + '</small>' : '') + '</div>' +
      (canWrite ? '<span class="pt-pago-acc"><button type="button" class="secondary mini edit-payment-button" data-payment-id="' + esc(payment.id) + '">Editar</button><button type="button" class="text-danger mini delete-payment-button" data-payment-id="' + esc(payment.id) + '">Eliminar</button></span>' : '') +
    '</div>'
  )).join('');
  $('paymentList').querySelectorAll('.delete-payment-button').forEach((button) => {
    button.addEventListener('click', () => deletePayment(button.dataset.paymentId));
  });
  $('paymentList').querySelectorAll('.edit-payment-button').forEach((button) => {
    button.addEventListener('click', () => editaPago(button.dataset.paymentId));
  });
}

async function savePayment(event) {
  event.preventDefault();
  message('paymentMessage');
  if (!paymentsAgreementId) return;
  const button = $('savePayment');
  button.disabled = true;
  try {
    const campos = { amount: Number($('paymentAmount').value || 0), paid_on: $('paymentPaidOn').value || null, method: $('paymentMethod').value || null,
      reference: $('paymentReference').value.trim() || null, note: $('paymentNote').value.trim() || null };
    if (editingPaymentId) await rpc('v2_update_sponsor_payment', { organization_id: ctx.organization_id, payment_id: editingPaymentId, ...campos });
    else await rpc('v2_add_sponsor_agreement_payment', { organization_id: ctx.organization_id, agreement_id: paymentsAgreementId, ...campos });
    await load();
    openPaymentsModal(paymentsAgreementId);
  } catch (error) {
    message('paymentMessage', friendly(error));
  } finally {
    button.disabled = false;
  }
}

function editaPago(id) {
  const p = payments.find((x) => x.id === id); if (!p) return;
  editingPaymentId = id;
  $('paymentAmount').value = p.amount ?? ''; $('paymentPaidOn').value = String(p.paidOn || '').slice(0, 10);
  $('paymentMethod').value = p.method || ''; $('paymentReference').value = p.reference || ''; $('paymentNote').value = p.note || '';
  $('savePayment').textContent = 'Guardar cambios'; $('paymentCancelEdit').classList.remove('hidden');
  $('paymentAmount').focus();
}
async function deletePayment(paymentId) {
  if (!canWrite || !paymentId) return;
  const ok = await tosConfirm({ kicker: 'PATROCINIOS', title: '¿Eliminar este pago?',
    message: 'Se borra del registro del convenio y el saldo se recalcula.',
    confirmText: 'Sí, eliminar', danger: true });
  if (!ok) return;
  try {
    await rpc('v2_delete_sponsor_agreement_payment', { organization_id: ctx.organization_id, payment_id: paymentId });
    await load();
    openPaymentsModal(paymentsAgreementId);
  } catch (error) {
    await tosAlert({ kicker: 'PATROCINIOS', title: 'No se pudo eliminar el pago', message: friendly(error) });
  }
}

async function imageToDataUrl(url) {
  const response = await fetch(url);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// Las fotos del reporte, en JPEG y a un tamaño que no infle el PDF.
async function fotoJpeg(url, lado = 1000) {
  const img = await new Promise((resolve, reject) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
  const r = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { data: c.toDataURL('image/jpeg', .82), w: c.width, h: c.height };
}

/* Reporte para el patrocinador (24/10/2026): "Esto hicimos por tu marca",
   con las evidencias. Se arma aquí y se comparte por WhatsApp. */
async function sponsorReport() {
  const sponsor = sponsorById(selectedSponsorId);
  if (!sponsor) return;
  const button = $('sponsorReportButton'), original = button.textContent;
  button.disabled = true; button.textContent = 'Armando…';
  try {
    const hoy = hoyIso();
    // Si no se pueden leer las vistas en la app, el reporte sale sin esa parte.
    const enApp = await rpc('v2_sponsor_home_stats', { organization_id: ctx.organization_id, sponsor_id: sponsor.id }).catch(() => []);
    const tarjeta = await rpc('v2_tarjeta_usos_marca', { organization_id: ctx.organization_id, sponsor_id: sponsor.id }).catch(() => []);
    const datos = datosDelReporte({ sponsor, agreements, items: agreementItems, evidence: itemEvidence, becados: fundedPlayers, enApp: enApp || [], tarjeta: tarjeta || [], hoy });
    if (!datos.total && !datos.recibido.length && !datos.becados.length && !datos.enApp.length && !datos.tarjeta.length) {
      await tosAlert({ kicker: 'PATROCINIOS', title: 'Todavía no hay qué reportar', message: 'Captura en el acuerdo lo que le damos a la marca y palomea lo entregado. Con eso se arma el reporte.' });
      return;
    }
    const fotos = {};
    const evidencias = datos.hechos.flatMap((h) => h.fotos).slice(0, 24);
    await Promise.all(evidencias.map(async (ev) => {
      try { const url = await signedUrl(ev.photoBucket, ev.photoPath); if (url) fotos[ev.photoPath] = await fotoJpeg(url); } catch { /* sin esa foto: el compromiso sale en lista */ }
    }));
    const doc = await reportePdf({ datos, club: nombreDelClub(ctx), fotos });
    const nombre = nombreDelReporte(sponsor.name, hoy);
    // Compartir necesita un toque nuevo: armar el PDF tarda y el navegador lo olvida.
    const ok = await tosConfirm({ kicker: 'PATROCINIOS', title: 'Reporte listo',
      message: datos.cumplidos + ' de ' + datos.total + ' compromisos cumplidos · ' + datos.fotos + ' fotos. Mándaselo a ' + (sponsor.contactName || sponsor.name) + ' por WhatsApp.',
      confirmText: 'Compartir', cancelText: 'Cerrar' });
    if (!ok) return;
    const archivo = new File([doc.output('blob')], nombre, { type: 'application/pdf' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) { await navigator.share({ files: [archivo], title: nombre, text: 'Reporte de patrocinio · ' + sponsor.name }); return; }
    } catch (e) { if (e?.name === 'AbortError') return; }
    doc.save(nombre);
  } catch (error) {
    await tosAlert({ kicker: 'PATROCINIOS', title: 'No pudimos armar el reporte', message: friendly(error) });
  } finally {
    button.disabled = false; button.textContent = original;
  }
}

async function exportSponsorKit() {
  const sponsor = sponsorById(selectedSponsorId);
  if (!sponsor) return;
  const button = $('exportSponsorKit');
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = 'Generando…';
  try {
    const { jsPDF } = await import('/vendor/jspdf.mjs');
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 40;
    let y = margin;

    function ensureSpace(height) {
      if (y + height > pageHeight - margin) { doc.addPage(); y = margin; }
    }
    function heading(text, size = 14) {
      ensureSpace(size + 10);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(size); doc.setTextColor(11, 48, 56);
      doc.text(text, margin, y); y += size + 8;
    }
    function label(text) {
      ensureSpace(14);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(70, 85, 88);
      doc.text(text, margin, y); y += 15;
    }

    doc.setFillColor(7, 25, 30); doc.rect(0, 0, pageWidth, 66, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(17);
    doc.text(nombreDelClub(ctx), margin, 30);
    doc.setFontSize(11); doc.setFont('helvetica', 'normal');
    doc.text('Kit de patrocinio · ' + sponsor.name, margin, 48);
    y = 92;

    heading(sponsor.name, 17);
    label('Tipo: ' + (RELATIONSHIPS[normalizeRelation(sponsor.relationshipType)] || '—'));
    label('Etapa: ' + stageLabel(sponsor.stage, sponsor.status));
    label('Contacto: ' + (sponsor.contactName || '—') + (sponsor.phone ? ' · ' + sponsor.phone : '') + (sponsor.email ? ' · ' + sponsor.email : ''));
    y += 4;

    const sponsorAgreements = agreementsForSponsor(sponsor.id);
    if (sponsorAgreements.length) {
      sponsorAgreements.forEach((agreement) => {
        heading('Acuerdo', 12);
        const period = agreement.startsOn || agreement.endsOn
          ? (agreement.startsOn ? shortDate(agreement.startsOn) : 'Sin inicio') + ' → ' + (agreement.endsOn ? shortDate(agreement.endsOn) : 'Sin fin')
          : 'Sin vigencia definida';
        label('Periodo: ' + period + ' · Estado: ' + (AGREEMENT_STATUSES[agreement.status] || agreement.status) +
          (agreement.monetaryValue != null ? ' · Valor: ' + money.format(Number(agreement.monetaryValue)) : ''));
        const items = itemsForAgreement(agreement.id);
        ['receive', 'give'].forEach((direction) => {
          const groupItems = items.filter((item) => item.direction === direction);
          if (!groupItems.length) return;
          ensureSpace(16);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(20, 40, 45);
          doc.text(direction === 'receive' ? 'Qué recibimos' : 'Qué damos', margin, y); y += 14;
          groupItems.forEach((item) => {
            ensureSpace(14);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(50, 65, 68);
            const mark = item.fulfilled ? '[Cumplido] ' : '[Pendiente] ';
            doc.text(mark + item.description, margin + 10, y); y += 14;
          });
        });
        y += 6;
      });
    } else {
      heading('Acuerdo', 12);
      label('Sin acuerdo capturado.');
    }

    const items = sponsorAgreements.flatMap((agreement) => itemsForAgreement(agreement.id));
    const evidence = items.flatMap((item) => evidenceForItem(item.id).map((ev) => ({ ...ev, itemDescription: item.description })));
    if (evidence.length) {
      heading('Evidencia de cumplimiento', 12);
      const thumbSize = 100, gap = 14;
      let x = margin;
      for (const ev of evidence) {
        if (x + thumbSize > pageWidth - margin) { x = margin; y += thumbSize + 26; }
        ensureSpace(thumbSize + 26);
        try {
          const url = await signedUrl(ev.photoBucket, ev.photoPath);
          const dataUrl = await imageToDataUrl(url);
          const format = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
          doc.addImage(dataUrl, format, x, y, thumbSize, thumbSize * 0.75);
        } catch { /* skip broken image, keep building the kit */ }
        doc.setFontSize(8); doc.setTextColor(90, 100, 103);
        doc.text(String(ev.itemDescription || ''), x, y + thumbSize * 0.75 + 11, { maxWidth: thumbSize });
        x += thumbSize + gap;
      }
      y += thumbSize + 34;
    }

    if (fundedPlayers.length) {
      heading('Impacto: jugadores becados', 12);
      fundedPlayers.forEach((row) => {
        label('• ' + row.player_name + ' — ' + (row.funding_mode === 'percentage'
          ? Number(row.sponsor_value) + '% de la mensualidad'
          : money.format(Number(row.sponsor_value)) + ' mensuales'));
      });
    }

    doc.setFontSize(8); doc.setTextColor(150, 160, 163);
    doc.text('Generado por TannerOS · ' + new Date().toLocaleDateString('es-MX'), margin, pageHeight - 20);

    doc.save('Kit-patrocinio-' + sponsor.name.replace(/[^a-z0-9]+/gi, '-') + '.pdf');
  } catch (error) {
    await tosAlert({ kicker: 'PATROCINIOS', title: 'No pudimos generar el kit', message: friendly(error) });
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

document.querySelectorAll('.module-nav [data-view]').forEach((button) => {
  button.addEventListener('click', () => switchView(button.dataset.view));
});
document.querySelectorAll('[data-drawer-view]').forEach((button) => {
  button.addEventListener('click', () => switchDrawerView(button.dataset.drawerView));
});
document.querySelectorAll('.open-new-sponsor').forEach((button) => button.addEventListener('click', () => openSponsorForm()));
document.querySelectorAll('.open-new-asset').forEach((button) => button.addEventListener('click', () => openAssetForm()));
document.querySelectorAll('.close-workspace-modal').forEach((button) => button.addEventListener('click', closeModal));

$('newSponsorButton').addEventListener('click', () => openSponsorForm());
$('newAssetButton').addEventListener('click', () => openAssetForm());
$('editSponsorButton').addEventListener('click', () => openSponsorForm(sponsorById(selectedSponsorId)));
$('closeBrandDrawer').addEventListener('click', closeBrand);
$('newAgreementButton').addEventListener('click', () => openAgreementForm());
$('newMovementButton').addEventListener('click', openMovementForm);
$('addReceivedItem').addEventListener('click', () => addItemRow('receive'));
$('addGivenItem').addEventListener('click', () => addItemRow('give'));
$('brandSearch').addEventListener('input', renderRoute);
$('ptVerTodo').addEventListener('click', () => { verTodoHoy = !verTodoHoy; renderSummary(); });
$('sponsorForm').addEventListener('submit', saveSponsor);
$('agreementForm').addEventListener('submit', saveAgreement);
$('assetForm').addEventListener('submit', saveAsset);
$('movementForm').addEventListener('submit', saveMovement);
$('paymentForm').addEventListener('submit', savePayment);
$('archiveAsset').addEventListener('click', archiveAsset);
$('assetPhotoAction').addEventListener('click', () => $('assetPhotoInput').click());
$('assetPhotoInput').addEventListener('change', (event) => {
  const input = event.currentTarget;
  uploadAssetPhoto(input.files?.[0]).finally(() => { input.value = ''; });
});
$('evidenceUploadInput').addEventListener('change', (event) => {
  const input = event.currentTarget;
  uploadItemEvidence(input.files?.[0]).finally(() => { input.value = ''; });
});
$('sponsorStage').addEventListener('change', () => toggleLostReasonField($('sponsorStage').value));
bindPhoneMask($('sponsorPhone'));
$('exportSponsorKit').addEventListener('click', exportSponsorKit);
document.querySelectorAll('.pt-vigencia [data-meses]').forEach((b) => b.addEventListener('click', () => ponVigencia(b.dataset.meses)));
$('trackForm').addEventListener('submit', saveTrack);
$('metricForm').addEventListener('submit', saveMetric);
$('newMetricButton').addEventListener('click', () => openMetricForm());
$('assetFilters').addEventListener('click', (e) => { const b = e.target.closest('[data-filtro]'); if (!b) return; assetFilter = b.dataset.filtro; renderAssets(); });
$('assetSearch').addEventListener('input', renderAssets);
$('assetList').addEventListener('click', (e) => {
  const c = e.target.closest('[data-carrito]'); if (c) { if (canWrite) toggleCarrito(c.dataset.carrito); return; }
  const f = e.target.closest('[data-abrir-activo]'); if (f) openAssetForm(assetById(f.dataset.abrirActivo));
});
$('cartClear').addEventListener('click', () => { carrito = []; editingQuote = null; renderAssets(); renderCart(); });
$('cartQuote').addEventListener('click', openQuoteForm);
$('newQuoteButton').addEventListener('click', () => {
  // Nueva es nueva: si se quedó abierta la edición de otra, se suelta.
  if (editingQuote) { editingQuote = null; carrito = []; renderAssets(); renderCart(); }
  if (carrito.length || paquetesDe(assets).length) openQuoteForm(); else { switchView('assets'); tosAlert({ kicker: 'COTIZAR', title: 'Elige los espacios', message: 'Toca + Agregar en lo que le interesa a la marca y luego Cotizar.' }); } });
$('quoteForm').addEventListener('submit', saveQuote);
$('quoteSponsor').addEventListener('change', () => { $('quoteProspectField').classList.toggle('hidden', $('quoteSponsor').value !== '__nueva'); if ($('quoteSponsor').value === '__nueva') $('quoteProspect').focus(); });
$('quoteLines').addEventListener('input', (e) => {
  const fila = e.target.closest('[data-linea]'); const campo = e.target.dataset.campo; if (!fila || !campo) return;
  const l = carrito[Number(fila.dataset.linea)]; if (!l) return;
  l[campo] = campo === 'quantity' ? Math.max(1, Number(e.target.value) || 1) : Math.max(0, Number(e.target.value) || 0);
  recalcula();
});
$('quoteLines').addEventListener('click', (e) => {
  const b = e.target.closest('[data-quita]'); if (!b) return;
  carrito.splice(Number(b.dataset.quita), 1);
  if (planPaquete && !carrito.some((l) => l.assetId === planPaquete)) { planPaquete = ''; pintaPaquetes(); }
  if (!carrito.length) { closeModal(); editingQuote = null; renderAssets(); renderCart(); return; }
  pintaLineas(); renderAssets();
});
document.querySelectorAll('.pt-seg [data-desc]').forEach((b) => b.addEventListener('click', () => { descTipo = b.dataset.desc; pintaLineas(); }));
$('quoteDiscount').addEventListener('input', recalcula);
$('quotePackages').addEventListener('click', (e) => { const b = e.target.closest('[data-paquete]'); if (!b) return; eligePaquete(b.dataset.paquete); pintaPaquetes(); pintaLineas(); renderAssets(); });
$('quoteMonths').addEventListener('input', pintaLineas);
$('quoteIva').addEventListener('change', recalcula);
$('quoteAddMore').addEventListener('click', () => { closeModal(); switchView('assets'); });
$('quoteFilters').addEventListener('click', (e) => { const b = e.target.closest('[data-cot-filtro]'); if (!b) return; quoteFilter = b.dataset.cotFiltro; renderQuotes(); });
$('quoteList').addEventListener('click', (e) => { const b = e.target.closest('[data-cot-accion]'); if (!b) return; accionCotizacion(b.closest('[data-cot]').dataset.cot, b.dataset.cotAccion); });
$('audienceButton').addEventListener('click', () => switchView('audience'));
$('audienceBack').addEventListener('click', () => switchView('assets'));
$('audienceList').addEventListener('click', (e) => { const b = e.target.closest('[data-metrica]'); if (b) openMetricForm(b.dataset.metrica); });
$('voidMetric').addEventListener('click', anulaMetrica);
$('spotFree').addEventListener('click', liberaLugar);
$('assetPhotoRemove').addEventListener('click', quitaFotoActivo);
$('paymentCancelEdit').addEventListener('click', () => openPaymentsModal(paymentsAgreementId));
$('archivedList').addEventListener('click', (e) => { const b = e.target.closest('[data-recupera]'); if (b) recuperaMarca(b.dataset.recupera); });
$('uniformMap').addEventListener('click', (e) => { const b = e.target.closest('[data-lugar]'); if (b) openSpot(b.dataset.lugar); });
$('spotForm').addEventListener('submit', asignaLugar);
$('spotBody').addEventListener('click', (e) => {
  const q = e.target.closest('[data-logo-quita]'); if (q) { quitaLogo(q.dataset.logoQuita); return; }
  const b = e.target.closest('[data-spot-marca]'); if (b) { closeModal(); openBrand(b.dataset.spotMarca); }
});
$('spotBody').addEventListener('change', (e) => { const f = e.target.closest('[data-logo-sube]'); if (f?.files?.[0]) subeLogo(f.dataset.logoSube, f.files[0]); });
$('spotEdit').addEventListener('click', () => { const a = assetById(spotAssetId); closeModal(); if (a) openAssetForm(a); });
$('spotProposal').addEventListener('click', () => { const a = assetById(spotAssetId); closeModal(); if (a && !enCarrito(a.id)) carrito.push(renglonDe(a)); switchView('assets'); renderAssets(); renderCart(); });
$('priceListButton').addEventListener('click', () => { priceListOpen = !priceListOpen; renderAssets(); });
$('priceList').addEventListener('click', (e) => { const b = e.target.closest('[data-guardar-precio]'); if (b) guardaPrecio(b.closest('[data-precio-id]')); });
$('sponsorReportButton').addEventListener('click', sponsorReport);
$('linkFundedPlayerButton').addEventListener('click', openFundingModal);
$('fundingForm').addEventListener('submit', saveFunding);
$('fundingPlayerSearch').addEventListener('input', () => {
  const query = $('fundingPlayerSearch').value.trim().toLowerCase();
  const results = $('fundingPlayerResults');
  $('fundingPlayerId').value = '';
  if (!query) { results.classList.add('hidden'); results.innerHTML = ''; return; }
  const matches = (billingPlayers || []).filter((p) => String(p.player_name || '').toLowerCase().includes(query)).slice(0, 15);
  results.innerHTML = matches.length
    ? matches.map((p) => '<button type="button" class="tsearch-opt" data-id="' + esc(p.player_id) + '">' + esc(p.player_name) + '</button>').join('')
    : '<div class="tsearch-empty">Sin coincidencias</div>';
  results.classList.remove('hidden');
});
$('fundingPlayerResults').addEventListener('click', (event) => {
  const button = event.target.closest('.tsearch-opt');
  if (!button) return;
  $('fundingPlayerId').value = button.dataset.id;
  $('fundingPlayerSearch').value = button.textContent;
  $('fundingPlayerResults').classList.add('hidden');
});
$('backdrop').addEventListener('click', () => {
  if (document.querySelector('.workspace-modal:not(.hidden)')) closeModal();
  else closeBrand();
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (document.querySelector('.workspace-modal:not(.hidden)')) closeModal();
  else if (!$('brandDrawer').classList.contains('hidden')) closeBrand();
});

boot().catch((error) => {
  $('deniedText').textContent = friendly(error) || 'No pudimos abrir Patrocinios.';
  show('deniedView');
});

// Jalar para actualizar (v2/jalar.js): vuelve a pedir los datos sin recargar.
window.tosAlActualizar = () => load();
