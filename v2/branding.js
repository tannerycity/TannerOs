import {instalaDelClub,vocabularioDelClub} from '/v2/vocabulario.js';
const SUPABASE_URL='https://pacnegivzgxpanphrnwp.supabase.co';
export const BRANDING_BUCKET='tanneros-branding';

const defaults={
  brand:'',product:'TannerOS',appName:'TannerOS',tagline:'',
  colors:{primary:'#012A3A',secondary:'#087D8E',accent:'#C6AC5C',background:'#F5F3EB'},
  assets:{logo:null,logoDark:null,mark:null,appIcon180:null,appIcon192:null,appIcon512:null,splash:null}
};

export function normalizeBranding(value={}){
  return {...defaults,...value,colors:{...defaults.colors,...(value?.colors||{})},assets:{...defaults.assets,...(value?.assets||{})}};
}

export function brandingAssetUrl(path){
  if(!path)return null;
  const safe=String(path).split('/').map(encodeURIComponent).join('/');
  return `${SUPABASE_URL}/storage/v1/object/public/${BRANDING_BUCKET}/${safe}`;
}

function ensureLink(rel,id){let link=document.getElementById(id);if(!link){link=document.createElement('link');link.id=id;link.rel=rel;document.head.appendChild(link);}return link;}
// Cambia los íconos que ya declaró la página; si se agregaran otros, el navegador podría quedarse con el primero.
export function ponIcono(propio){
  document.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]').forEach(l=>l.remove());
  const fav=ensureLink('icon','tosFavicon');fav.href=propio||'/icon-plataforma.svg';fav.type=propio?'image/png':'image/svg+xml';
  if(propio){const apple=ensureLink('apple-touch-icon','tosAppleTouchIcon');apple.href=propio;apple.sizes='180x180';}
}
function ensureMeta(name){let meta=document.querySelector(`meta[name="${name}"]`);if(!meta){meta=document.createElement('meta');meta.name=name;document.head.appendChild(meta);}return meta;}
function setImage(el,url,alt){if(!el||!url)return;el.innerHTML='';const img=document.createElement('img');img.src=url;img.alt=alt||'';img.decoding='async';img.style.width='100%';img.style.height='100%';img.style.objectFit='contain';el.appendChild(img);el.classList.add('has-brand-image');}

// Los 4 colores de marca del club → --tos-marca-* (/tokens.css hace el resto).
// Lo usan applyBranding (staff) y el portal de Familias. Un color que no sea
// #RRGGBB no se escribe: se queda el de /tokens.css.
export const MARCA_VARS={primary:'--tos-marca-primario',secondary:'--tos-marca-secundario',accent:'--tos-marca-acento',background:'--tos-marca-fondo'};
export function aplicaColoresDeMarca(colores,root=document.documentElement){
  const escritos={};
  for(const [rol,variable] of Object.entries(MARCA_VARS)){const v=String(colores?.[rol]||'');if(/^#[0-9a-f]{6}$/i.test(v)){root.style.setProperty(variable,v);escritos[rol]=v;}}
  return escritos;
}

export function applyBranding(raw,{organizationId}={}){
  const brand=normalizeBranding(raw),root=document.documentElement,c=brand.colors;
  // Un club que no es Tannery (y los demos) ve el nombre de la plataforma, no TannerOS (v2/plataforma.js).
  const delClub=vocabularioDelClub(raw);if(delClub.marca){brand.product=delClub.marca.producto;if(!raw?.appName||/tanner/i.test(raw.appName))brand.appName=delClub.marca.producto;}
  // Una sola fuente (docs/SISTEMA_DE_DISENO.md): el club sólo escribe sus 4 colores de marca.
  // Todo lo demás (--ink, --tos-ink, --tc-navy, botones, enlaces…) sale de ellos en /tokens.css.
  aplicaColoresDeMarca(c,root);
  document.body?.style.setProperty('--brand-primary',c.primary);
  let runtime=document.getElementById('tosBrandRuntime');if(!runtime){runtime=document.createElement('style');runtime.id='tosBrandRuntime';document.head.appendChild(runtime);}runtime.textContent=`.tos-nav-item.active{background:color-mix(in srgb,var(--tos-teal) 72%,var(--tos-ink-deep))!important}.tos-welcome,.brand-hero,.hero{background:#fff!important;color:#17262c!important}.tos-brand-mark{background:#f2f4f3!important;color:var(--tos-ink-deep)!important}.primary{background:var(--tos-ink-deep)}`;
  ensureMeta('theme-color').content=c.primary;ensureMeta('apple-mobile-web-app-capable').content='yes';ensureMeta('apple-mobile-web-app-status-bar-style').content='black-translucent';ensureMeta('apple-mobile-web-app-title').content=brand.appName;
  // El ícono (27/12/2026): Tannery trae su escudo desde el HTML y no se toca. Otro club ve el suyo, y si no lo ha subido, el de la plataforma.
  if(delClub.marca)ponIcono(brandingAssetUrl(brand.assets.appIcon180||brand.assets.appIcon192));
  if(organizationId){const manifest=ensureLink('manifest','tosManifest');manifest.href=`/api/manifest?org=${encodeURIComponent(organizationId)}&v=${encodeURIComponent(brand.updatedAt||Date.now())}`;}
  const markUrl=brandingAssetUrl(brand.assets.mark);
  document.querySelectorAll('.tos-brand-mark,.brand-mark').forEach(el=>{if(markUrl)setImage(el,markUrl,brand.brand);else if(!el.querySelector('img'))el.textContent=(brand.brand||'T').trim().charAt(0).toUpperCase();});
  const lightLogo=brandingAssetUrl(brand.assets.logo),darkLogo=brandingAssetUrl(brand.assets.logoDark)||lightLogo,logoUrl=darkLogo||lightLogo;
  document.querySelectorAll('.tos-brand').forEach(box=>{let word=box.querySelector('.tos-brand-wordmark');if(darkLogo){if(!word){word=document.createElement('img');word.className='tos-brand-wordmark';word.alt=brand.brand;const copy=box.querySelector(':scope > div:last-child');copy?.prepend(word);}word.src=darkLogo;word.style.display='block';word.style.maxWidth='145px';word.style.maxHeight='30px';word.style.objectFit='contain';word.style.objectPosition='left center';const strong=box.querySelector(':scope > div:last-child > strong');if(strong)strong.style.display='none';}else if(word){word.remove();const strong=box.querySelector(':scope > div:last-child > strong');if(strong)strong.style.display='block';}});
  document.querySelectorAll('[data-brand-logo]').forEach(el=>{if(logoUrl)setImage(el,logoUrl,brand.brand);});
  document.querySelectorAll('.brand-lockup').forEach(lock=>{const mark=lock.querySelector('.brand-mark');if(lightLogo&&lock.closest('.auth-wrap')){let img=lock.querySelector('.tos-login-logo');if(!img){img=document.createElement('img');img.className='tos-login-logo';lock.prepend(img);}img.src=lightLogo;img.alt=brand.brand;img.style.maxWidth='220px';img.style.maxHeight='72px';img.style.objectFit='contain';if(mark)mark.style.display='none';const copy=lock.querySelector(':scope > div:last-child');if(copy)copy.style.display='none';}});
  document.querySelectorAll('[data-brand-name]').forEach(el=>el.textContent=brand.brand);document.querySelectorAll('[data-brand-product]').forEach(el=>el.textContent=brand.product);document.querySelectorAll('[data-brand-tagline]').forEach(el=>el.textContent=brand.tagline||'');document.querySelectorAll('.tos-brand strong').forEach(el=>el.textContent=brand.product);
  document.querySelectorAll('.brand-lockup .eyebrow').forEach(el=>{if(/TANNERY CITY|CLUB|ORGANIZACI/i.test(el.textContent||''))el.textContent=brand.brand.toUpperCase();});
  const titleParts=document.title.split('·').map(x=>x.trim()).filter(Boolean),page=titleParts.length>1?titleParts[0]:'';document.title=page?`${page} · ${brand.appName}`:brand.appName;
  // Cómo le dice el club a sus jugadores ("Tanner" en Tannery): ver vocabulario.js.
  instalaDelClub(raw);
  window.__tosBranding=brand;window.dispatchEvent(new CustomEvent('tanneros:branding',{detail:brand}));return brand;
}

export async function loadBranding(supabase,organizationId){const {data,error}=await supabase.rpc('v2_branding',{organization_id:organizationId});if(error)throw error;return normalizeBranding(data||{});}
export async function loadAndApplyBranding(supabase,organizationId){const branding=await loadBranding(supabase,organizationId);return applyBranding(branding,{organizationId});}
