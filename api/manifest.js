const {instalacionDe}=require('./_instalacion.js');// por dominio: Tannery o Mi Club FC
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
module.exports=async function handler(req,res){
  const {url:SUPABASE_URL,llave:KEY}=instalacionDe(req);
  const org=String(req.query?.org||'');if(!uuid.test(org)){res.status(400).json({error:'invalid organization'});return;}
  try{
    const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/v2_public_branding_by_org`,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({organization_id:org})});
    if(!r.ok)throw new Error(`branding ${r.status}`);const b=await r.json();const name=b?.appName||b?.product||b?.brand||'TannerOS';// Tannery, su escudo; otro club, el que subió o el de la plataforma (misma regla que esTannery en v2/plataforma.js).
    const marca=String(b?.brand||'').trim(),propio=t=>b?.assets?.[t]&&`${SUPABASE_URL}/storage/v1/object/public/tanneros-branding/${String(b.assets[t]).split('/').map(encodeURIComponent).join('/')}`;
    const icons=!marca||/tannery/i.test(marca)?[
      {src:'/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
      {src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
      {src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}
    ]:propio('appIcon512')?[
      ...(propio('appIcon192')?[{src:propio('appIcon192'),sizes:'192x192',type:'image/png',purpose:'any'}]:[]),
      {src:propio('appIcon512'),sizes:'512x512',type:'image/png',purpose:'any'}
    ]:[{src:'/icon-plataforma.svg',sizes:'any',type:'image/svg+xml',purpose:'any'},{src:'/brand/mi-club-fc/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/brand/mi-club-fc/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'}];
    res.setHeader('Content-Type','application/manifest+json; charset=utf-8');res.setHeader('Cache-Control','public, max-age=0, s-maxage=300, stale-while-revalidate=3600');
    res.status(200).send(JSON.stringify({id:`/?org=${org}`,name,short_name:name.slice(0,18),description:b?.tagline||`${b?.brand||'Club'} · ${name}`,start_url:'/',scope:'/',display:'standalone',orientation:'any',background_color:b?.colors?.background||'#F5F3EB',theme_color:b?.colors?.primary||'#012A3A',icons}));
  }catch(e){res.status(502).json({error:'branding unavailable'});}
};
