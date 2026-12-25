# Visión

Ajedrez con guías visuales para aprender a ver el tablero. En vivo: https://kvothesson.com/vision/

Las guías se usan en tres pasos: primero prendidas mientras jugás, después prediciendo en ráfagas, y al final apagadas.

## Qué tiene

- **Partida:** jugás con blancas contra un rival sencillo. Siete capas que se prenden y apagan desde el riel (o con las teclas 1 a 7):
  1. Movilidad: a dónde va la pieza elegida y dónde se pierde.
  2. Control: quién manda en cada casilla.
  3. Colgadas: piezas que se pierden si no se hace nada, con cuánto material está en juego.
  4. Jaques y capturas: todos, tuyos y del rival.
  5. Amenaza: a qué apunta la última jugada del rival y qué dejó en riesgo.
  6. Rayos X: clavadas y enfiladas.
  7. Estructura: peones pasados, débiles y columnas abiertas.
- **Freno:** antes de regalar material la app muestra lo que perderías y pregunta.
- **Ráfaga:** diez posiciones por tanda. El riel elige qué se practica: a dónde va una pieza, quién mira una casilla, qué está colgado, qué podés comer.
- **Registro:** acierto y segundos por tanda, partidas y material regalado. Se guarda en el navegador de cada aparato; COPIAR y TRAER lo pasan de uno a otro. Tres tandas seguidas de 90% marcan la capa como dominada.

## Cómo está hecho

Sin dependencias ni servidor: tres archivos.

- `reglas.js`: reglas completas, cambio de piezas en una casilla (para saber qué está colgado), rayos X, estructura de peones y el rival.
- `vision.js`: la pantalla, todo en un lienzo que se acomoda a escritorio y celular.
- `index.html`

Pruebas: `node pruebas/reglas.cjs` cuenta jugadas contra números conocidos y `node pruebas/partida.cjs` juega partidas enteras.

Atajos por URL para llegar a una pantalla: `?demo=freno | jugada | rafaga | rafaga-ver | fin | registro`, más `?tipo=1..4`, `?fen=`, `?capas=134`, `?semilla=7`.

## Límites

El rival mira tres jugadas y es flojo. Las posiciones de las ráfagas salen de partidas jugadas por la máquina, no de partidas reales. La coronación siempre da dama. No detecta tablas por repetición ni por cincuenta jugadas.

Hecho por Kvothesson.
