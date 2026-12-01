const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isVid = u => /\.(mp4|webm|mov)$/i.test(u || '') && !/\.gif$/i.test(u || '');
const ytRegex = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/|live\/))([\w-]{11})/i;
const getYouTubeId = u => {
  const m = String(u || '').trim().match(ytRegex);
  if (m) return m[1];
  if (/^[\w-]{11}$/.test(String(u || '').trim())) return String(u || '').trim();
  return null;
};
const safe = u => /^(\/uploads\/|https?:\/\/)/.test(u || '') ? u : '';
const parseRouteData = item => {
  if (!item) return null;
  let start = String(item.startPoint || '').trim();
  let end = String(item.endPoint || '').trim();
  let pois = [];

  if (Array.isArray(item.poiPoints)) {
    pois = item.poiPoints.map(p => typeof p === 'object' && p ? { name: p.name || '', desc: p.desc || '' } : { name: String(p), desc: '' }).filter(p => p.name);
  } else if (typeof item.poiPoints === 'string' && item.poiPoints.trim()) {
    try {
      const parsed = JSON.parse(item.poiPoints);
      if (Array.isArray(parsed)) {
        pois = parsed.map(p => typeof p === 'object' && p ? { name: p.name || '', desc: p.desc || '' } : { name: String(p), desc: '' }).filter(p => p.name);
      }
    } catch {
      const unescaped = item.poiPoints.replace(/\\n/g, '\n');
      pois = unescaped.split(/\r?\n|·|;/).map(p => p.trim()).filter(Boolean).map(p => ({ name: p, desc: '' }));
    }
  }

  // Fallback to routePoints string
  if ((!start || !end) && item.routePoints) {
    const raw = String(item.routePoints || '').replace(/\\n/g, '\n');
    const lines = raw.split(/\r?\n|·|;/).map(p => p.trim()).filter(Boolean);
    if (lines.length) {
      const parsedLines = lines.map(line => {
        const clean = line.replace(/^\s*\d+[\.\-\)]\s*/, '').trim();
        const sep = clean.split(/\s*[-–—:]\s*(.+)/);
        if (sep.length > 1) {
          return { name: sep[0].trim(), desc: sep[1].trim() };
        }
        return { name: clean, desc: '' };
      }).filter(p => p.name);

      if (parsedLines.length >= 2) {
        if (!start) start = parsedLines[0].name;
        if (!end) end = parsedLines[parsedLines.length - 1].name;
        if (!pois.length) pois = parsedLines.slice(1, -1);
      } else if (parsedLines.length === 1 && !start) {
        start = parsedLines[0].name;
      }
    }
  }

  if (!start && !end && !pois.length && !item.mapUrl) return null;

  // Also pass through precise coordinates when available
  const startCoords = String(item.startPointCoords || '').trim();
  const endCoords   = String(item.endPointCoords   || '').trim();

  // Rebuild pois with geoCoords if original poiPoints had them
  let poisFull = pois;
  if (Array.isArray(item.poiPoints)) {
    poisFull = item.poiPoints.map(p => typeof p === 'object' && p
      ? { name: p.name||'', desc: p.desc||'', geoCoords: p.geoCoords||'', geoName: p.geoName||'', image: p.image||'' }
      : { name: String(p), desc: '', geoCoords: '', geoName: '', image: '' }
    ).filter(p => p.name);
  } else if (typeof item.poiPoints === 'string' && item.poiPoints.trim()) {
    try {
      const parsed2 = JSON.parse(item.poiPoints);
      if (Array.isArray(parsed2)) {
        poisFull = parsed2.map(p => typeof p === 'object' && p
          ? { name: p.name||'', desc: p.desc||'', geoCoords: p.geoCoords||'', geoName: p.geoName||'', image: p.image||'' }
          : { name: String(p), desc: '', geoCoords: '', geoName: '', image: '' }
        ).filter(p => p.name);
      }
    } catch {}
  }

  return { start, end, pois: poisFull, startCoords, endCoords };
};

const formatRouteLoc = str => {
  const c = String(str || '').replace(/\([^)]*\)/g, '').trim();
  const low = c.toLowerCase();
  if (!c) return '';
  if (low.includes('tucum') || low.includes('concep') || low.includes('cochuna') || low.includes('alisos') || low.includes('alpachiri')) return c;
  return c + ', Concepción, Tucumán';
};

const getVisitaRouteMapUrl = item => {
  const rawMap = String(item?.mapUrl || '').trim();
  if (rawMap) {
    if (/google\.[a-z.]+\/maps\/d\/(viewer|embed)/i.test(rawMap)) {
      return rawMap.replace(/\/viewer/i, '/embed');
    }
    return normalizeMapUrl(rawMap);
  }
  const route = parseRouteData(item);
  if (!route) return '';

  // Prefer precise lat/lon coords when available
  const useStartCoords = route.startCoords && /^-?\d+\.\d+,-?\d+\.\d+$/.test(route.startCoords);
  const useEndCoords   = route.endCoords   && /^-?\d+\.\d+,-?\d+\.\d+$/.test(route.endCoords);

  if (useStartCoords || useEndCoords) {
    const sPart = useStartCoords ? route.startCoords : encodeURIComponent(formatRouteLoc(route.start));
    const ePart = useEndCoords   ? route.endCoords   : encodeURIComponent(formatRouteLoc(route.end));
    const wps   = (route.pois||[]).map(p => p.geoCoords && /^-?\d+\.\d+,-?\d+\.\d+$/.test(p.geoCoords) ? p.geoCoords : encodeURIComponent(formatRouteLoc(p.name))).filter(Boolean);
    if (wps.length) {
      return 'https://www.google.com/maps/dir/' + sPart + '/' + wps.join('/') + '/' + ePart;
    }
    return 'https://www.google.com/maps/dir/' + sPart + '/' + ePart;
  }

  const startLoc = formatRouteLoc(route.start);
  const endLoc = formatRouteLoc(route.end);
  const poiLocs = (route.pois || []).map(p => formatRouteLoc(p.name)).filter(Boolean);

  if (!startLoc && !endLoc && poiLocs.length) {
    return 'https://www.google.com/maps?q=' + encodeURIComponent(poiLocs[0]) + '&output=embed';
  }
  if (startLoc && !endLoc && !poiLocs.length) {
    return 'https://www.google.com/maps?q=' + encodeURIComponent(startLoc) + '&output=embed';
  }
  if (!startLoc && endLoc && !poiLocs.length) {
    return 'https://www.google.com/maps?q=' + encodeURIComponent(endLoc) + '&output=embed';
  }
  const destination = endLoc || (poiLocs.length ? poiLocs[poiLocs.length - 1] : startLoc);
  const waypoints = poiLocs.length ? (endLoc ? poiLocs : poiLocs.slice(0, -1)) : [];
  
  if (!waypoints.length) {
    return 'https://www.google.com/maps?saddr=' + encodeURIComponent(startLoc) + '&daddr=' + encodeURIComponent(destination) + '&output=embed';
  }
  const daddr = [...waypoints, destination].join(' to: ');
  return 'https://www.google.com/maps?saddr=' + encodeURIComponent(startLoc) + '&daddr=' + encodeURIComponent(daddr) + '&output=embed';
};

const renderVisitaRouteSection = it => {
  const route = parseRouteData(it);
  if (!route) return '';
  const start = route?.start || '';
  const end = route?.end || '';
  const pois = route?.pois || [];
  if (!start && !end && !pois.length) return '';

  // Schedule bar
  const tourDate = it.tourDate || '';
  const startTime = it.startTime || '';
  const endTime = it.endTime || '';
  const scheduleParts = [];
  if (tourDate) {
    const mx = /^(\d{4})-(\d{2})-(\d{2})/.exec(tourDate);
    if (mx) scheduleParts.push(`📅 ${+mx[3]} de ${['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][+mx[2]-1]} ${mx[1]}`);
  }
  if (startTime) scheduleParts.push(`🕐 Inicio: ${startTime} hs`);
  if (endTime) scheduleParts.push(`🕔 Fin estimado: ${endTime} hs`);
  const scheduleBar = scheduleParts.length ? `
    <div class="visita-schedule-bar">
      ${scheduleParts.map(s => `<span class="visita-schedule-pill">${esc(s)}</span>`).join('')}
    </div>` : '';

  // Animated route connector between stages
  const routeConnector = `<div class="route-connector"><div class="route-line"><div class="route-pulse"></div></div></div>`;

  return `
    <div class="visita-route-box" id="visitaRouteBox">
      <div class="visita-route-header">
        <div class="visita-route-head-title">
          <span class="visita-route-pin">🧭</span>
          <div>
            <h4>Recorrido de la travesía</h4>
            <p class="visita-route-sub">Circuito guiado con punto de inicio, atractivos y llegada</p>
          </div>
        </div>
      </div>

      ${scheduleBar}

      <div class="visita-itinerary">
        ${start ? `
          <div class="visita-stage-card stage-start">
            <div class="stage-tag tag-start">🚩 PUNTO DE INICIO</div>
            <div class="stage-body">
              <h5 class="stage-title">${esc(start)}</h5>
              <p class="stage-sub">Punto de encuentro y salida del grupo</p>
            </div>
          </div>
          ${pois.length || end ? routeConnector : ''}
        ` : ''}

        ${pois.length ? `
          <div class="visita-pois-container">
            <div class="visita-pois-header">
              <span class="pois-header-badge">📍 PUNTOS DE INTERÉS EN EL RECORRIDO</span>
              <span class="pois-header-count">${pois.length} parada${pois.length !== 1 ? 's' : ''} destacada${pois.length !== 1 ? 's' : ''}</span>
            </div>
            <div class="visita-pois-list">
              ${pois.map((p, pi) => `
                <div class="visita-poi-item${p.image ? ' has-img' : ''}">
                  <div class="poi-marker-num">${pi + 1}</div>
                  ${p.image ? `<div class="poi-item-img"><img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"></div>` : ''}
                  <div class="poi-item-content">
                    <h6 class="poi-item-name">${esc(p.name)}</h6>
                    ${p.desc ? `<p class="poi-item-desc">${esc(p.desc)}</p>` : ''}
                  </div>
                </div>
                ${pi < pois.length - 1 ? routeConnector : ''}
              `).join('')}
            </div>
          </div>
          ${end ? routeConnector : ''}
        ` : ''}

        ${end ? `
          <div class="visita-stage-card stage-end">
            <div class="stage-tag tag-end">🏁 PUNTO DE LLEGADA / FIN</div>
            <div class="stage-body">
              <h5 class="stage-title">${esc(end)}</h5>
              <p class="stage-sub">Destino final y culminación del recorrido</p>
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;
};

const normalizeMapUrl = (value, fallback = 'https://www.google.com/maps?q=Plaza+Mitre+Concepci%C3%B3n+Tucum%C3%A1n&output=embed') => {
  const raw = String(value || '').trim();
  if (!raw) return fallback;
  if (/output=embed/i.test(raw) || /google\.com\/maps\/embed/i.test(raw) || /maps\.google\./i.test(raw)) return raw;
  if (/maps\.app\.goo\.gl|goo\.gl/i.test(raw)) {
    const query = /q=([^&]+)/i.exec(raw) || /place\/([^?&]+)/i.exec(raw) || /maps\?q=([^&]+)/i.exec(raw);
    const term = query ? decodeURIComponent(query[1].replace(/\+/g, ' ')) : 'Plaza Mitre Concepción Tucumán';
    return `https://www.google.com/maps?q=${encodeURIComponent(term)}&output=embed`;
  }
  const normalized = raw.startsWith('https://www.google.com/maps') ? raw.replace(/&output=embed.*$/i, '') : raw;
  return /\?q=|\/maps\?/i.test(normalized) ? `${normalized}${normalized.includes('?') ? '&' : '?'}output=embed` : `${fallback}?q=${encodeURIComponent(normalized)}`;
};
const PAL = [['#1f5a35', '#0e3b27'], ['#ec6a2c', '#8a2f12'], ['#2f8f5a', '#123b27'], ['#c9a400', '#5a4a00'], ['#3b6e8f', '#12303f']];
const RIDGE = '<svg viewBox="0 0 300 100" preserveAspectRatio="none"><path d="M0 70 L50 30 L90 60 L140 15 L190 55 L240 25 L300 60 V100 H0Z"/></svg>';
const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const LANGS = {
  es: {
    nav: ['Inicio', 'Eventos', 'Novedades', 'Información', 'Visitas guiadas', 'Alojamientos', 'Gastronomía', 'Corredores', 'Parque Nacional', 'Historia', 'Quiénes somos'],
    heroButton: 'Descubrí qué hacer',
    mapTitle: 'Oficina de turismo',
    mapExpand: 'Ampliar',
    section: {
      quehacerTitle: 'Qué hacer en Concepción',
      quehacerSub: 'Naturaleza, museos y rincones para recorrer.',
      eventosTitle: 'Eventos y agenda',
      noticiasTitle: 'Novedades',
      infoTitle: 'Información relevante',
      infoSub: 'Todo lo que necesitás saber antes de venir.',
      visitasTitle: 'Visitas guiadas',
      visitasSub: 'Recorridos con guías de la Dirección de Turismo.',
      alojamientosTitle: 'Alojamientos',
      alojamientosSub: 'Dónde quedarte durante tu visita.',
      gastronomiaTitle: 'Gastronomía',
      gastronomiaSub: 'Sabores locales para disfrutar durante la visita.',
      corredoresTitle: 'Corredores turísticos',
      corredoresSub: 'Rutas temáticas para recorrer la zona.',
      nosotrosTitle: 'Quiénes somos'
    },
    labels: {
      reserve: 'Reservar o consultar',
      office: 'Consultar en la oficina',
      officeInfo: 'Oficina de informes',
      infoOffice: 'Oficina de informes',
      more: 'Más información'
    }
  },
  en: {
    nav: ['Home', 'Events', 'News', 'Information', 'Guided tours', 'Lodging', 'Gastronomy', 'Routes', 'National Park', 'History', 'About us'],
    heroButton: 'Discover what to do',
    mapTitle: 'Tourism office',
    mapExpand: 'Expand',
    section: {
      quehacerTitle: 'What to do in Concepción',
      quehacerSub: 'Nature, museums and corners to discover.',
      eventosTitle: 'Events and agenda',
      noticiasTitle: 'News',
      infoTitle: 'Relevant information',
      infoSub: 'Everything you need to know before you come.',
      visitasTitle: 'Guided tours',
      visitasSub: 'Tours led by the Tourism Office guides.',
      alojamientosTitle: 'Lodging',
      alojamientosSub: 'Where to stay during your visit.',
      gastronomiaTitle: 'Gastronomy',
      gastronomiaSub: 'Local flavors to enjoy during your visit.',
      corredoresTitle: 'Tourist routes',
      corredoresSub: 'Thematic routes to explore the area.',
      nosotrosTitle: 'About us'
    },
    labels: {
      reserve: 'Book or inquire',
      office: 'Ask at the office',
      officeInfo: 'Information office',
      infoOffice: 'Information office',
      more: 'More information'
    }
  }
};
let DATA, ITEMS = {}, currentLang = 'es', eventCarouselTimer = null;

const localizedValue = (item, field, fallback = '') => {
  const value = item?.[field];
  const alt = item?.[`${field}_en`];
  if (currentLang === 'en') return alt || value || fallback;
  return value || alt || fallback;
};
const localizedSetting = (key, fallback = '') => {
  const s = DATA?.settings || {};
  const value = s[key];
  const alt = s[`${key}_en`];
  if (currentLang === 'en') return alt || fallback || value;
  return value || alt || fallback;
};
const localizedLabel = (key, fallback) => LANGS[currentLang]?.labels?.[key] || fallback;
const galleryItems = it => {
  const explicit = Array.isArray(it?.gallery) ? it.gallery.filter(Boolean) : [];
  if (explicit.length) return explicit.map(item => ({ type: item?.type === 'video' ? 'video' : 'image', url: String(item?.url || '') })).filter(i => safe(i.url));
  const legacy = [];
  const v = safe(localizedValue(it, 'video'));
  const i = safe(localizedValue(it, 'image'));
  if (v) legacy.push({ type: 'video', url: v });
  if (i) legacy.push({ type: 'image', url: i });
  return legacy;
};
const parseFormConfig = item => {
  const raw = item?.formConfig || item?.form || '';
  if (!raw) return null;
  if (typeof raw === 'string') {
    try { const parsed = JSON.parse(raw); return parsed && typeof parsed === 'object' ? parsed : null; } catch { return null; }
  }
  return typeof raw === 'object' ? raw : null;
};
const getStoredFormResponses = () => {
  try {
    const raw = localStorage.getItem('turismoFormResponses');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};
const getFormState = item => {
  const form = parseFormConfig(item);
  if (!form) return { open: false, reason: 'No hay formulario configurado.' };
  const today = localDateKey();
  if (form.startDate && today < form.startDate) return { open: false, reason: `Este formulario estará disponible desde ${fmt(form.startDate)}.` };
  if (form.endDate && today > form.endDate) return { open: false, reason: form.closedText || 'Este formulario ya no está disponible para responder.' };
  const max = Number(form.maxParticipants || 0);
  if (max > 0) {
    const all = getStoredFormResponses();
    const count = Array.isArray(all[item.id]) ? all[item.id].length : 0;
    if (count >= max) return { open: false, reason: form.closedText || 'Se alcanzó el cupo máximo disponible.' };
  }
  return { open: true, reason: '' };
};
const cardMediaItems = it => {
  const list = [];
  const seen = new Set();
  const push = (type, url) => {
    const clean = safe(url);
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    list.push({ type: type === 'video' || isVid(clean) ? 'video' : 'image', url: clean });
  };
  const v = localizedValue(it, 'video');
  const img = localizedValue(it, 'image');
  if (v) push('video', v);
  if (img) push('image', img);
  galleryItems(it).forEach(g => push(g.type, g.url));
  return list;
};
const media = (it, cls = '') => {
  const items = cardMediaItems(it);
  const first = items[0];
  if (!first) {
    const p = PAL[(localizedValue(it, 'title') || '').length % PAL.length];
    return `<div class="ph" style="--a:${p[0]};--b:${p[1]}">${RIDGE}</div>`;
  }
  const title = localizedValue(it, 'title');
  if (items.length === 1) {
    const u = first.url;
    if (first.type === 'video' || isVid(u)) return `<video src="${esc(u)}" muted loop playsinline autoplay></video>`;
    return `<img src="${esc(u)}" alt="${esc(title)}" loading="lazy">`;
  }
  const slidesHtml = items.map((item, idx) => {
    const u = item.url;
    const el = item.type === 'video' || isVid(u)
      ? `<video src="${esc(u)}" muted loop playsinline${idx === 0 ? ' autoplay' : ''} preload="metadata"></video>`
      : `<img src="${esc(u)}" alt="${esc(title)}" loading="lazy">`;
    return `<div class="card-slide${idx === 0 ? ' active' : ''}">${el}</div>`;
  }).join('');
  const dotsHtml = `<div class="card-carousel-dots" aria-hidden="true">${items.map((_, idx) => `<span class="card-carousel-dot${idx === 0 ? ' active' : ''}"></span>`).join('')}</div>`;
  return `<div class="card-carousel" data-card-carousel>${slidesHtml}${dotsHtml}</div>`;
};
const dateBadge = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `<div class="date"><b>${+m[3]}</b><small>${MES[+m[2] - 1]}</small></div>` : ''; };
const fmt = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${+m[3]}/${+m[2]}/${m[1]}` : (d || ''); };
const localDateKey = (date = new Date()) => { const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date).map(part => [part.type, part.value])); return `${parts.year}-${parts.month}-${parts.day}`; };
const isPublished = item => { const today = localDateKey(); return (!item?.publishFrom || item.publishFrom <= today) && (!item?.publishUntil || item.publishUntil >= today); };
const reg = (col, list) => list.forEach(i => ITEMS[i.id] = { ...i, col });
const empty = el => el.innerHTML = '<p class="empty">Pronto vamos a sumar contenido acá.</p>';

function card(it, col) {
  const title = localizedValue(it, 'title');
  const description = localizedValue(it, 'description');
  const tag = localizedValue(it, 'tag');
  const place = localizedValue(it, 'place');
  const extra = localizedValue(it, 'extra');
  const meta = [place, extra].filter(Boolean).join(' · ');
  const mx = (col === 'eventos' || col === 'noticias') ? /^(\d{4})-(\d{2})-(\d{2})/.exec(it.date || '') : null;
  const dateLine = mx ? `<div class="card-date-inline"><span class="cdi-day">${+mx[3]}</span><span class="cdi-mon">${MES[+mx[2]-1]}</span></div>` : '';
  return `<article class="card rv" data-id="${it.id}" tabindex="0" role="button">
    <div class="c-img">${tag && col !== 'info' ? `<span class="tag">${esc(tag)}</span>` : ''}${media(it)}</div>
    <div class="c-body">${dateLine}${meta ? `<div class="meta">${esc(meta)}</div>` : ''}<h3>${esc(title)}</h3><p>${esc(description)}</p></div></article>`;
}

let cardCarouselTimers = [];
function initCardCarousels() {
  cardCarouselTimers.forEach(clearTimeout);
  cardCarouselTimers = [];
  $$('[data-card-carousel]').forEach((carousel, cIdx) => {
    const slides = $$('.card-slide', carousel);
    const dots = $$('.card-carousel-dot', carousel);
    if (slides.length < 2) return;
    let cur = 0;
    let timerId = null;

    const getDelay = slideEl => {
      const vid = slideEl?.querySelector('video');
      if (vid) {
        const d = Number(vid.duration);
        if (Number.isFinite(d) && d > 0) return Math.min(Math.max(d * 1000, 4500), 12000);
        return 7000;
      }
      return 4500;
    };

    const showSlide = nextIdx => {
      if (!carousel.isConnected) return;
      const prevVid = slides[cur]?.querySelector('video');
      if (prevVid) prevVid.pause();

      cur = (nextIdx + slides.length) % slides.length;
      slides.forEach((sl, idx) => sl.classList.toggle('active', idx === cur));
      dots.forEach((dt, idx) => dt.classList.toggle('active', idx === cur));

      const nextVid = slides[cur]?.querySelector('video');
      if (nextVid) {
        nextVid.loop = true;
        nextVid.currentTime = 0;
        nextVid.play().catch(() => { });
      }
      scheduleNext();
    };

    const scheduleNext = (extraOffset = 0) => {
      clearTimeout(timerId);
      const delay = getDelay(slides[cur]) + extraOffset;
      timerId = setTimeout(() => {
        if (!carousel.isConnected) return;
        if (document.visibilityState === 'visible' && $('#modal')?.hidden !== false) {
          showSlide(cur + 1);
        } else {
          scheduleNext();
        }
      }, delay);
      cardCarouselTimers.push(timerId);
    };

    const firstVid = slides[0]?.querySelector('video');
    if (firstVid) {
      firstVid.loop = true;
      firstVid.play().catch(() => { });
    }
    scheduleNext((cIdx % 4) * 350);
  });
}

function initYtBackgroundPlayer(containerEl, yId) {
  if (!containerEl || !yId) return;
  const mountDiv = document.createElement('div');
  const mountId = 'yt_mount_' + Math.random().toString(36).slice(2, 9);
  mountDiv.id = mountId;
  containerEl.appendChild(mountDiv);

  let revealed = false;
  const revealIframe = () => {
    if (revealed) return;
    revealed = true;
    setTimeout(() => {
      const ifr = containerEl.querySelector('iframe');
      if (ifr) ifr.classList.add('yt-ready');
    }, 3200);
  };

  function create() {
    try {
      new YT.Player(mountId, {
        videoId: yId,
        playerVars: {
          autoplay: 1,
          mute: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          rel: 0,
          showinfo: 0,
          loop: 1,
          playlist: yId,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin
        },
        events: {
          onReady: e => {
            try {
              e.target.mute();
              e.target.playVideo();
            } catch {}
          },
          onStateChange: e => {
            if (e.data === 1) { // YT.PlayerState.PLAYING
              revealIframe();
            }
          }
        }
      });
    } catch {}
  }

  if (window.YT && window.YT.Player) {
    create();
  } else {
    const timer = setInterval(() => {
      if (window.YT && window.YT.Player) {
        clearInterval(timer);
        create();
      }
    }, 150);
    setTimeout(() => {
      clearInterval(timer);
      revealIframe();
    }, 8000);
  }
}

function render() {
  const s = DATA.settings;
  applyLanguage(currentLang);
  // Hero
  const heroTitle = localizedSetting('heroTitle', s.heroTitle || '');
  const words = (heroTitle || '').split(' ');
  $('#heroTitle').innerHTML = words.map((w, i) => `<span class="w"><span style="--i:${i}">${esc(w)}</span></span>`).join(' ');
  $('#heroSub').textContent = localizedSetting('heroSubtitle', s.heroSubtitle || '');
  const hb = $('#heroBtn'); hb.textContent = localizedSetting('heroBtnText', LANGS[currentLang]?.heroButton || 'Descubrí qué hacer');
  const heroVideo = safe(localizedSetting('bgVideo', s.bgVideo || ''));
  const promoNews = (DATA.noticias || []).filter(n => isPublished(n) && n.promoBanner && (safe(n.image) || safe(n.video) || getYouTubeId(n.youtube || n.video) || (Array.isArray(n.gallery) && n.gallery.some(g => safe(g.url || g.image)))));
  const heroBanners = [...DATA.banners.filter(b => isPublished(b) && (safe(b.video) || safe(b.image) || getYouTubeId(b.youtube || b.video))), ...promoNews.map(n => {
    const mediaList = galleryItems(n);
    const nVideo = safe(n.video) || (mediaList[0]?.type === 'video' ? mediaList[0].url : '');
    const nImage = safe(n.image) || mediaList.find(i => i.type !== 'video')?.url || '';
    return { id: n.id, title: n.title, video: nVideo, image: nImage, youtube: n.youtube, duration: n.duration, promoSource: 'news' };
  })].filter(b => safe(b.video) || safe(b.image) || getYouTubeId(b.youtube || b.video));
  const heroSlides = heroBanners.length ? heroBanners : (heroVideo ? [{ video: heroVideo }] : []);
  if (heroSlides.length) {
    $('#fallback').style.display = 'none';
    $('#slides').innerHTML = heroSlides.map((b, i) => {
      const yId = getYouTubeId(b.youtube || b.video);
      if (yId) {
        const posterUrl = safe(b.image) || `https://img.youtube.com/vi/${yId}/hqdefault.jpg`;
        return `<div class="slide${i ? '' : ' on'}" data-yt-id="${yId}" data-duration="${esc(b.duration || '')}">
          <img src="${esc(posterUrl)}" alt="" class="yt-poster">
          <div class="yt-mount-wrap" data-yt-target="${yId}"></div>
          <div class="yt-shield"></div>
        </div>`;
      }
      return `<div class="slide${i ? '' : ' on'}" data-duration="${esc(b.duration || '')}">${isVid(b.video) ? `<video src="${esc(safe(b.video))}" ${b.image ? `poster="${esc(safe(b.image))}"` : ''} muted playsinline autoplay loop preload="${i ? 'none' : 'metadata'}"></video>` : `<img src="${esc(safe(b.image))}" alt="">`}</div>`;
    }).join('');
    $('#slides').querySelectorAll('[data-yt-target]').forEach(el => {
      initYtBackgroundPlayer(el, el.dataset.ytTarget);
    });
    $('#dots').innerHTML = heroSlides.length > 1 ? heroSlides.map((_, i) => `<button class="${i ? '' : 'on'}" aria-label="Banner ${i + 1}"></button>`).join('') : '';
    slider(heroSlides);
  } else {
    $('#fallback').style.display = 'block';
    $('#slides').innerHTML = '';
    $('#dots').innerHTML = '';
  }
  // Atractivos, eventos, etc.
  Object.keys(DATA).forEach(k => Array.isArray(DATA[k]) && reg(k, DATA[k]));
  const fill = (id, col, fn) => { const el = $(id), l = (DATA[col] || []).filter(isPublished); l.length ? el.innerHTML = l.map(fn).join('') : empty(el); };
  fill('#atractivos', 'atractivos', i => card(i, 'atractivos'));
  const ev = (DATA.eventos || []).filter(isPublished);
  renderEventCarousel(ev);
  const allPosts = [
    ...(DATA.noticias || []).filter(isPublished),
    ...(DATA.formularios || []).filter(isPublished).map(f => ({ ...f, tag: f.tag || 'Formulario', date: f.date || f.startDate || localDateKey(), isForm: true }))
  ];
  const nw = allPosts.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const renderLoopSection = (rowId, items, col, viewAllKey) => {
    const el = $('#' + rowId);
    if (!el) return;
    el.innerHTML = items.length ? items.map(i => card(i, col)).join('') : '<p class="empty">Pronto vamos a sumar contenido acá.</p>';
    const btn = document.querySelector(`[data-view-all="${viewAllKey}"]`);
    if (btn) {
      btn.hidden = items.length <= 4;
      btn.textContent = `${currentLang === 'en' ? 'View all' : 'Ver todo'} (${items.length})`;
    }
  };
  renderLoopSection('noticiasRow', nw, 'noticias', 'noticias');
  renderInfoSection();
  fill('#visitasList', 'visitas', i => {
    const route = parseRouteData(i);
    const hasRoute = !!(route && (route.start || route.end || (route.pois && route.pois.length)));
    return `<article class="vrow rv" data-id="${i.id}" tabindex="0" role="button" aria-label="Ver detalles de ${esc(localizedValue(i, 'title'))}">
      <div class="v-img">
        ${media(i)}
        ${hasRoute ? '<span class="vrow-map-badge">🧭 Con recorrido</span>' : ''}
      </div>
      <div>
        <h3>${esc(localizedValue(i, 'title'))}</h3>
        ${localizedValue(i, 'place') ? `<span class="pill">📍 ${esc(localizedValue(i, 'place'))}</span>` : ''}
        ${localizedValue(i, 'extra') ? `<span class="pill">🕒 ${esc(localizedValue(i, 'extra'))}</span>` : ''}
        <p>${esc(localizedValue(i, 'description'))}</p>
        <div class="vrow-actions">
          ${safe(localizedValue(i, 'link')) ? `<a class="link" href="${esc(localizedValue(i, 'link'))}" target="_blank" rel="noopener">${esc(localizedLabel('reserve', 'Reservar o consultar'))}</a>` : `<a class="link" href="#nosotros">${esc(localizedLabel('office', 'Consultar en la oficina'))}</a>`}
          ${hasRoute ? `<button type="button" class="btn-visita-map" data-open-route="${i.id}"><span class="icon">🧭</span> Ver recorrido y paradas</button>` : ''}
        </div>
      </div>
    </article>`;
  });
  const alojItems = (DATA.alojamientos || []).filter(isPublished);
  const gastroItems = (DATA.gastronomia || []).filter(isPublished);
  renderLoopSection('alojGrid', alojItems, 'alojamientos', 'alojamientos');
  renderLoopSection('gastronomiaGrid', gastroItems, 'gastronomia', 'gastronomia');
  syncPublicationArrows();
  initLoopCarousels();
  const path = '<svg viewBox="0 0 150 90"><path d="M5 80 C40 10 60 90 90 40 S130 10 145 20"/></svg>';
  fill('#corGrid', 'corredores', i => {
    const title = localizedValue(i, 'title');
    const extra = localizedValue(i, 'extra');
    const description = localizedValue(i, 'description');
    const p = PAL[(title || '').length % PAL.length];
    const corItems = cardMediaItems(i);
    const corMedia = corItems.length ? `<div class="cor-media">${media(i)}</div>` : '';
    return `<article class="cor rv" data-id="${i.id}" tabindex="0" role="button" style="--a:${p[0]};--b:${p[1]}">${corMedia}${path}${extra ? `<div class="meta">${esc(extra)}</div>` : ''}<h3>${esc(title)}</h3><p>${esc(description)}</p></article>`;
  });
  initCardCarousels();
  renderParquesSection();
  const hist = (DATA.historia || []).filter(isPublished);
  $('#historiaGrid').innerHTML = hist.length ? hist.map((i, idx) => {
    const title = localizedValue(i, 'title');
    const description = localizedValue(i, 'description');
    const firstMedia = (galleryItems(i)[0] || {});
    const mediaUrl = safe(firstMedia.url || localizedValue(i, 'image'));
    const cover = mediaUrl ? (firstMedia.type === 'video' || isVid(mediaUrl) ? `<video src="${esc(mediaUrl)}" muted loop autoplay playsinline></video>` : `<img src="${esc(mediaUrl)}" alt="${esc(title)}" loading="lazy">`) : `<div class="ph" style="--a:#d9d7c0;--b:#9aa38a">${RIDGE}</div>`;
    return `<article class="history-feature rv ${idx % 2 ? 'reverse' : ''}" data-id="${i.id}">
      <div class="history-media">${cover}</div>
      <div class="history-copy">
        <span class="history-kicker">Historia</span>
        <h3>${esc(title)}</h3>
        <p>${esc(description)}</p>
      </div>
    </article>`;
  }).join('') : '<p class="empty">Pronto vamos a sumar contenido de historia acá.</p>';
  // Banda de video
  const band = $('#band');
  const bgTitle = localizedSetting('bgTitle', s.bgTitle || '');
  const bgText = localizedSetting('bgText', s.bgText || '');
  const bv = $('#bandVideo'); if (safe(localizedSetting('bgVideo', s.bgVideo || ''))) { bv.src = localizedSetting('bgVideo', s.bgVideo || ''); bv.play().catch(() => { }); } else bv.remove();
  $('#bandTitle').textContent = bgTitle; $('#bandText').textContent = bgText;
  if (band && !(bgTitle || bgText || safe(localizedSetting('bgVideo', s.bgVideo || '')))) {
    band.style.display = 'none';
  } else if (band) {
    band.style.display = '';
  }
  // Nosotros / contacto
  $('#aboutTitle').textContent = localizedSetting('aboutTitle', s.aboutTitle || 'Quiénes somos');
  $('#aboutText').innerHTML = (localizedSetting('aboutText', s.aboutText || '') || '').split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join('');
  $('#aboutImg').innerHTML = safe(localizedSetting('aboutImage', s.aboutImage || '')) ? `<img src="${esc(localizedSetting('aboutImage', s.aboutImage || ''))}" alt="">` : '<img class="logo" src="/img/turismo.jpg" alt="Dirección de Turismo">';



  const directorName = s.directorName || 'Lic. Gerardo Cruz';
  const directorTitle = s.directorTitle || 'Director de Turismo Municipal de Concepción';
  const directorBio = (s.directorBio || 'Soy el Lic. Gerardo Cruz, Director de Turismo de Concepción y coordinador del Complejo Samay Cochuna.').trim();
  const directorImage = safe(s.directorImage || s.aboutImage || '');
  const rawDirectorGallery = s.directorGallery;
  const parsedDirectorGallery = Array.isArray(rawDirectorGallery) ? rawDirectorGallery : (typeof rawDirectorGallery === 'string' ? (() => { try { const parsed = JSON.parse(rawDirectorGallery); return Array.isArray(parsed) ? parsed : []; } catch { return []; } })() : []);
  let directorGallery = parsedDirectorGallery.filter(item => safe(item?.url || item?.image));
  if (!directorGallery.length) {
    const defaultTeamText = (s.galleryText_0 || '').trim() || 'Les presentamos al equipo humano que trabaja día a día para mantener, cuidar y mejorar las instalaciones de nuestro querido predio Samay Cochuna. Gracias a su dedicación, esfuerzo y compromiso constante, cada espacio se encuentra óptimamente preparado para recibir a quienes nos visitan y disfrutan de este entorno natural único. Cada mejora, cada detalle y cada rincón reflejan el trabajo diario de personas que ponen todo su empeño para que Samay Cochuna siga creciendo y brindando experiencias inolvidables a vecinos y turistas. Porque detrás de cada sendero, cada espacio verde y cada momento compartido en la montaña, hay un gran equipo haciendo posible que este lugar luzca cada día más hermoso.';
    directorGallery = [{ type: 'image', url: '/uploads/1793892945727-9998ef.png', text: defaultTeamText }];
  }
  const directorWrap = $('#directorProfile');
  if (directorWrap) {
    const galleryMarkup = directorGallery.length ? `<div class="director-gallery-shell" data-director-gallery>
      <div class="director-gallery-track">${directorGallery.map((item) => {
      const src = safe(item?.url || item?.image || '');
      const text = (item?.text || item?.title || '').trim();
      const media = src ? (isVid(src) ? `<video src="${esc(src)}" muted loop autoplay playsinline></video>` : `<img src="${esc(src)}" alt="${esc(text || directorName)}">`) : '';
      return `<figure class="director-gallery-item">${media ? `<div class="director-gallery-media">${media}</div>` : ''}${text ? `<figcaption>${esc(text)}</figcaption>` : ''}</figure>`;
    }).join('')}</div>
      ${directorGallery.length > 1 ? `<div class="director-gallery-controls">
        <button class="director-gallery-btn director-gallery-prev" type="button" aria-label="Anterior">‹</button>
        <div class="director-gallery-dots">${directorGallery.map((_, i) => `<span class="director-gallery-dot ${i === 0 ? 'active' : ''}" data-index="${i}"></span>`).join('')}</div>
        <button class="director-gallery-btn director-gallery-next" type="button" aria-label="Siguiente">›</button>
      </div>` : ''}
    </div>` : '';
    directorWrap.innerHTML = `
      <div class="director-panel">
        <div class="director-photo">${directorImage ? `<img src="${esc(directorImage)}" alt="${esc(directorName)}">` : '<img class="logo" src="/img/turismo.jpg" alt="Dirección de Turismo">'}</div>
        <div class="director-content">
          <span class="director-tag">Director de Turismo Municipal</span>
          <h3>${esc(directorName)}</h3>
          <p class="director-role">${esc(directorTitle)}</p>
          <div class="director-copy">${directorBio.split(/\n\s*\n|\n/).map(par => `<p>${esc(par)}</p>`).join('')}</div>
        </div>
      </div>
      ${galleryMarkup}
    `;
    const galleryShell = directorWrap.querySelector('[data-director-gallery]');
    if (galleryShell && directorGallery.length > 1) {
      const track = galleryShell.querySelector('.director-gallery-track');
      const slides = [...galleryShell.querySelectorAll('.director-gallery-item')];
      const dots = [...galleryShell.querySelectorAll('.director-gallery-dot')];
      const prevBtn = galleryShell.querySelector('.director-gallery-prev');
      const nextBtn = galleryShell.querySelector('.director-gallery-next');
      let index = 0;
      let timer = null;
      const update = nextIndex => {
        index = (nextIndex + slides.length) % slides.length;
        track.style.transform = `translateX(-${index * 100}%)`;
        dots.forEach((dot, i) => dot.classList.toggle('active', i === index));
      };
      const restart = () => {
        clearInterval(timer);
        timer = setInterval(() => update(index + 1), 4500);
      };
      prevBtn?.addEventListener('click', () => { update(index - 1); restart(); });
      nextBtn?.addEventListener('click', () => { update(index + 1); restart(); });
      dots.forEach(dot => dot.addEventListener('click', () => { update(Number(dot.dataset.index)); restart(); }));
      update(0);
      restart();
    }
  }

  const footerContact = [
    s.address && `<li><span aria-hidden="true">⌖</span><span>${esc(s.address)}</span></li>`,
    s.hours && `<li><span aria-hidden="true">◷</span><span>${esc(s.hours)}</span></li>`
  ].filter(Boolean);
  $('#footerContact').innerHTML = footerContact.join('');
  const socialLinks = [
    s.facebook && `<a href="${esc(s.facebook)}" aria-label="Facebook" title="Facebook" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V21z"/></svg></a>`,
    s.instagram && `<a href="${esc(s.instagram)}" aria-label="Instagram" title="Instagram" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle class="footer-social-dot" cx="17.7" cy="6.6" r="1"/></svg></a>`,
    s.whatsapp && `<a class="footer-social-whatsapp" href="https://wa.me/${esc(s.whatsapp.replace(/\D/g, ''))}" aria-label="WhatsApp" title="WhatsApp ${esc(s.whatsapp)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.6a8 8 0 0 1-11.8 7L4 20l1.4-4A8 8 0 1 1 20 11.6Z"/><path d="M9 8.5c.3-.6.6-.6.9-.6h.4c.2 0 .4 0 .5.4l.7 1.7c.1.3.1.5-.1.7l-.6.7c-.2.2-.2.4 0 .7.5.8 1.2 1.5 2 2 .3.2.5.2.7-.1l.8-.9c.2-.2.4-.3.7-.2l1.6.8c.3.1.4.3.4.5 0 .3-.2 1.1-.7 1.5-.5.5-1.2.7-1.9.6-1-.2-2.2-.8-3.4-1.8-1.4-1.2-2.4-2.7-2.7-3.7-.3-.8 0-1.7.5-2.3Z"/></svg></a>`,
    s.web && `<a href="${esc(s.web)}" aria-label="Sitio web municipal" title="Sitio web municipal" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.5 12h17M12 3c2.2 2.4 3.2 5.4 3.2 9s-1 6.6-3.2 9c-2.2-2.4-3.2-5.4-3.2-9S9.8 5.4 12 3z"/></svg></a>`
  ].filter(Boolean);
  $('#footerSocial').innerHTML = socialLinks.join('');
  const interestItems = [
    s.web && { title: 'Municipalidad de Concepción', link: s.web },
    ...(DATA.attractivos || []), ...(DATA.eventos || []), ...(DATA.noticias || []), ...(DATA.info || []),
    ...(DATA.visitas || []), ...(DATA.alojamientos || []), ...(DATA.gastronomia || []), ...(DATA.corredores || []), ...(DATA.historia || [])
  ].filter(item => item && safe(item.link));
  const interestSeen = new Set();
  const interestMarkup = interestItems.filter(item => {
    const url = safe(item.link);
    if (!url) return false;
    let key = url;
    try { key = new URL(url, window.location.origin).href.toLowerCase(); } catch { }
    if (interestSeen.has(key)) return false;
    interestSeen.add(key);
    return true;
  }).slice(0, 7).map(item => `<li><a href="${esc(safe(item.link))}" target="_blank" rel="noopener">${esc(localizedValue(item, 'title', 'Más información'))}</a></li>`);
  interestMarkup.push('<li><a href="https://www.tucumanturismo.gob.ar/" target="_blank" rel="noopener">Tucumán Turismo</a></li>');
  $('#footerInterest').innerHTML = interestMarkup.join('');
  const footInfo = $('#footInfo');
  if (footInfo) footInfo.remove();
  const mapUrl = normalizeMapUrl(s.mapUrl || s.address, 'https://www.google.com/maps?q=Plaza+Mitre+Concepci%C3%B3n+Tucum%C3%A1n&output=embed');
  $('#map').innerHTML = `<iframe src="${esc(mapUrl)}" loading="lazy" title="Mapa" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`;
  const mapModal = $('#mapModal');
  const mapFrame = $('#mapModalFrame');
  $('#mapToggle').onclick = () => { mapFrame.src = mapUrl; mapModal.hidden = false; };
  mapModal.onclick = e => { if (e.target === mapModal && backdropDownTarget === mapModal) mapModal.hidden = true; };
  $('.map-close')?.addEventListener('click', () => mapModal.hidden = true);

  const instaLink = $('#instaLink');
  const instaFeed = $('#instaFeed');
  const instaFallback = $('#instaFallback');
  const rawInstagram = String(s.instagram || 'https://www.instagram.com/turismoconcepcion.tuc/').trim();
  const instaUser = rawInstagram.match(/instagram\.com\/(?:p\/|reel\/|tv\/)?([^/?#]+)/i)?.[1] || 'turismoconcepcion.tuc';
  const instaUrl = `https://www.instagram.com/${instaUser}/embed`;
  if (instaLink) instaLink.href = rawInstagram.startsWith('http') ? rawInstagram : `https://${rawInstagram}`;
  if (instaFeed) { instaFeed.src = instaUrl; instaFeed.setAttribute('src', instaUrl); }
  if (instaFallback) instaFallback.hidden = false;
  instaFeed?.addEventListener('load', () => { if (instaFallback) instaFallback.hidden = true; }, { once: true });
  instaFeed?.addEventListener('error', () => { if (instaFallback) instaFallback.hidden = false; }, { once: true });

  setupLiveCam();
  observe();
}

let parquesBannerTimer = null;

function renderParquesSection() {
  const s = DATA.settings || {};
  const banners = (DATA.parquesBanners || []).filter(isPublished);
  const avisos = (DATA.parquesAvisos || []).filter(isPublished);
  const noticias = (DATA.parquesNoticias || []).filter(isPublished);

  // 0. Textos editables del encabezado, "Acerca de" y tarjetas institucionales
  const setTxt = (sel, val) => { const el = $(sel); if (el && val) el.textContent = val; };
  setTxt('#parques .parques-kicker', s.pnKicker);
  setTxt('#parques .parques-hero-title', s.pnTitle);
  setTxt('#parques .parques-hero-sub', s.pnSubtitle);

  const acercaEl = $('#parquesAcercaBlock');
  if (acercaEl) {
    const aboutTitle = s.pnAboutTitle || 'El Parque Nacional Aconquija y su Intendencia';
    const aboutLead = s.pnAboutLead || 'Creado para resguardar uno de los paisajes más imponentes del norte argentino, el Parque Nacional Aconquija protege más de 94.000 hectáreas de selvas de Yungas y cumbres altoandinas en las sierras del Aconquija, nacientes de ríos vitales y hogar del sitio arqueológico La Ciudacita.';
    const aboutText = s.pnAboutText || 'Su administración territorial está a cargo de la Intendencia del Parque Nacional Aconquija (Administración de Parques Nacionales), con sede operativa en Concepción, Tucumán. Desde allí se coordina el cuerpo de guardaparques, la conservación de la biodiversidad, el mantenimiento de portales y senderos, el registro obligatorio de visitantes y la atención e información al público.';
    const ICONS = {
      leaf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
      landmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>',
      compass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
      mapPin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
      phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
      mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
      clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
      mountain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>'
    };

    const pillars = [
      { iconSvg: ICONS.leaf, title: s.pnPillar1Title || 'Conservación', text: s.pnPillar1Text || 'Preservación de las ecorregiones Yungas y Altos Andes, flora, fauna y cuencas hídricas.' },
      { iconSvg: ICONS.landmark, title: s.pnPillar2Title || 'Intendencia', text: s.pnPillar2Text || 'Gestión operativa, cuerpo de guardaparques y atención al visitante en Concepción.' },
      { iconSvg: ICONS.compass, title: s.pnPillar3Title || 'Uso Público', text: s.pnPillar3Text || 'Habilitación de portales, senderos, control de accesos y registro para alta montaña.' }
    ];
    acercaEl.innerHTML = `
      <div class="parques-about-main">
        <span class="parques-block-badge">🌿 Acerca de</span>
        <h3>${esc(aboutTitle)}</h3>
        <p class="parques-about-lead">${esc(aboutLead)}</p>
        <p class="parques-about-text">${esc(aboutText)}</p>
      </div>
      <div class="parques-about-pillars">
        ${pillars.map(p => `
          <div class="parques-pillar">
            <span class="parques-pillar-icon">${p.iconSvg}</span>
            <div>
              <strong>${esc(p.title)}</strong>
              <p>${esc(p.text)}</p>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  const infoStripEl = $('#parques .parques-info-strip');
  if (infoStripEl) {
    const addr = s.pnAddress || 'Raúl Alfonsín 1400 (entre Av. Las Américas y Ernesto Padilla)\nCP T4146 · Concepción, Tucumán';
    const phone = s.pnPhone || '+54 3865 35-8562';
    const email = s.pnEmail || 'aconquija@apn.gob.ar';
    const hours = s.pnHours || 'Lunes a viernes · 8:00 a 15:00 hs';
    const igRaw = s.pnInstagram || 'https://www.instagram.com/parquenacionalaconquija/';
    let igUrl = igRaw.trim();
    if (igUrl && !igUrl.startsWith('http')) {
      igUrl = 'https://www.instagram.com/' + igUrl.replace(/^@/, '');
    }
    const igHandle = igUrl ? (igUrl.replace(/\/+$/, '').split('/').pop() ? '@' + igUrl.replace(/\/+$/, '').split('/').pop() : 'Instagram') : '@parquenacionalaconquija';
    const webLabel = s.pnWebsiteLabel || 'Parque Nacional Aconquija';
    const webUrl = safe(s.pnWebsiteUrl) || 'https://www.argentina.gob.ar/parquesnacionales/region-noroeste/parque-nacional-aconquija';
    const area = s.pnArea || '94.000 hectáreas · Ecorregiones: Yungas y Altos Andes';
    infoStripEl.innerHTML = `
      <div class="parques-info-card">
        <span class="parques-info-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg></span>
        <div><strong>Dirección</strong><span>${esc(addr).replace(/\n/g, '<br>')}</span></div>
      </div>
      <div class="parques-info-card">
        <span class="parques-info-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg></span>
        <div><strong>Teléfono</strong><span>${esc(phone)}</span></div>
      </div>
      <div class="parques-info-card">
        <span class="parques-info-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg></span>
        <div><strong>Email</strong><span><a href="mailto:${esc(email)}">${esc(email)}</a></span></div>
      </div>
      <div class="parques-info-card parques-info-card--link">
        <span class="parques-info-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg></span>
        <div><strong>Instagram</strong><span><a href="${esc(igUrl)}" target="_blank" rel="noopener">${esc(igHandle)} ↗</a></span></div>
      </div>
      <div class="parques-info-card">
        <span class="parques-info-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></span>
        <div><strong>Horario de atención</strong><span>${esc(hours)}</span></div>
      </div>
      <div class="parques-info-card parques-info-card--link">
        <span class="parques-info-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></span>
        <div><strong>Sitio oficial</strong><span><a href="${esc(webUrl)}" target="_blank" rel="noopener">${esc(webLabel)} ↗</a></span></div>
      </div>
      <div class="parques-info-card">
        <span class="parques-info-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg></span>
        <div><strong>Superficie</strong><span>${esc(area)}</span></div>
      </div>
    `;
  }

  // 1. Carrusel de Banners
  const slidesEl = $('#parquesBannerSlides');
  const dotsEl = $('#parquesBannerDots');
  const prevBtn = $('#parquesBannerPrev');
  const nextBtn = $('#parquesBannerNext');

  if (parquesBannerTimer) { clearInterval(parquesBannerTimer); parquesBannerTimer = null; }

  const sendParquesYt = (slideEl, command) => {
    const ifr = slideEl?.querySelector('iframe');
    if (ifr) {
      try {
        ifr.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: command, args: [] }), '*');
      } catch { }
    }
  };

  if (slidesEl) {
    if (banners.length) {
      slidesEl.innerHTML = banners.map((b, i) => {
        const yId = getYouTubeId(b.youtube || b.video);
        if (yId) {
          const posterUrl = safe(b.image) || `https://img.youtube.com/vi/${yId}/hqdefault.jpg`;
          return `<div class="parques-banner-slide${i === 0 ? ' active' : ''}" data-idx="${i}" data-yt-id="${yId}" data-duration="${esc(b.duration || '')}">
            <img src="${esc(posterUrl)}" alt="" class="yt-poster">
            <div class="yt-mount-wrap" data-yt-target="${yId}"></div>
            <div class="yt-shield"></div>
          </div>`;
        }
        const v = safe(b.video);
        const img = safe(b.image);
        const first = galleryItems(b)[0];
        const src = v || img || safe(first?.url);
        const isVideo = v ? true : (img ? false : (first?.type === 'video' || isVid(src)));
        const visual = src ? (isVideo ? `<video src="${esc(src)}" muted loop playsinline autoplay></video>` : `<img src="${esc(src)}" alt="${esc(b.title || '')}">`) : `<div class="parques-slide-fallback"></div>`;
        return `<div class="parques-banner-slide${i === 0 ? ' active' : ''}" data-idx="${i}" data-duration="${esc(b.duration || '')}">${visual}</div>`;
      }).join('');

      slidesEl.querySelectorAll('[data-yt-target]').forEach(el => {
        initYtBackgroundPlayer(el, el.dataset.ytTarget);
      });

      if (dotsEl) {
        dotsEl.innerHTML = banners.length > 1 ? banners.map((_, i) => `<button class="parques-banner-dot${i === 0 ? ' active' : ''}" data-idx="${i}" aria-label="Banner ${i + 1}"></button>`).join('') : '';
      }

      const slides = [...slidesEl.querySelectorAll('.parques-banner-slide')];
      const dots = dotsEl ? [...dotsEl.querySelectorAll('.parques-banner-dot')] : [];
      let curIdx = 0;

      const getParquesSlideDuration = idx => {
        const item = banners[idx];
        const dur = Number(item?.duration || slides[idx]?.dataset?.duration);
        if (dur && dur >= 3) return dur * 1000;
        return 10000; // 10s por defecto
      };

      const armParquesSlide = () => {
        clearTimeout(parquesBannerTimer);
        if (banners.length <= 1) return;
        const dur = getParquesSlideDuration(curIdx);
        parquesBannerTimer = setTimeout(() => {
          if (document.visibilityState === 'visible' && $('#modal')?.hidden !== false) {
            setSlide(curIdx + 1);
          } else {
            armParquesSlide();
          }
        }, dur);
      };

      const setSlide = n => {
        curIdx = (n + slides.length) % slides.length;
        slides.forEach((sl, idx) => {
          const isActive = idx === curIdx;
          sl.classList.toggle('active', isActive);
          const v = sl.querySelector('video');
          if (v) {
            if (isActive) {
              v.loop = true; // bucle continuo si el video dura menos que el tiempo fijado
              v.currentTime = 0;
              v.play().catch(() => {});
            } else {
              v.pause();
            }
          }
        });
        dots.forEach((dt, idx) => dt.classList.toggle('active', idx === curIdx));
        armParquesSlide();
      };

      if (prevBtn) {
        prevBtn.style.display = banners.length > 1 ? 'flex' : 'none';
        prevBtn.onclick = () => setSlide(curIdx - 1);
      }
      if (nextBtn) {
        nextBtn.style.display = banners.length > 1 ? 'flex' : 'none';
        nextBtn.onclick = () => setSlide(curIdx + 1);
      }
      dots.forEach(dt => dt.onclick = () => setSlide(Number(dt.dataset.idx)));

      const firstVideo = slides[0]?.querySelector('video');
      if (firstVideo) {
        firstVideo.loop = true;
        firstVideo.setAttribute('loop', '');
        firstVideo.play().catch(() => {});
        firstVideo.onended = () => {
          firstVideo.currentTime = 0;
          firstVideo.play().catch(() => {});
        };
      }

      if (banners.length > 1) {
        armParquesSlide();
      }
    } else {
      slidesEl.innerHTML = `<div class="parques-banner-slide active"><div class="parques-slide-fallback"></div></div>`;
      if (dotsEl) dotsEl.innerHTML = '';
      if (prevBtn) prevBtn.style.display = 'none';
      if (nextBtn) nextBtn.style.display = 'none';
    }
  }

  // 2. Información y Novedades unificadas de la Intendencia
  const avisosGrid = $('#parquesAvisosGrid');
  if (avisosGrid) {
    const unified = [
      ...avisos.map(item => ({ ...item, _defaultTag: 'Aviso' })),
      ...noticias.map(item => ({ ...item, _defaultTag: 'Novedad' }))
    ].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    if (unified.length) {
      avisosGrid.innerHTML = unified.map(item => {
        const title = localizedValue(item, 'title');
        const desc = localizedValue(item, 'description');
        const tag = localizedValue(item, 'tag') || item._defaultTag || 'Información';
        const date = item.date ? fmt(item.date) : '';
        const yId = getYouTubeId(item.youtube || item.video);
        const v = safe(localizedValue(item, 'video'));
        const img = safe(localizedValue(item, 'image'));
        const first = galleryItems(item)[0];
        const ytThumb = yId ? `https://img.youtube.com/vi/${yId}/hqdefault.jpg` : '';
        const mediaSrc = v || img || ytThumb || safe(first?.url);
        const isVideo = v ? true : (img ? false : (first?.type === 'video' || isVid(mediaSrc)));
        const mediaHtml = mediaSrc
          ? `<div class="parques-aviso-media">${yId && !v ? `<img src="${esc(mediaSrc)}" alt="${esc(title)}" loading="lazy">` : (isVideo ? `<video src="${esc(mediaSrc)}" muted loop playsinline autoplay></video>` : `<img src="${esc(mediaSrc)}" alt="${esc(title)}" loading="lazy">`)}</div>`
          : `<div class="parques-aviso-media-ph"><span>⛰️</span></div>`;

        return `
          <article class="parques-aviso-card rv" data-id="${esc(item.id)}" tabindex="0" role="button" aria-label="Ver información: ${esc(title)}">
            ${mediaHtml}
            <div class="parques-aviso-body">
              <div class="parques-aviso-meta">
                <span class="parques-aviso-tag">${esc(tag)}</span>
                ${date ? `<span class="parques-aviso-date">📅 ${esc(date)}</span>` : ''}
              </div>
              <h4 class="parques-aviso-title">${esc(title)}</h4>
              <p class="parques-aviso-desc">${esc(desc)}</p>
              <span class="parques-aviso-more">Ver detalle <span>→</span></span>
            </div>
          </article>
        `;
      }).join('');

      const viewAllBtn = document.querySelector('[data-view-all="parques"]');
      if (viewAllBtn) {
        viewAllBtn.hidden = unified.length <= 3;
        viewAllBtn.textContent = `${currentLang === 'en' ? 'View all' : 'Ver todo'} (${unified.length})`;
      }
    } else {
      avisosGrid.innerHTML = `<p class="parques-empty">No hay información o novedades recientes cargadas por la Intendencia del Parque Nacional.</p>`;
      const viewAllBtn = document.querySelector('[data-view-all="parques"]');
      if (viewAllBtn) viewAllBtn.hidden = true;
    }
    syncPublicationArrows();
    initLoopCarousels();
  }
}

function setupLiveCam() {
  const btn = $('#btnLiveCam');
  const modal = $('#liveCamModal');
  const closeBtn = $('#liveModalClose');
  const body = $('#liveModalBody');
  const titleEl = $('#liveCamModalTitle');
  const descEl = $('#liveCamModalDesc');

  if (!btn || !modal) return;

  const s = DATA?.settings || {};
  const isEnabled = s.liveCamActive !== false && s.liveCamActive !== '0' && s.liveCamActive !== 'false';
  btn.style.display = isEnabled ? 'inline-flex' : 'none';

  const title = localizedSetting('liveCamTitle', s.liveCamTitle || 'Cámara en Vivo · Concepción');
  const desc = localizedSetting('liveCamDesc', s.liveCamDesc || 'Transmisión en directo desde la ciudad de Concepción, Tucumán.');

  if (titleEl) titleEl.textContent = title;
  if (descEl) descEl.textContent = desc;

  const ytLink = $('#liveCamYtLink');
  if (ytLink) {
    const yId = getYouTubeId(s.liveCamUrl);
    if (yId) {
      ytLink.href = `https://www.youtube.com/watch?v=${yId}`;
      ytLink.hidden = false;
    } else {
      ytLink.hidden = true;
    }
  }

  function closeModal() {
    modal.hidden = true;
    if (body) body.innerHTML = '';
  }

  function renderStream(streamUrl) {
    if (!body) return;
    const url = String(streamUrl || '').trim();
    const yId = getYouTubeId(url);

    if (yId) {
      const embedSrc = `https://www.youtube.com/embed/${yId}?autoplay=1&mute=1&playsinline=1&rel=0`;
      body.innerHTML = `<iframe src="${esc(embedSrc)}" title="${esc(title)}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`;
    } else if (url.startsWith('<iframe') && url.includes('</iframe>')) {
      body.innerHTML = url;
    } else if (/\.(mp4|webm|m3u8)($|\?)/i.test(url)) {
      body.innerHTML = `<video src="${esc(url)}" controls autoplay muted playsinline style="width:100%;height:100%;background:#000;"></video>`;
    } else if (url.startsWith('http://') || url.startsWith('https://')) {
      body.innerHTML = `<iframe src="${esc(url)}" title="${esc(title)}" frameborder="0" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
    } else {
      body.innerHTML = `
        <div class="live-placeholder">
          <div class="live-placeholder-icon">📹</div>
          <h4>Cámara en Vivo en Preparación</h4>
          <p>La transmisión oficial de la ciudad estará disponible próximamente en este espacio.</p>
          <div class="live-placeholder-note">
            💡 Podés configurar o actualizar el enlace de transmisión (YouTube Live o stream) desde el <strong>Panel de Administración &gt; Ajustes del sitio</strong>.
          </div>
          <button type="button" class="live-demo-btn" id="btnLiveDemo">Ver transmisión de demostración</button>
        </div>
      `;
      const demoBtn = $('#btnLiveDemo');
      if (demoBtn) {
        demoBtn.onclick = () => {
          renderStream('https://www.youtube.com/watch?v=jfKfPfyJRdk');
        };
      }
    }
  }

  function openModal() {
    modal.hidden = false;
    renderStream(s.liveCamUrl);
  }

  btn.onclick = openModal;
  if (closeBtn) closeBtn.onclick = closeModal;
  modal.onclick = e => { if (e.target === modal && backdropDownTarget === modal) closeModal(); };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });
}
const LOOP_CAROUSEL_IDS = ['noticiasRow', 'alojGrid', 'gastronomiaGrid', 'parquesAvisosGrid'];
let loopCarouselTimers = [];
function stepLoopRow(row, dir) {
  if (!row) return;
  const firstCard = row.querySelector('.card, .parques-aviso-card');
  const gap = parseFloat(getComputedStyle(row).gap) || 18;
  const step = firstCard ? firstCard.getBoundingClientRect().width + gap : 320;
  const maxScroll = Math.max(0, row.scrollWidth - row.clientWidth);
  if (maxScroll <= 2) return;
  if (dir > 0) {
    if (row.scrollLeft >= maxScroll - 8) row.scrollTo({ left: 0, behavior: 'smooth' });
    else row.scrollBy({ left: step, behavior: 'smooth' });
  } else {
    if (row.scrollLeft <= 8) row.scrollTo({ left: maxScroll, behavior: 'smooth' });
    else row.scrollBy({ left: -step, behavior: 'smooth' });
  }
}
function initLoopCarousels() {
  loopCarouselTimers.forEach(clearInterval);
  loopCarouselTimers = [];
  LOOP_CAROUSEL_IDS.forEach(id => {
    const row = $('#' + id);
    if (!row) return;
    let paused = false;
    row.onmouseenter = () => { paused = true; };
    row.onmouseleave = () => { paused = false; };
    row.ontouchstart = () => { paused = true; };
    row.ontouchend = () => { setTimeout(() => { paused = false; }, 2500); };
    const timer = setInterval(() => {
      if (paused || document.visibilityState !== 'visible' || $('#modal')?.hidden === false) return;
      if (row.scrollWidth > row.clientWidth + 4) stepLoopRow(row, 1);
    }, 4500);
    loopCarouselTimers.push(timer);
  });
}
function openViewAllModal(key) {
  let items = [], title = '', col = key;
  if (key === 'noticias') {
    const allPosts = [
      ...(DATA.noticias || []).filter(isPublished),
      ...(DATA.formularios || []).filter(isPublished).map(f => ({ ...f, tag: f.tag || 'Formulario', date: f.date || f.startDate || localDateKey(), isForm: true }))
    ];
    items = allPosts.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    title = LANGS[currentLang]?.section?.noticiasTitle || 'Novedades';
  } else if (key === 'alojamientos') {
    items = (DATA.alojamientos || []).filter(isPublished);
    title = LANGS[currentLang]?.section?.alojamientosTitle || 'Alojamientos';
  } else if (key === 'gastronomia') {
    items = (DATA.gastronomia || []).filter(isPublished);
    title = LANGS[currentLang]?.section?.gastronomiaTitle || 'Gastronomía';
  } else if (key === 'parques') {
    items = [
      ...(DATA.parquesAvisos || []).filter(isPublished).map(item => ({ ...item, tag: item.tag || 'Aviso' })),
      ...(DATA.parquesNoticias || []).filter(isPublished).map(item => ({ ...item, tag: item.tag || 'Novedad' }))
    ].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    title = 'Información de la Intendencia · P.N. Aconquija';
  }
  const mBox = $('#modal .m-box');
  if (mBox) { mBox.classList.add('m-box-wide'); mBox.scrollTop = 0; }
  $('#mBody').innerHTML = `
    <div class="view-all-head">
      <h3>${esc(title)}</h3>
      <span class="view-all-count">${items.length} ${currentLang === 'en' ? 'publications' : 'publicaciones'}</span>
    </div>
    <div class="view-all-grid">
      ${items.length ? items.map(i => card(i, col)).join('') : '<p class="empty">Pronto vamos a sumar contenido acá.</p>'}
    </div>
  `;
  initCardCarousels();
  $('#modal').hidden = false;
  document.body.style.overflow = 'hidden';
}
function syncPublicationArrows() {
  LOOP_CAROUSEL_IDS.forEach(id => {
    const row = $('#' + id);
    const arrows = row?.parentElement.querySelector('.arrows');
    if (row && arrows) arrows.hidden = row.scrollWidth <= row.clientWidth + 2;
  });
}
window.addEventListener('resize', syncPublicationArrows, { passive: true });

const INFO_PALETTES = [
  // 1: Solar Gold / Amber (Uiverse ilkhoeri)
  {
    bg: 'radial-gradient(circle, rgba(252, 240, 142, 1) 0%, rgba(246, 173, 32, 1) 40%, rgba(192, 142, 8, 1) 100%)',
    glow: 'rgba(246, 173, 32, 0.45)',
    lineA: '#f6ad20',
    lineB: '#ffd400',
    lineC: '#fcf08e',
    lineD: '#ffffff'
  },
  // 2: Electric Cyan / Sky (Uiverse ilkhoeri)
  {
    bg: 'radial-gradient(circle, rgba(142, 249, 252, 1) 0%, rgba(32, 164, 246, 1) 40%, rgba(8, 81, 192, 1) 100%)',
    glow: 'rgba(32, 164, 246, 0.45)',
    lineA: '#2f69f2',
    lineB: '#6366f1',
    lineC: '#84ccfc',
    lineD: '#14d3f5'
  },
  // 3: Neon Purple / Magenta (Uiverse ilkhoeri)
  {
    bg: 'radial-gradient(circle, rgba(222, 128, 233, 1) 0%, rgba(213, 32, 246, 1) 40%, rgba(139, 6, 157, 1) 100%)',
    glow: 'rgba(213, 32, 246, 0.45)',
    lineA: '#8b069d',
    lineB: '#d520f6',
    lineC: '#de80e9',
    lineD: '#ffffff'
  },
  // 4: Emerald / Yungas Green
  {
    bg: 'radial-gradient(circle, rgba(162, 252, 190, 1) 0%, rgba(34, 197, 94, 1) 40%, rgba(15, 118, 54, 1) 100%)',
    glow: 'rgba(34, 197, 94, 0.45)',
    lineA: '#0f7636',
    lineB: '#22c55e',
    lineC: '#a2fcbe',
    lineD: '#86efac'
  },
  // 5: Solar Coral / Flame
  {
    bg: 'radial-gradient(circle, rgba(254, 180, 150, 1) 0%, rgba(249, 115, 22, 1) 40%, rgba(194, 65, 12, 1) 100%)',
    glow: 'rgba(249, 115, 22, 0.45)',
    lineA: '#c2410c',
    lineB: '#f97316',
    lineC: '#feb496',
    lineD: '#fdba74'
  },
  // 6: Electric Rose / Berry
  {
    bg: 'radial-gradient(circle, rgba(253, 164, 215, 1) 0%, rgba(236, 72, 153, 1) 40%, rgba(157, 23, 77, 1) 100%)',
    glow: 'rgba(236, 72, 153, 0.45)',
    lineA: '#9d174d',
    lineB: '#ec4899',
    lineC: '#fda4d7',
    lineD: '#f472b6'
  }
];

let info3dTimer = null;
let info3dIndex = 0;

function renderInfoSection() {
  if (info3dTimer) { clearInterval(info3dTimer); info3dTimer = null; }
  const root = $('#infoGrid');
  if (!root) return;
  const list = (DATA.info || []).filter(isPublished);
  root.dataset.count = String(list.length);

  if (!list.length) {
    root.innerHTML = '<p class="empty">Pronto vamos a sumar contenido acá.</p>';
    return;
  }

  const makeCardHtml = (i, idx) => {
    const p = INFO_PALETTES[idx % INFO_PALETTES.length];
    const img = safe(localizedValue(i, 'image'));
    const icon = localizedValue(i, 'tag') || 'ℹ️';
    const title = localizedValue(i, 'title');
    const desc = localizedValue(i, 'description');
    const padIndex = String(idx + 1).padStart(2, '0');
    return `<article class="ic ic-uiverse-card rv" data-id="${esc(i.id)}" data-index="${idx}" tabindex="0" role="button" aria-label="Ver detalles de ${esc(title)}"
      style="--bg: ${p.bg}; --glow-color: ${p.glow}; --line-a: ${p.lineA}; --line-b: ${p.lineB}; --line-c: ${p.lineC}; --line-d: ${p.lineD};">
      <div class="content">
        <span class="watermark" aria-hidden="true">${padIndex}</span>
        <div class="ic-header">
          ${img ? `<div class="ic-media"><img src="${esc(img)}" alt="${esc(title)}" loading="lazy"></div>` : `<div class="ic-icon-wrap"><span class="em">${esc(icon)}</span></div>`}
          <span class="ic-tag-pill">${padIndex}</span>
        </div>
        <div class="ic-main">
          <h3>${esc(title)}</h3>
          <p>${esc(desc)}</p>
        </div>
        <div class="ic-action">
          <button type="button" class="ic-cta-link" data-open-info="${esc(i.id)}">Ver información completa <span aria-hidden="true">↗</span></button>
        </div>
        <div class="lines" aria-hidden="true">
          <div class="line"></div>
          <div class="line"></div>
        </div>
      </div>
    </article>`;
  };

  const cardsHtml = list.map((i, idx) => makeCardHtml(i, idx)).join('');
  const dotsHtml = list.map((_, idx) => `<button type="button" class="info-3d-dot${idx === info3dIndex ? ' active' : ''}" data-3d-dot="${idx}" aria-label="Ir a información ${idx + 1}"></button>`).join('');
  root.innerHTML = `
    <div class="info-stage-3d">
      <div class="info-deck-3d">${cardsHtml}</div>
      ${list.length > 1 ? `
        <div class="info-3d-controls">
          <button type="button" class="info-3d-arrow" data-3d-dir="-1" aria-label="Anterior">‹</button>
          <div class="info-3d-dots">${dotsHtml}</div>
          <button type="button" class="info-3d-arrow" data-3d-dir="1" aria-label="Siguiente">›</button>
        </div>
      ` : ''}
      <div class="stage-lines"></div>
    </div>
  `;

  const deck = root.querySelector('.info-deck-3d');
  const cards = [...deck.querySelectorAll('.ic-uiverse-card')];
  const dots = [...root.querySelectorAll('.info-3d-dot')];
  const N = cards.length;

  const updateSlots = (centerIdx) => {
    info3dIndex = (centerIdx + N) % N;
    cards.forEach((card, idx) => {
      let slot = 'hidden';
      if (idx === info3dIndex) slot = 'center';
      else if (idx === (info3dIndex - 1 + N) % N) slot = 'left';
      else if (idx === (info3dIndex + 1) % N) slot = 'right';
      card.dataset.slot = slot;
    });
    dots.forEach((dot, idx) => dot.classList.toggle('active', idx === info3dIndex));
  };

  updateSlots(info3dIndex);

  if (N > 1) {
    root.querySelectorAll('[data-3d-dir]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        updateSlots(info3dIndex + Number(btn.dataset['3dDir']));
      });
    });

    dots.forEach(dot => {
      dot.addEventListener('click', e => {
        e.stopPropagation();
        updateSlots(Number(dot.dataset['3dDot']));
      });
    });

    let isHovered = false;
    deck.addEventListener('mouseenter', () => isHovered = true);
    deck.addEventListener('mouseleave', () => isHovered = false);

    cards.forEach(card => {
      card.addEventListener('click', e => {
        const id = card.dataset.id;
        // Si se hace clic en el botón directo o en la tarjeta que ya está en el centro, abrir modal
        if (e.target.closest('[data-open-info]') || e.target.closest('.ic-cta-link') || card.dataset.slot === 'center') {
          e.preventDefault();
          e.stopPropagation();
          open(id);
          return;
        }
        // Si es tarjeta lateral, traerla al centro
        if (card.dataset.slot === 'left') {
          e.preventDefault();
          e.stopPropagation();
          updateSlots(info3dIndex - 1);
        } else if (card.dataset.slot === 'right') {
          e.preventDefault();
          e.stopPropagation();
          updateSlots(info3dIndex + 1);
        }
      });
    });

    info3dTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && $('#modal')?.hidden !== false && !isHovered) {
        updateSlots(info3dIndex + 1);
      }
    }, 5000);
  } else {
    cards.forEach(card => {
      card.addEventListener('click', () => open(card.dataset.id));
    });
  }
  observe();
}

function renderEventCarousel(events) {
  if (eventCarouselTimer) { clearInterval(eventCarouselTimer); eventCarouselTimer = null; }
  const root = $('#eventosRow');
  if (!root) return;
  if (!events.length) {
    root.innerHTML = '<p class="empty">Pronto vamos a sumar contenido acá.</p>';
    return;
  }
  const slidesHtml = events.map((item, index) => {
    const video = safe(localizedValue(item, 'video'));
    const image = safe(localizedValue(item, 'image'));
    const first = galleryItems(item)[0];
    const src = video || image || safe(first?.url);
    const isVideo = video ? true : image ? false : first?.type === 'video' || isVid(src);
    const visual = src
      ? (isVideo ? `<video src="${esc(src)}" muted loop playsinline preload="metadata"></video>` : `<img src="${esc(src)}" alt="${esc(localizedValue(item, 'title'))}" loading="lazy">`)
      : media(item);
    const date = fmt(item.date);
    const linkedForm = item.formId ? (DATA.formularios || []).find(f => f.id === item.formId) : null;
    const actionsHtml = `<div class="event-banner-actions"><span class="event-banner-cta">Ver información completa <span aria-hidden="true">↗</span></span>${linkedForm ? `<button type="button" class="event-banner-form-cta" data-open-form="${esc(linkedForm.id)}" aria-label="Inscribirme al formulario">📝 Inscribirme aquí <span aria-hidden="true">↗</span></button>` : ''}</div>`;
    return `<article class="event-banner${index === 0 ? ' active' : ''}" data-id="${esc(item.id)}" tabindex="0" role="button" aria-label="Ver información de ${esc(localizedValue(item, 'title'))}" aria-hidden="${index !== 0}">
      <div class="event-banner-copy"><span class="event-banner-kicker">${date ? `Agenda · ${esc(date)}` : 'Agenda turística'}</span><h3>${esc(localizedValue(item, 'title'))}</h3><p>${esc(localizedValue(item, 'description'))}</p>${actionsHtml}</div>
      <div class="event-banner-media">${visual}<span class="event-banner-shade"></span></div>
    </article>`;
  }).join('');
  const controls = events.length > 1 ? `<div class="event-carousel-controls" aria-label="Controles de eventos">
    <button type="button" class="event-carousel-arrow" data-event-dir="-1" aria-label="Evento anterior">‹</button>
    <div class="event-carousel-dots">${events.map((_, i) => `<button type="button" class="event-carousel-dot${i === 0 ? ' active' : ''}" data-event-index="${i}" aria-label="Mostrar evento ${i + 1}" aria-pressed="${i === 0}"></button>`).join('')}</div>
    <button type="button" class="event-carousel-arrow" data-event-dir="1" aria-label="Evento siguiente">›</button>
  </div>` : '';
  root.innerHTML = `<div class="event-carousel-stage">${slidesHtml}</div>${controls}`;
  const slides = [...root.querySelectorAll('.event-banner')];
  const dots = [...root.querySelectorAll('.event-carousel-dot')];
  let current = 0;
  const getEventDuration = idx => {
    const item = events[idx];
    const dur = Number(item?.duration);
    if (dur && dur >= 3) return dur * 1000;
    return 10000; // 10s por defecto
  };
  const armEvent = () => {
    clearTimeout(eventCarouselTimer);
    if (events.length < 2) return;
    const dur = getEventDuration(current);
    eventCarouselTimer = setTimeout(() => {
      if (document.visibilityState === 'visible' && $('#modal')?.hidden !== false) {
        show(current + 1);
      } else {
        armEvent();
      }
    }, dur);
  };
  const show = next => {
    current = (next + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      const isActive = i === current;
      slide.classList.toggle('active', isActive);
      slide.setAttribute('aria-hidden', String(!isActive));
      slide.tabIndex = isActive ? 0 : -1;
      const video = slide.querySelector('video');
      if (video) {
        if (isActive) {
          video.loop = true; // si dura menos, bucle
          video.currentTime = 0;
          video.play().catch(() => { });
        } else {
          video.pause();
        }
      }
    });
    dots.forEach((dot, i) => { dot.classList.toggle('active', i === current); dot.setAttribute('aria-pressed', String(i === current)); });
    armEvent();
  };
  show(0);
  if (events.length < 2) return;
  root.querySelectorAll('[data-event-dir]').forEach(button => button.addEventListener('click', () => show(current + Number(button.dataset.eventDir))));
  dots.forEach(dot => dot.addEventListener('click', () => show(Number(dot.dataset.eventIndex))));
  armEvent();
}
function slider(bn) {
  const sl = $$('.slide'), dots = $$('#dots button');
  let i = 0, t;

  const getSlideDuration = idx => {
    const item = Array.isArray(bn) ? bn[idx] : null;
    const dur = Number(item?.duration || sl[idx]?.dataset?.duration);
    if (dur && dur >= 3) return dur * 1000;
    return 15000; // 15 segundos por defecto
  };

  const sendYt = (slideEl, command) => {
    const ifr = slideEl?.querySelector('iframe');
    if (ifr) {
      try {
        ifr.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: command, args: [] }), '*');
      } catch { }
    }
  };

  const go = n => {
    sl[i].classList.remove('on');
    dots[i]?.classList.remove('on');
    sl[i].querySelector('video')?.pause();

    i = (n + sl.length) % sl.length;
    sl[i].classList.add('on');
    dots[i]?.classList.add('on');

    const v = sl[i].querySelector('video');
    if (v) {
      v.loop = true; // si el video es menor al tiempo fijado, recomienza en bucle
      v.currentTime = 0;
      v.play().catch(() => { });
    }
    arm();
  };

  const arm = () => {
    clearTimeout(t);
    if (sl.length < 2) return;
    const dur = getSlideDuration(i);
    t = setTimeout(() => {
      if (document.visibilityState === 'visible' && $('#modal')?.hidden !== false) {
        go(i + 1);
      } else {
        arm();
      }
    }, dur);
  };

  const v0 = sl[0]?.querySelector('video');
  if (v0) {
    v0.loop = true;
    v0.setAttribute('loop', '');
    v0.play().catch(() => { });
    v0.onended = () => {
      v0.currentTime = 0;
      v0.play().catch(() => { });
    };
  }
  arm();
  dots.forEach((d, n) => d.onclick = () => go(n));
}
// Modal
function renderFormFields(form) {
  const questions = Array.isArray(form?.questions) ? form.questions : [];
  if (!questions.length) return '<div class="gf-card gf-question-card"><p class="empty">No hay preguntas configuradas para este formulario.</p></div>';
  return questions.map((q, index) => {
    const label = q.label || `Pregunta ${index + 1}`;
    const required = q.required ? 'required' : '';
    const name = `q_${index}`;
    const reqMark = q.required ? '<span class="gf-req">*</span>' : '';
    const options = Array.isArray(q.options) && q.options.length ? q.options : ['Opción 1', 'Opción 2'];

    let answerHtml = '';
    if (q.type === 'textarea') {
      answerHtml = `<textarea class="gf-input gf-textarea" name="${name}" ${required} placeholder="Tu respuesta"></textarea>`;
    } else if (q.type === 'radio') {
      answerHtml = `<div class="gf-options-group">${options.map(opt => `
        <label class="gf-radio-row">
          <input type="radio" name="${name}" value="${esc(opt)}" ${required}>
          <span>${esc(opt)}</span>
        </label>
      `).join('')}</div>`;
    } else if (q.type === 'checkbox') {
      answerHtml = `<div class="gf-options-group">${options.map(opt => `
        <label class="gf-check-row">
          <input type="checkbox" name="${name}[]" value="${esc(opt)}">
          <span>${esc(opt)}</span>
        </label>
      `).join('')}</div>`;
    } else if (q.type === 'select') {
      answerHtml = `<div class="gf-select-wrap"><select class="gf-input gf-select" name="${name}" ${required}><option value="">Elegir una opción</option>${options.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}</select></div>`;
    } else {
      const inputType = ['number', 'email', 'tel'].includes(q.type) ? q.type : 'text';
      answerHtml = `<input class="gf-input" type="${inputType}" name="${name}" ${required} placeholder="Tu respuesta">`;
    }

    return `
      <div class="gf-card gf-question-card">
        <div class="gf-q-title">${esc(label)} ${reqMark}</div>
        <div class="gf-q-answer">${answerHtml}</div>
      </div>
    `;
  }).join('');
}
let modalTimer = null;
function open(id) {
  if (modalTimer) { clearInterval(modalTimer); modalTimer = null; }
  const it = ITEMS[id]; if (!it) return;
  let items = cardMediaItems(it);
  const ytRaw = it.youtube || (getYouTubeId(it.video) ? it.video : '');
  const yIdModal = getYouTubeId(ytRaw);
  if (yIdModal) {
    items = [{ type: 'youtube', url: ytRaw, yId: yIdModal }, ...items.filter(item => item.url !== ytRaw)];
  }
  const mediaHtml = items.length ? items.map((item, idx) => {
    if (item.type === 'youtube' || item.yId) {
      const ytId = item.yId || getYouTubeId(item.url);
      const content = `<iframe src="https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen style="width:100%;height:380px;border-radius:12px;display:block"></iframe>`;
      return `<div class="m-slide${idx === 0 ? ' active' : ''}">${content}</div>`;
    }
    const u = item.url;
    const content = item.type === 'video' || isVid(u) ? `<video src="${esc(u)}" controls autoplay loop muted playsinline></video>` : `<img src="${esc(u)}" alt="">`;
    return `<div class="m-slide${idx === 0 ? ' active' : ''}">${content}</div>`;
  }).join('') : '';
  const meta = [it.tag && it.col !== 'info' ? it.tag : '', fmt(it.date), it.place, it.extra].filter(Boolean).map(esc).join(' · ');
  const form = parseFormConfig(it);
  const formState = getFormState(it);
  const googleFormUrl = it.googleFormUrl || (form?.googleFormUrl);
  let formHtml = '';
  if (googleFormUrl) {
    let embedSrc = googleFormUrl.trim();
    if (!embedSrc.includes('embedded=true')) {
      embedSrc += (embedSrc.includes('?') ? '&' : '?') + 'embedded=true';
    }
    formHtml = `<div class="gf-embed-wrap"><iframe src="${esc(embedSrc)}" width="100%" height="650" frameborder="0" marginheight="0" marginwidth="0">Cargando formulario...</iframe></div>`;
  } else if (form) {
    if (formState.open) {
      formHtml = `
        <div class="gf-form-wrap">
          <div class="gf-card gf-header-card">
            <h2 class="gf-form-title">${esc(it.title)}</h2>
            ${it.description ? `<p class="gf-form-desc">${esc(it.description)}</p>` : ''}
            <div class="gf-required-legend"><span class="gf-req">*</span> Indica que la pregunta es obligatoria</div>
          </div>
          <form class="gf-form-body inscription-form" data-form-id="${esc(it.id)}">
            ${renderFormFields(form)}
            <div class="gf-actions">
              <button type="submit" class="gf-submit-btn">Enviar</button>
              <button type="reset" class="gf-clear-btn">Borrar formulario</button>
            </div>
          </form>
        </div>
      `;
    } else {
      formHtml = `
        <div class="gf-card gf-header-card" style="border-top-color:#c0392b;margin-top:16px">
          <h2 class="gf-form-title">${esc(it.title)}</h2>
          <div class="form-closed" style="margin-top:10px">${esc(form.closedText || formState.reason || 'Este formulario ya no está disponible para responder.')}</div>
        </div>
      `;
    }
  }

  const linkedForm = it.formId ? (DATA.formularios || []).find(f => f.id === it.formId) : null;
  const linkedFormHtml = linkedForm ? `
    <div class="event-form-link-card">
      <div class="event-form-link-header">
        <span class="event-form-link-badge">📝 Inscripción disponible</span>
        <h4>${esc(linkedForm.title)}</h4>
        ${linkedForm.description ? `<p>${esc(linkedForm.description)}</p>` : ''}
        ${linkedForm.maxParticipants ? `<div class="event-form-link-quota">Cupo máximo disponible: <b>${esc(linkedForm.maxParticipants)} inscriptos</b></div>` : ''}
      </div>
      <button type="button" class="event-form-link-btn" data-open-form="${esc(linkedForm.id)}">
        Completar formulario de inscripción <span aria-hidden="true">↗</span>
      </button>
    </div>
  ` : '';

  const routeSectionHtml = renderVisitaRouteSection(it);
  const isFormItem = !!(form || googleFormUrl);
  const textHtml = isFormItem
    ? `${meta ? `<div class="meta" style="margin-bottom:8px">${meta}</div>` : ''}${safe(it.link) ? `<a class="link" href="${esc(it.link)}" target="_blank" rel="noopener" style="margin-bottom:12px;display:inline-block">Más información</a>` : ''}${formHtml}`
    : `<div class="meta">${meta}</div><h3>${esc(it.title)}</h3><p>${esc(it.description)}</p>${safe(it.link) ? `<a class="link" href="${esc(it.link)}" target="_blank" rel="noopener">Más información</a>` : ''}${linkedFormHtml}${routeSectionHtml}${formHtml}`;

  $('#mBody').innerHTML = `<div class="m-media"><div class="m-media-inner">${mediaHtml}</div>${items.length > 1 ? '<button class="m-arrow m-prev" type="button" aria-label="Anterior">‹</button><button class="m-arrow m-next" type="button" aria-label="Siguiente">›</button><div class="m-dots">' + items.map((_, idx) => `<span class="m-dot${idx === 0 ? ' active' : ''}"></span>`).join('') + '</div>' : ''}</div><div class="m-txt">${textHtml}</div>`;

  const rBox = $('#mBody').querySelector('#visitaRouteBox');
  if (rBox) {
    const frame = rBox.querySelector('#visitaMapFrame');
    const tabs = rBox.querySelectorAll('.map-view-tab');
    const setMapSrc = (src, activeBtn) => {
      if (frame && src) frame.src = src;
      tabs.forEach(t => t.classList.toggle('active', t === activeBtn));
    };

    tabs.forEach(tab => {
      tab.onclick = () => setMapSrc(tab.dataset.mapSrc, tab);
    });

    rBox.querySelectorAll('[data-focus-map]').forEach(btn => {
      btn.onclick = () => {
        const src = btn.dataset.focusMap;
        const matchingTab = [...tabs].find(t => t.dataset.mapSrc === src);
        setMapSrc(src, matchingTab);
        frame?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      };
    });

    const expandBtn = rBox.querySelector('.visita-expand-route');
    if (expandBtn) {
      expandBtn.onclick = () => {
        const src = frame?.src || expandBtn.dataset.routeSrc;
        const mapModal = $('#mapModal');
        const mapFrame = $('#mapModalFrame');
        if (mapModal && mapFrame && src) {
          mapFrame.src = src;
          mapModal.hidden = false;
        }
      };
    }
  }

  const formEl = $('#mBody').querySelector('.inscription-form');
  formEl?.addEventListener('submit', async e => {
    e.preventDefault();
    const submitBtn = formEl.querySelector('.gf-submit-btn');
    const formData = new FormData(formEl);
    const data = {};
    for (const [k, v] of formData.entries()) {
      const cleanK = k.replace(/\[\]$/, '');
      if (k.endsWith('[]')) {
        data[cleanK] = data[cleanK] ? [...data[cleanK], v] : [v];
      } else {
        data[cleanK] = v;
      }
    }
    const missingCheckGroup = (form?.questions || []).findIndex((question, index) => question.required && question.type === 'checkbox' && !formData.getAll(`q_${index}[]`).length);
    if (missingCheckGroup >= 0) {
      alert(`Completá la pregunta obligatoria: ${(form.questions[missingCheckGroup].label || `Pregunta ${missingCheckGroup + 1}`)}.`);
      formEl.querySelector(`input[name="q_${missingCheckGroup}[]"]`)?.focus();
      return;
    }
    const payload = {
      ...data,
      submittedAt: new Date().toISOString(),
      submissionId: window.crypto?.randomUUID?.() || `s-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      questionSnapshot: (form?.questions || []).map((question, index) => ({ id: question.id || `legacy-${index}`, label: question.label || `Pregunta ${index + 1}`, type: question.type || 'text', options: question.options || [] }))
    };

    // Guardar en el servidor
    let savedOffline = false;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Enviando...'; }
    try {
      const res = await fetch(`/api/forms/${it.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'No se pudo registrar la respuesta.');
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Enviar'; }
        return;
      }
    } catch (err) {
      console.warn('Modo offline/local:', err);
      const responses = getStoredFormResponses();
      const current = Array.isArray(responses[it.id]) ? responses[it.id] : [];
      try {
        responses[it.id] = [...current, payload];
        localStorage.setItem('turismoFormResponses', JSON.stringify(responses));
        savedOffline = true;
      } catch {
        alert('No se pudo guardar la respuesta en este dispositivo. Copiá tus respuestas e intentá nuevamente cuando vuelva la conexión.');
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Enviar'; }
        return;
      }
    }

    const container = formEl.closest('.gf-form-wrap') || formEl;
    container.innerHTML = `
      <div class="gf-card gf-success-card">
        <div class="gf-success-icon">✓</div>
        <h3>Se registró tu respuesta.</h3>
        <p>${savedOffline ? 'La respuesta quedó guardada en este dispositivo y se sincronizará cuando vuelva la conexión.' : '¡Gracias por completar el formulario de Turismo Concepción!'}</p>
        <button type="button" class="gf-resubmit-btn" id="gfResubmit">Enviar otra respuesta</button>
      </div>
    `;
    $('#gfResubmit')?.addEventListener('click', () => open(it.id));
  });
  if (formEl && !googleFormUrl) {
    fetch(`/api/forms/${encodeURIComponent(it.id)}/status`).then(response => response.ok ? response.json() : null).then(status => {
      if (!status || status.open || !formEl.isConnected || $('#modal').dataset.itemId !== String(it.id)) return;
      const wrap = formEl.closest('.gf-form-wrap');
      if (wrap) wrap.innerHTML = `<div class="gf-card gf-header-card" style="border-top-color:#c0392b"><h2 class="gf-form-title">${esc(it.title)}</h2><div class="form-closed" style="margin-top:10px">${esc(status.reason || form.closedText || 'Este formulario ya no está disponible para responder.')}</div></div>`;
    }).catch(() => { });
  }

  const slides = [...$('#mBody').querySelectorAll('.m-slide')];
  const dots = [...$('#mBody').querySelectorAll('.m-dot')];
  let current = 0;
  const updateSlide = n => {
    current = (n + slides.length) % slides.length;
    slides.forEach((slide, idx) => slide.classList.toggle('active', idx === current));
    dots.forEach((dot, idx) => dot.classList.toggle('active', idx === current));
  };
  $('#mBody').querySelector('.m-prev')?.addEventListener('click', () => updateSlide(current - 1));
  $('#mBody').querySelector('.m-next')?.addEventListener('click', () => updateSlide(current + 1));
  dots.forEach((dot, idx) => dot.addEventListener('click', () => updateSlide(idx)));
  if (slides.length > 1) {
    modalTimer = setInterval(() => updateSlide(current + 1), 5000);
  }
  $('#modal').dataset.itemId = String(id); $('#modal').hidden = false; document.body.style.overflow = 'hidden';
  const mBox = $('#modal .m-box');
  if (mBox) { mBox.classList.remove('m-box-wide'); mBox.scrollTop = 0; }
}
const close = () => {
  if (modalTimer) { clearInterval(modalTimer); modalTimer = null; }
  $$('iframe', $('#mBody')).forEach(f => { try { f.src = ''; } catch { } });
  // Pausar videos antes de destruir el DOM para evitar audio residual
  $$('video', $('#mBody')).forEach(v => { try { v.pause(); } catch { } });
  $('#modal .m-box')?.classList.remove('m-box-wide');
  $('#modal').hidden = true; delete $('#modal').dataset.itemId; $('#mBody').innerHTML = ''; document.body.style.overflow = '';
};
let backdropDownTarget = null;
document.addEventListener('mousedown', e => { backdropDownTarget = e.target; });
document.addEventListener('click', e => {
  const downTarget = backdropDownTarget;
  backdropDownTarget = null;
  if (e.target.closest('.m-x') || (e.target.id === 'modal' && downTarget?.id === 'modal')) { close(); return; }
  const openInfoBtn = e.target.closest('[data-open-info]');
  if (openInfoBtn) {
    e.preventDefault();
    e.stopPropagation();
    open(openInfoBtn.dataset.openInfo);
    return;
  }
  const openFormBtn = e.target.closest('[data-open-form]');
  if (openFormBtn) {
    e.preventDefault();
    e.stopPropagation();
    open(openFormBtn.dataset.openForm);
    return;
  }
  const openRouteBtn = e.target.closest('[data-open-route]');
  if (openRouteBtn) {
    e.preventDefault();
    e.stopPropagation();
    open(openRouteBtn.dataset.openRoute);
    return;
  }
  const viewAllBtn = e.target.closest('[data-view-all]');
  if (viewAllBtn) {
    e.preventDefault();
    openViewAllModal(viewAllBtn.dataset.viewAll);
    return;
  }
  const viewAllCard = e.target.closest('.view-all-grid [data-id]');
  if (viewAllCard && !e.target.closest('a')) {
    open(viewAllCard.dataset.id);
    return;
  }
  if (e.target.closest('#modal')) return;
  const c = e.target.closest('[data-id]');
  if (c && !e.target.closest('a')) {
    // No abrir modal si es tarjeta 3D lateral (el click lo maneja el listener del deck)
    const slot = c.dataset.slot;
    if (slot && slot !== 'center') return;
    open(c.dataset.id);
  }
  const a = e.target.closest('.arrows button'); if (a) { const r = $('#' + a.dataset.t); stepLoopRow(r, +a.dataset.d); }
  if (e.target.closest('#menu a') || e.target.closest('#menuBackdrop')) setMobileMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const mapM = $('#mapModal');
    if (mapM && !mapM.hidden) { mapM.hidden = true; return; }
    close();
    setMobileMenu(false);
  }
  if (e.key === 'Enter' && e.target.dataset?.id) open(e.target.dataset.id);
});
function setMobileMenu(open) {
  const m = $('#menu'), n = $('#nav'), bd = $('#menuBackdrop');
  const isOpen = typeof open === 'boolean' ? open : !m?.classList.contains('open');
  m?.classList.toggle('open', isOpen);
  n?.classList.toggle('menu-open', isOpen);
  bd?.classList.toggle('open', isOpen);
  document.body.style.overflow = isOpen ? 'hidden' : '';
}
$('#burger').onclick = () => setMobileMenu();
// Efectos de scroll / puntero
function observe() {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  $$('.rv:not(.in)').forEach((el, i) => { el.style.setProperty('--d', (i % 4) * .09 + 's'); io.observe(el); });
}
document.addEventListener('mousemove', e => { const c = e.target.closest?.('.card'); if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', e.clientX - r.left + 'px'); c.style.setProperty('--my', e.clientY - r.top + 'px'); } });
const secs = ['inicio', 'eventos', 'noticias', 'info', 'visitas', 'alojamientos', 'gastronomia', 'corredores', 'parques', 'historia', 'nosotros'];
let tick = false;
function onScroll() {
  const y = scrollY, h = document.documentElement.scrollHeight - innerHeight;
  $('#progress').style.width = (y / h * 100) + '%'; const on = y > 60; $('#nav').classList.toggle('on', on);
  $('#muniLogo').src = on ? '/img/muni-negro.png' : '/img/muni-blanco.png';
  if (y < innerHeight) { $$('.slide video,.slide img').forEach(v => v.style.transform = `translateY(${y * .18}px)`); $('.hero-in').style.transform = `translateY(${y * .25}px)`; $('.hero-in').style.opacity = 1 - y / (innerHeight * .9); }
  let cur = 'inicio'; secs.forEach(id => { const el = $('#' + id); if (el && el.getBoundingClientRect().top < innerHeight * .4) cur = id; });
  $$('#menu a').forEach(a => a.classList.toggle('act', a.getAttribute('href') === '#' + cur));
  $('#backToTop')?.classList.toggle('show', y > 420);
  tick = false;
}
$('#backToTop')?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(onScroll); } }, { passive: true });
function applyLanguage(lang) {
  const t = LANGS[lang] || LANGS.es;
  document.documentElement.lang = lang;
  const navLinks = $$('#menu a');
  navLinks.forEach((a, i) => { a.textContent = t.nav[i] || a.textContent; });
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    if (t.section[key]) el.textContent = t.section[key];
  });
  const mapToggle = $('#mapToggle');
  if (mapToggle) mapToggle.textContent = t.mapExpand || 'Ampliar';
  const mapTitle = $('#mapTitle');
  if (mapTitle) mapTitle.textContent = t.mapTitle || 'Oficina de turismo';
  if (DATA?.settings) {
    const heroTitle = localizedSetting('heroTitle', DATA.settings.heroTitle || '');
    const heroWords = (heroTitle || '').split(' ');
    const heroEl = $('#heroTitle');
    if (heroEl) heroEl.innerHTML = heroWords.map((w, i) => `<span class="w"><span style="--i:${i}">${esc(w)}</span></span>`).join(' ');
    $('#heroSub').textContent = localizedSetting('heroSubtitle', DATA.settings.heroSubtitle || '');
    $('#heroBtn').textContent = localizedSetting('heroBtnText', LANGS[lang]?.heroButton || 'Descubrí qué hacer');
    $('#bandTitle').textContent = localizedSetting('bgTitle', DATA.settings.bgTitle || '');
    $('#bandText').textContent = localizedSetting('bgText', DATA.settings.bgText || '');
    $('#aboutTitle').textContent = localizedSetting('aboutTitle', DATA.settings.aboutTitle || 'Quiénes somos');
    const aboutText = localizedSetting('aboutText', DATA.settings.aboutText || '');
    $('#aboutText').innerHTML = (aboutText || '').split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join('');
  }
}

$('#langSelect')?.addEventListener('change', e => {
  currentLang = e.target.value;
  applyLanguage(currentLang);
});

$('#yr').textContent = new Date().getFullYear();
fetch('/api/content').then(r => r.json()).then(d => { DATA = d; render(); onScroll(); }).catch(() => { $('#heroTitle').textContent = 'Turismo Concepción'; });
async function syncOfflineFormResponses() {
  try {
    const raw = localStorage.getItem('turismoFormResponses');
    if (!raw) return;
    const all = JSON.parse(raw);
    for (const [formId, items] of Object.entries(all)) {
      if (Array.isArray(items) && items.length) {
        const normalized = items.map((item, index) => item.submissionId ? item : { ...item, submissionId: `offline-${formId}-${item.submittedAt || 'unknown'}-${index}` });
        all[formId] = normalized; localStorage.setItem('turismoFormResponses', JSON.stringify(all));
        const response = await fetch(`/api/forms/${formId}/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: normalized })
        });
        if (!response.ok) continue;
        const result = await response.json().catch(() => ({}));
        const synced = new Set(result.resolvedIds || []);
        if (!synced.size) continue;
        all[formId] = normalized.filter(item => !synced.has(item.submissionId));
        if (!all[formId].length) delete all[formId];
        localStorage.setItem('turismoFormResponses', JSON.stringify(all));
      }
    }
  } catch { }
}
syncOfflineFormResponses();

window.addEventListener('message', e => {
  try {
    const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
    if (d && (d.info === 1 || (d.event === 'onStateChange' && d.info === 1))) {
      const iframes = document.querySelectorAll('.yt-mount-wrap iframe, .slide iframe, .parques-banner-slide iframe');
      let matched = false;
      iframes.forEach(ifr => {
        if (ifr.contentWindow === e.source) {
          matched = true;
          setTimeout(() => ifr.classList.add('yt-ready'), 3200);
        }
      });
      if (!matched) {
        setTimeout(() => {
          iframes.forEach(ifr => ifr.classList.add('yt-ready'));
        }, 3200);
      }
    }
  } catch {}
});
