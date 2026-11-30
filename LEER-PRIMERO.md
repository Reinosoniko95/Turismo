# Turismo Concepción – Sitio web + panel de administración

## Requisitos
Node.js 18 o superior (https://nodejs.org). Las dependencias ya vienen incluidas (carpeta node_modules).

## Iniciar
    node server.js            (o doble clic en iniciar.bat en Windows)
- Sitio público:  http://localhost:3000
- Panel oculto:   http://localhost:3000/login   (no hay ningún enlace público hacia él)
- Acceso inicial: usuario `admin` / clave `Admin123`  → cambiala en Panel > Seguridad.

## Qué se administra desde el panel
Banners de portada (videos en bucle), Qué hacer, Eventos, Novedades, Información relevante,
Visitas guiadas, Alojamientos, Corredores turísticos y Ajustes (portada, franja de video de fondo
en bucle, Quiénes somos, contacto, mapa). Los videos/imágenes se suben desde el propio panel.
También se administra la **Cámara en Vivo**: activar/desactivar el botón rojo "EN VIVO", enlace de
transmisión (YouTube Live u otro stream), título y descripción. Se configura en Ajustes del sitio > Cámara en vivo.

## Datos
- Contenido: data/db.json  · Archivos subidos: uploads/  · Credenciales: data/auth.json
- Hacé copia de seguridad de esas carpetas.

## Publicar en un servidor
Subí la carpeta, ejecutá `node server.js` (puerto con variable PORT) y usá un proxy con HTTPS
(Nginx/Caddy) y PM2 para mantenerlo activo. Con HTTPS, agregá el atributo `Secure` a la cookie en server.js.

## Imágenes/videos del Instagram
Instagram no permite descarga automática. Descargá del perfil oficial los videos/fotos que quieras
(con permiso de la Dirección de Turismo) y subilos desde el panel.
