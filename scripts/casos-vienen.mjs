/* h164 · Casos de "Vienen a su primera clase". Los corre
   qa-humo-inicio-cumple-fab.mjs, que ya levanta el Inicio real por rol. */
export async function casosVienen({ abre, revisa, foto }) {
  const dia = n => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 864e5));
  const nace = (new Date().getFullYear() - 8) + '-01-01';
  const NINOS = [
    { id: 'n1', firstName: 'Mateo', lastName: 'Prueba', birthDate: nace, category: 'T10', interest: 'T8', type: 'player', foot: 'right', classOn: dia(0), confirmed: true, photoPath: 'n1/profile.webp', photoThumbPath: 'n1/profile-thumb.webp' },
    { id: 'n2', firstName: 'Leo <img src=x onerror="window.__xss=1">', lastName: '', birthDate: nace, category: 'T10', interest: 'T10', type: 'goalkeeper', foot: 'left', classOn: dia(1), confirmed: false, photoPath: null },
    { id: 'n3', firstName: 'Sofía', lastName: 'Prueba', birthDate: nace, category: 'T10', interest: 'T10', type: 'player', foot: 'both', classOn: null, confirmed: false, photoPath: 'n3/profile.webp' }
  ];
  const p = await abre('Formadores', { extra: { v2_upcoming_trials: NINOS }, hash: '#vienen' });
  await p.waitForSelector('#vienen .vn-foto img', { timeout: 4000 }).catch(() => {});
  const t = await p.$$eval('#vienen .vn-ficha', xs => xs.map(x => x.innerText.replace(/\s+/g, ' ')));
  revisa('[h164] el profe ve quién viene: hoy, mañana y sin día', t.length === 3 && /Hoy/.test(t[0]) && /Mañana/.test(t[1]) && /Falta elegir día/.test(t[2]), JSON.stringify(t));
  revisa('[h164] con foto o con su inicial', (await p.$$('#vienen .vn-foto img')).length === 2);
  revisa('[h164] en la lista sólo se firma la miniatura', await p.evaluate(() => window.__firmadas.includes('n1/profile-thumb.webp') && !window.__firmadas.includes('n1/profile.webp')));
  revisa('[h164] un nombre con HTML es texto', !(await p.$('#vienen img[src="x"]')) && !(await p.evaluate(() => window.__xss)));
  revisa('[h164] la notificación lleva a la tarjeta', await p.$eval('#vienen', e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }));
  revisa('[h164] la página no se hace más ancha', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (foto) await p.screenshot({ path: foto + '-vienen.png' });
  await p.click('#vienen [data-vn="0"]');
  await p.waitForSelector('.vn-dialogo img', { timeout: 3000 }).catch(() => {});
  const d = await p.innerText('.vn-dialogo');
  revisa('[h164] su ficha: confirmado, grupo real y el que pidió la familia', /confirmado/.test(d) && /T10/.test(d) && /T8/.test(d) && /8 años/.test(d) && /Jugador/.test(d), d);
  revisa('[h164] el profe no ve Fichajes', !/Abrir Fichajes/.test(d));
  if (foto) await p.screenshot({ path: foto + '-vienen-ficha.png' });
  await p.click('.vn-dialogo .vn-pie button');
  await p.waitForTimeout(100);
  revisa('[h164] se cierra', !(await p.$('.vn-dialogo')));
  const pr = await abre('Presidencia', { extra: { v2_upcoming_trials: NINOS.slice(0, 1) } });
  await pr.waitForSelector('#vienen', { timeout: 4000 }).catch(() => {});
  await pr.click('#vienen [data-vn="0"]');
  revisa('[h164] Presidencia sí puede abrir Fichajes', /Abrir Fichajes/.test(await pr.innerText('.vn-dialogo')));
  const no = await abre('Formadores', { extra: { v2_upcoming_trials: [] } });
  revisa('[h164] si no viene nadie, no sale', !(await no.$('#vienen')));
  await Promise.all([p.close(), pr.close(), no.close()]);
}
