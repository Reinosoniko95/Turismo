// Contenido inicial de ejemplo. Todo se edita desde el panel (/login).
const I = (id, o) => ({ id, ...o });
module.exports = {
  settings: {
    heroTitle: 'Concepción, la Perla del Sur',
    heroSubtitle: 'Yungas, historia, motores y gente cálida al sur de Tucumán.',
    heroBtnText: 'Descubrí qué hacer', bgVideo: '', bgTitle: 'Vení a vivir Concepción', bgText: 'Naturaleza, cultura y tradiciones a un paso.',
    aboutTitle: 'Quiénes somos',
    aboutText: 'Somos la Dirección de Turismo de la Municipalidad de Concepción, Tucumán. Trabajamos para que cada visitante encuentre acá una experiencia propia: naturaleza de Yungas, patrimonio, historia y una agenda cultural durante todo el año.\n\nNuestra oficina de informes te espera en Plaza Mitre para ayudarte a armar tu recorrido.',
    aboutImage: '',
    directorName: 'Lic. Gerardo Cruz',
    directorTitle: 'Director de Turismo Municipal de Concepción',
    directorBio: 'Soy el Lic. Gerardo Cruz, Director de Turismo de Concepción y coordinador del Complejo Samay Cochuna. Licenciado en Gestión Ambiental y Ecología y docente universitario, lidero las acciones orientadas al desarrollo turístico sustentable de nuestra ciudad, impulsando la preservación del patrimonio natural, histórico y cultural, y posicionando a la Perla del Sur como un destino destacado de la región.',
    directorImage: '',
    address: 'Plaza Mitre, Concepción, Tucumán', phone: '3865-860000', email: '', whatsapp: '',
    hours: 'Consultá días y horarios de atención', instagram: 'https://www.instagram.com/turismoconcepcion.tuc/', facebook: '', web: 'https://concepcion.gob.ar/turismo', mapUrl: ''
  },
  banners: [], 
  atractivos: [
    I('a1', { title: 'Samay Cochuna', tag: 'Naturaleza', place: 'Concepción', description: 'Espacio natural para disfrutar al aire libre, descansar y reconectar con el paisaje. Editá este texto desde el panel con la información oficial.' }),
    I('a2', { title: 'Parque Nacional Los Alisos', tag: 'Áreas protegidas', place: 'Departamento Chicligasta', description: 'Área protegida de selva de Yungas, ideal para el trekking, la observación de flora y fauna y el contacto con la montaña tucumana.' }),
    I('a3', { title: 'Museo Nasif Estéfano', tag: 'Museos', place: 'Concepción', description: 'Un homenaje a la historia del automovilismo y a uno de los grandes pilotos de Concepción, con autos y objetos de colección.' }),
    I('a4', { title: 'Plaza Mitre', tag: 'Patrimonio', place: 'Centro de Concepción', description: 'El corazón de la ciudad y sede de la oficina de informes turísticos. Punto de partida ideal para recorrer Concepción.' })
  ],
  eventos: [
    I('e1', { title: 'Evento de ejemplo: agenda de temporada', date: '', place: 'Concepción', extra: 'Próximamente', description: 'Cargá desde el panel los eventos y fiestas de temporada con fecha, lugar y horario.' })
  ],
  noticias: [
    I('n1', { title: 'Bienvenidos a la nueva web de Turismo Concepción', date: new Date().toISOString().slice(0, 10), description: 'Desde acá vas a poder conocer atractivos, eventos, alojamientos y propuestas de la ciudad. Esta nota es un ejemplo: editala o borrala desde el panel.' })
  ],
  formularios: [],
  info: [
    I('i1', { title: 'Oficina de informes', tag: 'ℹ️', description: 'Plaza Mitre. Tel. 3865-860000. Mapas, folletos y recomendaciones para tu visita.' }),
    I('i2', { title: 'Cómo llegar', tag: '🧭', description: 'Concepción está en el sur de Tucumán, sobre la Ruta Nacional 38. Completá desde el panel distancias y tiempos desde San Miguel de Tucumán.' }),
    I('i3', { title: 'Emergencias', tag: '🚑', description: 'Agregá acá teléfonos útiles: hospital, policía, bomberos y defensa civil.' }),
    I('i4', { title: 'Mejor época para visitar', tag: '🌿', description: 'Contá cuándo conviene venir y qué llevar según la estación.' })
  ],
  visitas: [
    I('v1', { title: 'Circuito histórico y cultural', place: 'Punto de encuentro: Plaza Mitre', extra: 'Consultar días y horarios', description: 'Recorrido a pie por el casco histórico, sus plazas, edificios y monumentos, con guía de la Dirección de Turismo.' }),
    I('v2', { title: 'Excursión a la Yunga', place: 'Consultar punto de salida', extra: 'Reserva previa', description: 'Salida de naturaleza por senderos de montaña. Incluye guía y recomendaciones de equipamiento.' })
  ],
  alojamientos: [
    I('h1', { title: 'Alojamiento de ejemplo', tag: 'Hotel', place: 'Concepción', extra: 'Tel. a completar', description: 'Cargá hoteles, cabañas, hospedajes y campings con teléfono, ubicación y fotos.' })
  ],
  gastronomia: [
    I('g1', { title: 'Cocina local', tag: 'Sabores', place: 'Concepción', extra: 'Tradición y calidez', description: 'Cargá restaurantes, confiterías, dulces regionales y parrillas típicas con su información y fotos.' })
  ],
  corredores: [
    I('c1', { title: 'Corredor de las Yungas', extra: 'Naturaleza · Trekking', description: 'Ruta hacia la montaña con paisajes de selva, ríos y miradores.' }),
    I('c2', { title: 'Corredor histórico', extra: 'Patrimonio · Cultura', description: 'Recorrido por los sitios históricos y culturales de la ciudad.' }),
    I('c3', { title: 'Corredor del motor', extra: 'Museos · Automovilismo', description: 'La tierra de grandes pilotos: museo, homenajes y circuitos.' })
  ],
  historia: [
    I('h1', { title: 'Concepción a través del tiempo', description: 'La ciudad se originó en torno a la plaza y la vía del ferrocarril, creciendo con comercio, trabajo y vida comunitaria.', image: '' }),
    I('h2', { title: 'Patrimonio y memoria', description: 'Sus calles, edificios y plazas conservan el pulso de una ciudad que combina tradición, educación y vida cotidiana.', image: '' })
  ]
};
