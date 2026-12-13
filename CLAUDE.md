# Dashboard personal — notas para Claude

App personal de Marc (no programador, habla español). Se usa sobre todo en el iPhone,
instalada desde Safari en la pantalla de inicio (web app / PWA).

## Qué hace (v1)
- **Inicio**: diario. Marc escribe a mano en un cuaderno y aquí apunta una frase del día.
  Racha de días (14 cuadritos), recuerdos de hace una semana y hace un mes, y una línea con el patrimonio.
- **Inversiones**: sus ETF (ticker + participaciones + coste opcional). Precio desde `precios.json`.
- **Dinero**: patrimonio total, reparto, cuentas y efectivo (saldo a mano, aviso si >7 días sin actualizar).
- **Metas**: metas del año con progreso (llevas / objetivo / unidad).
- **Ajustes** (rueda en Inicio): exportar/importar copia de seguridad en JSON.

## Tecnología
- HTML + CSS + JavaScript sin librerías ni compilación: `index.html`, `estilos.css`, `app.js`.
- Datos solo en el iPhone (`localStorage`, clave `dashboard.v1`). Nada personal sale del teléfono.
- `sw.js` guarda la app para uso sin conexión. **Subir `VERSION` en sw.js en cada cambio.**
- Precios: `.github/workflows/precios.yml` ejecuta `scripts/precios.py` cada mañana (L-S 6:15 UTC),
  que lee `tickers.txt`, consulta Yahoo (API chart, sin dependencias) y guarda `precios.json`.
  Yahoo bloquea llamadas desde el navegador, por eso se hace en GitHub.
- Publicado con GitHub Pages (repositorio público: solo contiene código, tickers y precios, nunca importes).
- Fuentes guardadas en `fuentes/` (Geist, Geist Mono, Instrument Serif).

## Estilo (decidido con Marc, respetarlo)
- Fondo azul marino #0A1426, acento arena apagado #D4BF94 (nada de lima: "esto es algo serio"),
  bancos azul acero #6F8BBF, bajadas coral suave #E39A86.
- Sin emojis en la interfaz. Nada de look genérico "de IA" (tarjetas con sombra, degradados).
  Líneas finas en vez de tarjetas. El texto nunca encima de barras o gráficos.
- Cifras en Geist Mono; frases del diario y la fecha en Instrument Serif.
- Animaciones tipo Apple: curva cubic-bezier(.32,.72,0,1), entradas escalonadas con desenfoque,
  botones que se hunden al pulsar, cifras que cuentan, hojas inferiores. Respetar "reducir movimiento".

## Pendiente / ideas (v2)
- Salud (probar un Atajo de iPhone que exporte datos de Salud).
- Gráfico de evolución del patrimonio (ya se guarda `historial` diario).
- "Hace un año" en el diario cuando haya datos.
