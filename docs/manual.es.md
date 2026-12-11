# Manual de juego

Este manual explica cómo jugar **Monopoly Banco Electrónico** usando el teléfono como terminal bancaria. El tablero, las fichas, las casas y las tarjetas son los del juego original. La app reemplaza al lector de tarjetas: lleva el dinero, las propiedades, los alquileres y las deudas.

> Estado: la app está en construcción. Este manual describe el comportamiento previsto. Se actualizará después de la primera partida real.

## Inicio rápido

1. Abra la app y apunte la cámara a la franja de código de cada **tarjeta bancaria** que va a jugar (2 a 4 jugadores).
2. Pulse **Empezar**. Cada jugador recibe **M1.500**.
3. Durante la partida, muestre la tarjeta que corresponda a cada acción (propiedad, banco o evento) y siga las indicaciones de la pantalla.
4. La partida termina cuando un jugador queda en **bancarrota**. La app muestra el ranking final.

---

## 1. Las tarjetas

El juego tiene **49 tarjetas**. Cada una tiene una franja blanca con barras negras que la app lee con la cámara.

| Tipo                    | Cantidad | Para qué sirve                                                     |
| ----------------------- | -------- | ------------------------------------------------------------------ |
| **Tarjeta bancaria**    | 4        | Identifica a cada jugador. Se muestra para pagar, cobrar y comprar |
| **Título de propiedad** | 22       | Una por cada casilla del tablero. Se muestra al caer en ella       |
| **Evento**              | 23       | Cambian el juego: dinero, alquileres, movimientos, cárcel          |

### Fichas y jugadores

| Tarjeta bancaria | Ficha       |
| ---------------- | ----------- |
| B1               | Auto        |
| B2               | Helicóptero |
| B3               | Yate        |
| B4               | Avión       |

### Cómo leer una tarjeta

- Sostenga la tarjeta derecha (vertical) y acerque solo la **franja de barras** del borde superior, de modo que quede horizontal dentro del recuadro de la cámara, con buena luz.
- No hace falta que entre toda la tarjeta: basta con la franja.
- No importa si está al revés: la app detecta la orientación.
- La app confirma la lectura con un sonido. Si una tarjeta no se lee, use **Tarjetas manuales** (sección 9).

---

## 2. Preparar la partida

1. Muestre la tarjeta bancaria de cada jugador. Mostrarla otra vez lo saca de la partida.
2. Se necesitan **al menos 2 jugadores**.
3. Pulse **Empezar**: cada jugador recibe **M1.500**.

En la pantalla principal se ven los saldos de todos, la última acción y, si está activo, el contador de maratón.

**Consultar el saldo:** con la pantalla en reposo, muestre una tarjeta bancaria. Durante unos segundos se ve el efectivo, el patrimonio (efectivo más el precio de compra de sus propiedades) y cada propiedad con su nivel y alquiler actual.

---

## 3. Propiedades y alquileres

### Comprar

1. Al caer en una casilla libre, muestre su **título de propiedad**. La pantalla indica el precio.
2. Muestre la **tarjeta bancaria** del comprador. La propiedad pasa a ser suya en **nivel 1**.
3. Si nadie quiere comprarla, pulse **Subasta** (sección 5).

No se puede comprar si el jugador **está en la cárcel** o **no tiene saldo suficiente**.

### Niveles de alquiler

Cada propiedad tiene un **nivel de 1 a 5**, que se marca en el tablero con las casas. El alquiler depende del nivel.

| Situación                                                  | Qué pasa                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------ |
| Otro jugador cae en su propiedad                           | Paga el alquiler al dueño y **después la propiedad sube +1** |
| El dueño muestra su propia propiedad y su tarjeta bancaria | La propiedad **sube +1** sin cobro                           |
| El dueño está en la cárcel                                 | **No se cobra alquiler** y el nivel no sube                  |

El nivel nunca baja de 1 ni sube de 5.

### Bono de grupo de color

Cuando se compra la última propiedad libre de un grupo de color:

- Si **un solo jugador** tiene todo el grupo: todas las propiedades del grupo suben **+2**.
- Si el grupo está **repartido** entre varios jugadores: todas suben **+1**.

El bono se aplica **una sola vez por grupo** en cada partida.

---

## 4. Esquinas del tablero

| Acción        | Cómo se usa                                                                                                                       | Monto |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----- |
| **Salida**    | Pulse **Salida** y muestre la tarjeta bancaria del jugador que pasó por la salida                                                 | +M200 |
| **Cárcel**    | Pulse **Cárcel** y muestre la tarjeta bancaria del jugador preso para pagar su salida                                             | −M100 |
| **Ubicación** | Pulse **Ubicación**, muestre la tarjeta bancaria (requiere al menos M100), mueva la ficha a cualquier casilla y muestre su título | −M100 |

Después de **Ubicación**, según la casilla de destino:

- **Libre:** se puede comprar o subastar.
- **Propia:** la propiedad sube +1 con la tarjeta bancaria del dueño.
- **De otro jugador:** no pasa nada.

### La cárcel

En el marcador de cada jugador hay botones para la cárcel:

| Botón             | Qué hace                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| **A la cárcel**   | Envía al jugador a la cárcel                                                                        |
| **Sin dobles**    | Registra un intento fallido. Al **tercer intento**, la terminal pide que **ese jugador** pague M100 |
| **Dobles: salir** | Libera al jugador sin pagar                                                                         |

Un jugador en la cárcel **no puede comprar** y **no cobra alquileres**.

---

## 5. Subastas

1. Con una propiedad **libre** en pantalla, pulse **Subasta**.
2. Los jugadores pujan en voz alta. Pulse **+20** o **+100** con cada puja.
3. Hay una cuenta regresiva corta. Cada puja la reinicia.
4. Al terminar:
   - **Sin pujas:** la propiedad queda libre.
   - **Con pujas:** la pantalla muestra **VENDIDO** y el precio. El ganador muestra su tarjeta bancaria y paga la puja.

Mientras hay una subasta en curso, la app **rechaza cualquier otra tarjeta** para que no se pierda por error.

---

## 6. Eventos

Al mostrar una tarjeta de evento, la pantalla la anuncia y pide la tarjeta que haga falta. Si se muestra una tarjeta equivocada, la app explica cuál necesita.

| Tipo de evento         | Qué pide                                                 | Efecto                                                                  |
| ---------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Dinero para dos**    | Dos tarjetas bancarias distintas                         | Cada jugador recibe **+M200**                                           |
| **Moverse**            | Mover la ficha a cualquier propiedad y mostrar su título | Igual que Ubicación, pero sin pagar                                     |
| **Intercambio**        | Un título propio y luego uno de otro jugador             | Las propiedades cambian de dueño. Las casas se quedan en el tablero     |
| **Grupo sube / baja**  | Un título propio                                         | Todas las propiedades con dueño de ese grupo de color suben o bajan 1   |
| **Lado sube / baja**   | Cualquier título                                         | Todas las propiedades con dueño de ese lado del tablero suben o bajan 1 |
| **Fiesta**             | Un título propio                                         | Esa propiedad sube 1 y sus vecinas con dueño bajan 1                    |
| **Máximo**             | Un título propio                                         | La propiedad pasa a **nivel 5**                                         |
| **Mínimo**             | Cualquier título                                         | Si tiene dueño, pasa a **nivel 1**                                      |
| **Pago por propiedad** | Una tarjeta bancaria                                     | Paga **M50 por cada propiedad** que tenga al banco                      |
| **Cárcel**             | La tarjeta bancaria de un jugador                        | Ese jugador va a la cárcel sin pasar por la salida                      |
| **Maratón**            | Nada                                                     | Los **2 próximos alquileres** se cobran a nivel 1                       |
| **Informativo**        | Nada                                                     | Solo un aviso (por ejemplo, todos al parking gratuito). Pulse **Listo** |

**Corregir un evento:** si la pantalla muestra un evento distinto al de la tarjeta, elija el correcto de la lista. La app recuerda la corrección para las próximas partidas.

---

## 7. Pagos, deudas y bancarrota

Todos los cobros pasan por una **cola de pagos**, en orden.

**Si un jugador no puede pagar:**

1. Paga todo el efectivo que tiene. El resto queda como **deuda** con el acreedor (otro jugador o el banco).
2. Mientras la deuda está abierta, **solo se puede entregar propiedades**. Todo lo demás queda bloqueado.
3. El deudor entrega títulos (mostrándolos o tocándolos en pantalla). Cada uno vale su **precio de compra**:
   - **Al banco:** la propiedad queda libre. Quite la casa del tablero.
   - **A otro jugador:** cambia de dueño y conserva su nivel.
4. Si lo entregado supera la deuda, el deudor recibe el **vuelto**.

**Bancarrota:** si el deudor no tiene propiedades para entregar, queda en bancarrota con saldo 0. Si el acreedor era un jugador, el banco le paga lo que faltaba.

---

## 8. Fin de la partida

La partida termina con la **primera bancarrota**.

El ranking ordena a los jugadores restantes por **patrimonio**: efectivo más el precio de compra de sus propiedades. Si hay empate, gana quien tenga **la propiedad más cara**.

**Nueva partida:** desde la pantalla final, empieza otra partida con los mismos jugadores. Desde **Ajustes** se puede reiniciar todo, con confirmación.

---

## 9. Herramientas

### Deshacer

Revierte **la última acción** de dinero: compra, salida, pago de cárcel, ubicación, subida de alquiler o cobro de alquiler.

- Pide confirmación.
- Recuerde devolver casas y tarjetas a su lugar en el tablero.
- No está disponible después de un **evento** o de una **deuda**.

### Recibos e historial

- Después de cada acción aparece un **recibo** con los montos, los saldos y los movimientos de casas que hay que hacer en el tablero.
- El **historial** guarda las últimas 80 acciones, de la más reciente a la más antigua.

### Tarjetas manuales

Botones con las 49 tarjetas. Tocar una equivale a escanearla. Sirve si una tarjeta está dañada, se perdió o no se lee.

### Ajustes

- Sonido y voz (la voz está apagada al inicio).
- **Editor de títulos:** permite cambiar el precio y los cinco alquileres de cada propiedad para que coincidan con sus tarjetas.
- Nueva partida, con confirmación.

---

## Montos de referencia

| Concepto                       | Monto                  |
| ------------------------------ | ---------------------- |
| Dinero inicial                 | M1.500 por jugador     |
| Pasar por la salida            | +M200                  |
| Salir de la cárcel / Ubicación | M100                   |
| Pujas de subasta               | +20 / +100             |
| Evento de dinero para dos      | +M200 cada uno         |
| Evento de pago por propiedad   | M50 por propiedad      |
| Maratón                        | 2 alquileres a nivel 1 |
| Nivel máximo de alquiler       | 5                      |

Los precios y alquileres de cada propiedad están en el [PRD, Apéndice B](PRD.md#appendix-b--deeds-prototype-values) y se pueden ajustar en **Ajustes**.

---

_Proyecto no oficial, sin relación con Hasbro. MONOPOLY es una marca registrada de Hasbro._
