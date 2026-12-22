/* ============================================================
   Educación — contenido de estudio del panel.
   Solo lectura: sin descargas, sin archivos adjuntos y sin enlaces.
   Resúmenes y diagramas propios a partir de los apuntes del autor
   y de conceptos estándar de análisis técnico.
   ============================================================ */

const Educacion = {
  aviso: 'Material de estudio de solo lectura. No se descarga, no se imprime y no se comparte como archivo.',
  velas: {
    titulo: 'Patrones de velas',
    intro: 'Una vela japonesa resume cuatro precios: apertura, máximo, mínimo y cierre. El cuerpo es la distancia entre apertura y cierre; las mechas muestran hasta dónde llegó el precio. Vela verde: cierre por encima de la apertura; roja: cierre por debajo. Un patrón importa por su contexto: tendencia previa, ubicación y volumen.',
    grupos: [
      {
        id: 'alcista',
        nombre: 'Patrones de movimiento alcista',
        descripcion: 'Aparecen al final de una caída o dentro de una corrección y sugieren que los compradores están tomando el control. Ninguno confirma por sí solo: espera la vela siguiente.',
        items: [
          {
            id: 'martillo',
            nombre: 'Martillo',
            direccion: 'Alcista',
            resumen: 'Cuerpo pequeño arriba, mecha inferior larga y poca mecha superior; aparece tras una caída.',
            identificacion: 'La mecha inferior mide al menos el doble del cuerpo. El cuerpo queda cerca del máximo de la vela, con poca o ninguna mecha superior, después de una tendencia bajista.',
            lectura: 'El precio cayó mucho durante la sesión, pero los compradores lo devolvieron a la zona alta. Es un rechazo de precios bajos y una posible reversión alcista.',
            confirmacion: 'No es una señal por sí solo: espera una vela que cierre por encima del cuerpo y confirma con volumen. El stop suele ir por debajo de la mecha inferior.',
            zona: [3, 4],
            velas: [[80, 72, 84, 70], [72, 62, 75, 60], [62, 52, 65, 50], [49, 52, 54, 30], [52, 60, 62, 50]]
          },
          {
            id: 'penetrante',
            nombre: 'Penetrante',
            direccion: 'Alcista',
            resumen: 'Vela bajista larga seguida de una alcista que abre por debajo y cierra sobre la mitad del cuerpo previo.',
            identificacion: 'Dos velas tras una caída: la primera es roja y larga; la segunda abre por debajo del mínimo de la primera y cierra por encima del punto medio de su cuerpo.',
            lectura: 'Los compradores recuperan más de la mitad de la última caída; la presión vendedora pierde fuerza.',
            confirmacion: 'Vale más si hay volumen y la vela verde cierra cerca de su máximo. Stop bajo el mínimo del patrón; busca seguimiento en la vela siguiente.',
            zona: [2, 3],
            velas: [[80, 72, 82, 70], [72, 62, 75, 60], [62, 40, 64, 38], [36, 56, 58, 34]]
          },
          {
            id: 'martillo-invertido',
            nombre: 'Martillo invertido',
            direccion: 'Alcista',
            resumen: 'Cuerpo pequeño abajo, mecha superior larga; tras una caída.',
            identificacion: 'La mecha superior mide al menos el doble del cuerpo; el cuerpo queda cerca del mínimo, con poca mecha inferior, después de una tendencia bajista.',
            lectura: 'Los compradores intentaron subir con fuerza, aunque los vendedores devolvieron parte. Muestra interés comprador y una posible reversión alcista.',
            confirmacion: 'Necesita confirmación: una vela siguiente que cierre por encima del cuerpo. Si el precio rompe el mínimo de la vela, la señal se debilita.',
            zona: [3, 4],
            velas: [[80, 72, 82, 70], [72, 60, 74, 58], [60, 50, 62, 48], [48, 50, 70, 46], [50, 58, 60, 48]]
          },
          {
            id: 'estrella-manana',
            nombre: 'Estrella de la mañana',
            direccion: 'Alcista',
            resumen: 'Tres velas: roja larga, una pequeña de indecisión y una verde que recupera más de la mitad.',
            identificacion: 'Tras una caída: vela roja larga; una vela pequeña que abre o gira por debajo del cuerpo de la primera; una vela verde que cierra por encima de la mitad del cuerpo de la primera.',
            lectura: 'La caída pierde impulso y el tercer cierre confirma el cambio de control hacia los compradores.',
            confirmacion: 'El cierre de la tercera vela es la confirmación. Stop bajo el mínimo del patrón; volumen creciente mejora la lectura.',
            zona: [1, 3],
            velas: [[80, 60, 82, 58], [56, 55, 58, 54], [56, 72, 74, 54]]
          },
          {
            id: 'envolvente-alcista',
            nombre: 'Envolvente alcista',
            direccion: 'Alcista',
            resumen: 'Una vela verde cuyo cuerpo cubre por completo el cuerpo de la vela roja anterior.',
            identificacion: 'Tras una caída: vela roja y luego verde que abre igual o por debajo del cierre rojo y cierra por encima de la apertura roja; el cuerpo verde envuelve al rojo.',
            lectura: 'Los compradores recuperan todo lo perdido en la vela anterior; posible reversión alcista.',
            confirmacion: 'Cuanto más grande sea la vela verde y mayor el volumen, más fiable. Espera seguimiento y sitúa el stop bajo el mínimo.',
            zona: [1, 2],
            velas: [[80, 72, 82, 70], [62, 48, 64, 46], [45, 66, 68, 43]]
          },
          {
            id: 'tres-soldados',
            nombre: 'Tres soldados blancos',
            direccion: 'Alcista',
            resumen: 'Tres velas verdes largas consecutivas, con cierres cada vez más altos.',
            identificacion: 'Tras una caída o una consolidación: tres velas alcistas seguidas; cada una abre dentro del cuerpo de la anterior (o cerca) y cierra en un máximo nuevo.',
            lectura: 'Compradores sostenidos; puede marcar reversión alcista o continuación de fuerza.',
            confirmacion: 'Cuidado con una subida demasiado vertical (sobrecompra). Espera un retroceso y confirma con volumen; si la tendencia previa era bajista, busca soporte.',
            zona: [1, 3],
            velas: [[50, 46, 52, 44], [47, 56, 58, 46], [53, 64, 66, 52], [60, 72, 74, 59]]
          }
        ]
      },
      {
        id: 'bajista',
        nombre: 'Patrones de movimiento bajista',
        descripcion: 'Aparecen al final de una subida y sugieren que los vendedores están tomando el control. La confirmación y el contexto son tan importantes como en los patrones alcistas.',
        items: [
          {
            id: 'hombre-colgado',
            nombre: 'Hombre colgado',
            direccion: 'Bajista',
            resumen: 'Misma forma que el martillo, pero al final de una tendencia alcista.',
            identificacion: 'Cuerpo pequeño arriba, mecha inferior larga y poca mecha superior; aparece tras varios cierres al alza.',
            lectura: 'Aunque el precio recorrió mucho hacia arriba, los vendedores lo devolvieron hacia abajo. La tendencia alcista puede estar agotándose.',
            confirmacion: 'Requiere confirmación bajista: vela siguiente roja o cierre bajo el cuerpo. Si el precio sigue subiendo, la señal se invalida.',
            zona: [3, 4],
            velas: [[28, 38, 40, 26], [38, 48, 50, 36], [48, 58, 60, 46], [58, 60, 62, 40], [59, 52, 61, 50]]
          },
          {
            id: 'estrella-fugaz',
            nombre: 'Estrella fugaz',
            direccion: 'Bajista',
            resumen: 'Cuerpo pequeño abajo y mecha superior larga, al final de una subida.',
            identificacion: 'Misma forma que el martillo invertido, pero tras una tendencia alcista. El cuerpo queda cerca del mínimo y la mecha superior es larga.',
            lectura: 'Los compradores llevaron el precio arriba, pero los vendedores lo rechazaron y lo devolvieron cerca del cierre; posible agotamiento alcista.',
            confirmacion: 'Necesita una vela siguiente que cierre por debajo del cuerpo. Stop sobre la mecha superior. Cuidado con falsas señales en tendencias fuertes.',
            zona: [3, 4],
            velas: [[30, 40, 42, 28], [40, 50, 52, 38], [50, 62, 64, 48], [62, 60, 80, 58], [60, 52, 62, 50]]
          },
          {
            id: 'envolvente-bajista',
            nombre: 'Envolvente bajista',
            direccion: 'Bajista',
            resumen: 'Una vela roja cuyo cuerpo cubre por completo el cuerpo verde anterior.',
            identificacion: 'Tras una subida: vela verde y luego roja que abre igual o por encima del cierre verde y cierra por debajo de la apertura verde.',
            lectura: 'Los vendedores recuperan lo ganado en la vela previa; posible reversión bajista.',
            confirmacion: 'Mayor cuerpo y mayor volumen refuerzan la señal. Espera seguimiento; stop sobre el máximo del patrón.',
            zona: [1, 2],
            velas: [[30, 42, 44, 28], [50, 64, 66, 48], [68, 46, 70, 44]]
          },
          {
            id: 'estrella-atardecer',
            nombre: 'Estrella del atardecer',
            direccion: 'Bajista',
            resumen: 'Tres velas: verde larga, una pequeña de indecisión y una roja que pierde más de la mitad.',
            identificacion: 'Tras una subida: vela verde larga; una vela pequeña que gira por encima del cuerpo; una vela roja que cierra por debajo de la mitad del cuerpo de la primera.',
            lectura: 'El impulso alcista se detiene y los vendedores toman el control; posible reversión bajista.',
            confirmacion: 'El cierre de la tercera vela confirma. Stop sobre el máximo del patrón; volumen creciente ayuda.',
            zona: [1, 3],
            velas: [[40, 60, 62, 38], [62, 64, 66, 60], [63, 48, 65, 46]]
          },
          {
            id: 'tres-cuervos',
            nombre: 'Tres cuervos negros',
            direccion: 'Bajista',
            resumen: 'Tres velas rojas largas consecutivas, con cierres cada vez más bajos.',
            identificacion: 'Tras una subida: tres velas bajistas seguidas; cada una abre dentro del cuerpo previo y cierra en un mínimo nuevo.',
            lectura: 'Vendedores sostenidos; reversión bajista o continuación de la caída.',
            confirmacion: 'Si el mercado ya cayó mucho, el riesgo de rebote aumenta. Espera confirmación; stop sobre el máximo.',
            zona: [1, 3],
            velas: [[30, 40, 42, 28], [42, 32, 43, 30], [35, 25, 36, 23], [28, 18, 29, 16]]
          },
          {
            id: 'cubierta-nube',
            nombre: 'Cubierta de nube oscura',
            direccion: 'Bajista',
            resumen: 'Vela verde larga seguida de una roja que abre por encima y cierra bajo la mitad del cuerpo.',
            identificacion: 'Tras una subida: vela verde; la siguiente abre por encima del máximo verde y cierra por debajo del punto medio del cuerpo verde.',
            lectura: 'Los vendedores recuperan más de la mitad de la subida; posible cambio de control.',
            confirmacion: 'Vale más con volumen y si la vela roja cierra cerca de su mínimo. Stop sobre el máximo.',
            zona: [1, 2],
            velas: [[40, 62, 64, 38], [66, 48, 68, 46]]
          }
        ]
      },
      {
        id: 'continuacion',
        nombre: 'Patrones de velas de continuación',
        descripcion: 'El documento agrupa aquí las figuras de indecisión y las formaciones de tres velas. Doji y trompos son neutrales por sí solos; las formaciones triples retoman la dirección de la tendencia.',
        items: [
          {
            id: 'doji',
            nombre: 'Doji',
            direccion: 'Neutral',
            resumen: 'Apertura y cierre casi iguales: el cuerpo es una línea y las mechas muestran la lucha.',
            identificacion: 'Cuerpo muy pequeño o inexistente, con mechas superior e inferior variables. Puede aparecer tras una subida o una caída.',
            lectura: 'Indecisión: compradores y vendedores no lograron imponerse. Por sí solo es neutral; al final de una tendencia puede avisar de un giro.',
            confirmacion: 'Espera una vela que rompa el máximo o el mínimo del doji para elegir dirección. Forma parte de patrones como la estrella de la mañana o la del atardecer.',
            zona: [1, 1],
            velas: [[35, 45, 47, 33], [50, 50, 58, 42], [50, 42, 52, 40]]
          },
          {
            id: 'trompos',
            nombre: 'Trompos',
            direccion: 'Neutral',
            resumen: 'Cuerpo corto y centrado entre dos mechas largas de tamaño similar.',
            identificacion: 'Cuerpo pequeño, mecha superior y mecha inferior largas y equilibradas; aparece después de una subida o una caída.',
            lectura: 'Indecisión y consolidación: el control del mercado se equilibra. Puede ser una pausa antes de una continuación o un aviso de agotamiento.',
            confirmacion: 'Necesita confirmación: espera la ruptura del rango del trompo. El contexto de tendencia y el volumen mandan.',
            zona: [0, 2],
            velas: [[44, 47, 60, 35], [50, 47, 62, 36], [48, 52, 64, 38]]
          },
          {
            id: 'triple-bajista',
            nombre: 'Triple formación bajista',
            direccion: 'Bajista',
            resumen: 'Vela roja larga, tres velas verdes pequeñas y otra vela roja que retoma la caída.',
            identificacion: 'Dentro de una tendencia bajista: vela roja grande; tres velas verdes cortas que corrigen; otra vela roja que cierra en un mínimo nuevo.',
            lectura: 'Los compradores intentaron rebotar, pero no tuvieron fuerza para invertir la tendencia. Es un patrón de continuación bajista.',
            confirmacion: 'Vale más si el último cierre rompe el mínimo del primer tramo y con volumen. Stop sobre el máximo de las tres velas verdes.',
            zona: [0, 4],
            velas: [[80, 62, 82, 60], [63, 66, 68, 61], [64, 67, 69, 62], [65, 68, 70, 64], [68, 52, 70, 50]]
          },
          {
            id: 'triple-alcista',
            nombre: 'Triple formación alcista',
            direccion: 'Alcista',
            resumen: 'Vela verde larga, tres velas rojas pequeñas y otra vela verde que retoma la subida.',
            identificacion: 'Dentro de una tendencia alcista: vela verde grande; tres velas rojas cortas de corrección; otra vela verde que cierra en un máximo nuevo.',
            lectura: 'Los vendedores no logran revertir la subida; los compradores retoman el control. Es un patrón de continuación alcista.',
            confirmacion: 'Vale más si el último cierre supera el máximo del primer tramo y con volumen. Stop bajo el mínimo de las tres velas rojas.',
            zona: [0, 4],
            velas: [[25, 45, 47, 23], [44, 41, 46, 40], [42, 39, 44, 38], [40, 37, 42, 36], [38, 56, 58, 36]]
          }
        ]
      }
    ]
  },

  graficos: {
    titulo: 'Patrones gráficos',
    intro: 'Un patrón gráfico es una figura que se forma con los máximos y mínimos del precio. Su utilidad está en el contexto: tendencia previa, volumen y ubicación respecto a soportes y resistencias. La ruptura de una línea clave suele ser la señal; el stop se coloca donde la idea se invalida y el objetivo se estima midiendo el patrón. Los diagramas de abajo son esquemáticos.',
    items: [
      {
        id: 'hch',
        nombre: 'Hombro-cabeza-hombro',
        direccion: 'Bajista',
        tipo: 'Reversión bajista',
        resumen: 'Tres picos: hombro izquierdo, cabeza más alta y hombro derecho más bajo; soporte común en la línea de cuello.',
        identificacion: 'Tendencia alcista previa; el precio forma tres máximos: el central es el más alto; los mínimos entre ellos definen la línea de cuello, aproximadamente horizontal o inclinada.',
        lectura: 'Los compradores ya no logran hacer un máximo más alto. Si el precio cierra bajo la línea de cuello, la tendencia alcista pierde control.',
        confirmacion: 'Entrada tras la ruptura de la línea de cuello, idealmente con volumen; stop por encima del hombro derecho o de la línea; objetivo = distancia de la cabeza a la línea proyectada desde la ruptura.',
        puntos: [[0, 48], [10, 68], [20, 60], [34, 86], [46, 60], [58, 76], [68, 58], [78, 48], [88, 38]],
        niveles: [{ p: 60, desde: 20, hasta: 78, etiqueta: 'Cuello', tipo: 'cuello' }, { p: 34, desde: 68, hasta: 90, etiqueta: 'Objetivo', tipo: 'objetivo' }]
      },
      {
        id: 'hch-inverso',
        nombre: 'Hombro-cabeza-hombro inverso',
        direccion: 'Alcista',
        tipo: 'Reversión alcista',
        resumen: 'Tres valles: hombro izquierdo, cabeza más baja y hombro derecho más alto; resistencia común en la línea de cuello.',
        identificacion: 'Tendencia bajista previa; el precio forma tres mínimos: el central es el más bajo; los máximos entre ellos definen la línea de cuello.',
        lectura: 'Los vendedores ya no logran hacer un mínimo más bajo. Si el precio cierra sobre la línea de cuello, la tendencia bajista pierde control.',
        confirmacion: 'Entrada tras la ruptura de la línea de cuello, idealmente con volumen; stop por debajo del hombro derecho o de la línea; objetivo = distancia de la cabeza a la línea proyectada desde la ruptura.',
        puntos: [[0, 52], [10, 32], [20, 40], [34, 14], [46, 40], [58, 24], [68, 42], [78, 52], [88, 64]],
        niveles: [{ p: 40, desde: 20, hasta: 78, etiqueta: 'Cuello', tipo: 'cuello' }, { p: 66, desde: 68, hasta: 90, etiqueta: 'Objetivo', tipo: 'objetivo' }]
      },
      {
        id: 'doble-techo',
        nombre: 'Doble techo',
        direccion: 'Bajista',
        tipo: 'Reversión bajista',
        resumen: 'Dos máximos al mismo nivel (forma de M) y un mínimo intermedio que define la línea de cuello.',
        identificacion: 'Tendencia alcista previa; el precio toca dos veces una resistencia similar y cae entre ambos intentos. La línea de cuello es el mínimo intermedio.',
        lectura: 'La segunda subida no logra superar la primera: la presión compradora se agota. La ruptura del cuello confirma el cambio.',
        confirmacion: 'Entrada al romper el cuello con volumen; stop sobre el segundo techo o sobre la resistencia; objetivo = altura del patrón proyectada desde el cuello.',
        puntos: [[0, 42], [10, 66], [20, 74], [30, 58], [42, 73], [54, 58], [66, 48], [78, 40]],
        niveles: [{ p: 58, desde: 22, hasta: 76, etiqueta: 'Cuello', tipo: 'cuello' }, { p: 42, desde: 58, hasta: 90, etiqueta: 'Objetivo', tipo: 'objetivo' }]
      },
      {
        id: 'doble-fondo',
        nombre: 'Doble fondo',
        direccion: 'Alcista',
        tipo: 'Reversión alcista',
        resumen: 'Dos mínimos al mismo nivel (forma de W) y un máximo intermedio que define la línea de cuello.',
        identificacion: 'Tendencia bajista previa; el precio toca dos veces un soporte similar y rebota entre ambos intentos. La línea de cuello es el máximo intermedio.',
        lectura: 'La segunda caída no logra superar la primera: la presión vendedora se agota. La ruptura del cuello confirma el cambio.',
        confirmacion: 'Entrada al romper el cuello con volumen; stop bajo el segundo fondo o bajo el soporte; objetivo = altura del patrón proyectada desde el cuello.',
        puntos: [[0, 58], [10, 36], [20, 26], [30, 40], [42, 25], [54, 40], [66, 50], [78, 58]],
        niveles: [{ p: 40, desde: 22, hasta: 76, etiqueta: 'Cuello', tipo: 'cuello' }, { p: 54, desde: 58, hasta: 90, etiqueta: 'Objetivo', tipo: 'objetivo' }]
      },
      {
        id: 'taza-asa',
        nombre: 'Taza con asa',
        direccion: 'Alcista',
        tipo: 'Continuación alcista',
        resumen: 'Un fondo redondeado en forma de taza y un pequeño retroceso en forma de asa; ruptura del borde superior.',
        identificacion: 'Después de una caída o consolidación, el precio forma un valle redondeado (taza), vuelve al nivel de salida y hace un pequeño retroceso (asa) antes de romper al alza.',
        lectura: 'La taza representa acumulación; el asa es una pausa que sacude a los impacientes. La ruptura del borde superior reanuda la subida.',
        confirmacion: 'Entrada en la ruptura del borde de la taza (o del asa) con volumen; stop bajo el asa o bajo el borde; objetivo = altura de la taza proyectada desde la ruptura.',
        puntos: [[0, 62], [8, 48], [18, 34], [30, 26], [42, 28], [54, 38], [64, 52], [72, 60], [80, 64], [86, 58], [92, 50], [97, 56], [100, 68]],
        niveles: [{ p: 62, desde: 66, hasta: 100, etiqueta: 'Borde / ruptura', tipo: 'cuello' }, { p: 96, desde: 86, hasta: 100, etiqueta: 'Objetivo', tipo: 'objetivo' }]
      },
      {
        id: 'techo-redondeado',
        nombre: 'Techo redondeado',
        direccion: 'Bajista',
        tipo: 'Reversión bajista',
        resumen: 'Una cúpula gradual: los máximos dejan de subir y el precio se desliza hasta perder el soporte.',
        identificacion: 'Tras una subida, el precio dibuja un arco o cúpula con máximos cada vez más planos. La línea de cuello es el soporte que sostiene la figura.',
        lectura: 'El mercado pierde fuerza poco a poco; los compradores dejan de empujar. La ruptura del soporte confirma la tendencia bajista.',
        confirmacion: 'Entrada al romper el cuello con volumen; stop sobre el último máximo del arco; objetivo estimado por la altura de la cúpula proyectada desde la ruptura.',
        puntos: [[0, 34], [10, 48], [20, 62], [30, 72], [40, 78], [50, 80], [60, 76], [70, 64], [80, 50], [90, 38], [100, 30]],
        niveles: [{ p: 58, desde: 20, hasta: 86, etiqueta: 'Cuello', tipo: 'cuello' }, { p: 36, desde: 70, hasta: 100, etiqueta: 'Objetivo', tipo: 'objetivo' }]
      },
      {
        id: 'fondo-redondeado',
        nombre: 'Fondo redondeado',
        direccion: 'Alcista',
        tipo: 'Reversión alcista',
        resumen: 'Un valle gradual: los mínimos dejan de bajar y el precio se recupera hasta superar la resistencia.',
        identificacion: 'Tras una caída, el precio dibuja un arco o plato con mínimos cada vez más planos. La resistencia es el techo de la figura.',
        lectura: 'El mercado deja de caer y los compradores recuperan el control poco a poco. La ruptura de la resistencia confirma el cambio de tendencia.',
        confirmacion: 'Entrada al romper la resistencia con volumen; stop bajo el último mínimo del valle; objetivo estimado por la altura de la cúpula invertida proyectada desde la ruptura.',
        puntos: [[0, 66], [10, 52], [20, 38], [30, 28], [40, 22], [50, 20], [60, 24], [70, 34], [80, 46], [90, 60], [100, 70]],
        niveles: [{ p: 46, desde: 20, hasta: 86, etiqueta: 'Cuello', tipo: 'cuello' }, { p: 72, desde: 80, hasta: 100, etiqueta: 'Objetivo', tipo: 'objetivo' }]
      },
      {
        id: 'triangulo-ascendente',
        nombre: 'Triángulo ascendente',
        direccion: 'Alcista',
        tipo: 'Continuación alcista',
        resumen: 'Resistencia horizontal y mínimos cada vez más altos; el precio se comprime antes de romper al alza.',
        identificacion: 'Tendencia alcista previa; el precio choca varias veces con una resistencia horizontal mientras los mínimos suben. La figura se estrecha hacia la derecha.',
        lectura: 'Los compradores pagan cada vez más alto para entrar, pero la resistencia frena el avance. La ruptura superior muestra demanda acumulada.',
        confirmacion: 'Entrada en la ruptura de la resistencia con volumen; stop bajo el último mínimo o dentro del triángulo; objetivo = altura del triángulo proyectada desde la ruptura. Si rompe el soporte, la idea alcista se invalida.',
        puntos: [[0, 40], [10, 56], [20, 48], [30, 62], [40, 52], [50, 64], [60, 55], [70, 66], [80, 78]],
        niveles: [{ p: 66, desde: 20, hasta: 86, etiqueta: 'Resistencia', tipo: 'cuello' }, { p: 86, desde: 74, hasta: 100, etiqueta: 'Objetivo', tipo: 'objetivo' }],
        tendencias: [[[20, 48], [70, 57]]]
      },
      {
        id: 'triangulo-descendente',
        nombre: 'Triángulo descendente',
        direccion: 'Bajista',
        tipo: 'Continuación bajista',
        resumen: 'Soporte horizontal y máximos cada vez más bajos; el precio se comprime antes de romper a la baja.',
        identificacion: 'Tendencia bajista previa; el precio choca varias veces con un soporte horizontal mientras los máximos bajan. La figura se estrecha hacia la derecha.',
        lectura: 'Los vendedores aceptan cada vez menos por debajo del soporte, mientras los rebotes son más débiles. La ruptura inferior muestra oferta acumulada.',
        confirmacion: 'Entrada en la ruptura del soporte con volumen; stop sobre el último máximo o dentro del triángulo; objetivo = altura del triángulo proyectada desde la ruptura. Si rompe la resistencia, la idea bajista se invalida.',
        puntos: [[0, 60], [10, 50], [20, 62], [30, 44], [40, 56], [50, 44], [60, 52], [70, 44], [80, 32]],
        niveles: [{ p: 44, desde: 20, hasta: 86, etiqueta: 'Soporte', tipo: 'cuello' }, { p: 26, desde: 74, hasta: 100, etiqueta: 'Objetivo', tipo: 'objetivo' }],
        tendencias: [[[20, 62], [60, 49]]]
      },
      {
        id: 'cuna-ascendente',
        nombre: 'Cuña ascendente',
        direccion: 'Bajista',
        tipo: 'Reversión bajista',
        resumen: 'Dos líneas ascendentes que convergen: máximos y mínimos suben, pero el avance pierde fuerza.',
        identificacion: 'Tendencia alcista previa; el precio dibuja máximos y mínimos cada vez más altos dentro de dos líneas que se acercan. La subida se vuelve más lenta.',
        lectura: 'La tendencia alcista se agota: cada avance es más corto. La ruptura de la línea inferior suele anticipar un giro bajista.',
        confirmacion: 'Entrada en la ruptura de la línea inferior, preferiblemente con volumen; stop sobre el último máximo o dentro de la cuña; objetivo = altura de la cuña proyectada desde la ruptura. El material la considera una figura de inversión; úsala con contexto.',
        puntos: [[0, 42], [10, 60], [20, 50], [30, 68], [40, 56], [50, 72], [60, 62], [68, 78], [74, 68], [80, 58], [88, 50]],
        niveles: [{ p: 50, desde: 70, hasta: 100, etiqueta: 'Objetivo', tipo: 'objetivo' }],
        tendencias: [[[10, 60], [68, 78]], [[20, 50], [74, 70]]]
      },
      {
        id: 'cuna-descendente',
        nombre: 'Cuña descendente',
        direccion: 'Alcista',
        tipo: 'Reversión alcista',
        resumen: 'Dos líneas descendentes que convergen: máximos y mínimos bajan, pero la caída pierde fuerza.',
        identificacion: 'Tendencia bajista previa; el precio dibuja máximos y mínimos cada vez más bajos dentro de dos líneas que se acercan. La caída se vuelve más lenta.',
        lectura: 'La tendencia bajista se agota: cada caída es más corta. La ruptura de la línea superior suele anticipar un giro alcista.',
        confirmacion: 'Entrada en la ruptura de la línea superior, preferiblemente con volumen; stop bajo el último mínimo o dentro de la cuña; objetivo = altura de la cuña proyectada desde la ruptura. El material la considera una figura de inversión; úsala con contexto.',
        puntos: [[0, 70], [10, 62], [20, 50], [30, 56], [40, 44], [48, 49], [56, 39], [64, 46], [70, 35], [78, 44], [86, 50], [94, 56]],
        niveles: [{ p: 52, desde: 80, hasta: 100, etiqueta: 'Objetivo', tipo: 'objetivo' }],
        tendencias: [[[10, 62], [64, 46]], [[20, 50], [70, 35]]]
      }
    ]
  },

  riesgo: {
    fuente: 'Basado en el documento «Control de riesgo» de Alejandro Carnevali (The Bull).',
    intro: 'El objetivo no es acertar todas las operaciones, sino sobrevivir a las que fallan. El documento es una guía breve de gestión del riesgo para operaciones de scalping; aquí se resume, se ordena y se conecta con las herramientas del panel. Adáptalo a tu plan y a tu tolerancia.',
    bloques: [
      {
        id: 'disciplina',
        titulo: '1. Disciplina, meta y plan',
        parrafos: [
          'Una metodología consistente empieza por controlar las emociones: ni expectativas altas de ganancia ni miedo a perder el capital o las ganancias ya obtenidas.',
          'Define una meta conservadora y alcanzable. El documento se enfoca en scalping (de minutos a horas) y recomienda estar preparado para esperar a que se cumplan el objetivo o el stop.',
          'Como referencia propone 1 % a 1,5 % por operación o por día en Spot, siempre adaptado a tu plan y tolerancia. No es una promesa ni una regla universal.'
        ],
        lista: [
          'Meta clara: qué buscas y en cuánto tiempo.',
          'Plan escrito: entradas, salidas, riesgo y horario.',
          'Paciencia: el precio no tiene que llegar cuando tú quieres.'
        ]
      },
      {
        id: 'capital',
        titulo: '2. Uso del capital',
        parrafos: [
          'No uses el 100 % del capital en una sola operación: el documento recomienda reservar capital de cobertura para promediar una entrada o aprovechar una caída.',
          'Si usas el 50 % del capital y buscas 1 % sobre esa porción, cada acierto representa 0,5 % del capital total; con el 25 % en cada operación y cuatro operaciones, el impacto por acierto baja a 0,25 % del total. El ejemplo sirve para dimensionar, no para garantizar ganancias.',
          'El tamaño de la posición y el capital reservado deben elegirse antes de entrar, no después de ver la operación en rojo.'
        ],
        lista: [
          'Ninguna operación debe comprometer todo el capital.',
          'Reserva margen para promediar o aprovechar oportunidades.',
          'El tamaño de la posición define cuánto ganas o pierdes en porcentaje del total.'
        ]
      },
      {
        id: 'perdida',
        titulo: '3. Tolerancia a la pérdida y stop loss',
        parrafos: [
          'Antes de entrar, define cuánto estás dispuesto a perder en esa operación. Si no hay una cifra máxima, no hay control.',
          'El stop loss debe ser coherente con esa tolerancia. Con 100 USDT y un objetivo de 1 USDT, sería ilógico arriesgar los 100: puedes fijar un stop de 1 USDT y buscar una relación 1:1.',
          'El documento advierte que un stop demasiado cerca del precio de entrada aumenta las salidas por ruido. El stop se coloca donde la idea se invalida, no a una distancia arbitraria.'
        ],
        lista: [
          'Riesgo por operación definido antes de entrar.',
          'Stop coherente con la volatilidad y la estructura del precio.',
          'No mover el stop para agrandar la pérdida.'
        ]
      },
      {
        id: 'relacion',
        titulo: '4. Relación beneficio/riesgo',
        parrafos: [
          'Con 2:1 (beneficio:riesgo) buscas ganar 2 por cada 1 arriesgado; con 1:1, 1 por cada 1. El documento recomienda 2:1 para scalping y destaca que, con una tasa de acierto del 50 %, los ratios altos compensan las pérdidas.',
          'La tabla siguiente es el ejemplo del documento: con 50 % de acierto y 1.000 USDT en pérdidas totales, el resultado neto pasa de −500 a +2.000 según el ratio. Es ilustrativa y no incluye comisiones ni deslizamiento.'
        ],
        tabla: true
      },
      {
        id: 'gestion',
        titulo: '5. Proteger la operación: mover el stop y orden OCO',
        parrafos: [
          'Si el precio avanza entre la entrada y el objetivo, puedes proteger la operación: cancelar la orden anterior y mover el stop al precio de compra (o a un punto intermedio), manteniendo el objetivo.',
          'El documento muestra una OCO (one-cancels-other): dos órdenes simultáneas, una limitada en el objetivo y una stop-limitada en el stop; cuando una se ejecuta, la otra se cancela.',
          'La disponibilidad y el funcionamiento exacto de las órdenes OCO y Stop-Limit dependen del exchange. El panel no envía órdenes ni conecta claves: este ejemplo es educativo.'
        ],
        oco: true
      },
      {
        id: 'panel',
        titulo: '6. Aplicarlo en Predictor Cripto',
        parrafos: [
          'Usa la Calculadora de posición con tu capital, el riesgo que aceptas por operación y la distancia del stop. Te da un tamaño máximo teórico y la pérdida si el precio toca el stop.',
          'El backtest usa por defecto 2 % de objetivo y 1 % de stop (2:1). Puedes cambiarlos en la tarjeta Estrategia; el backtest aplica comisiones y deslizamiento.',
          'Botsito muestra entrada, stop y objetivo como lectura, no como orden. Antes de operar en real, prueba en demostración o con el bot automático en papel.'
        ],
        lista: [
          'Riesgo por operación: 1 % (o el que hayas definido).',
          'Stop: donde se invalida la idea, no más cerca por impaciencia.',
          'Objetivo: al menos 2 veces el riesgo (2:1) si buscas scalping.',
          'Capital: nunca el 100 % en una sola operación.',
          'Antes de entrar: contexto, volumen y confirmación.',
          'Después de entrar: protege la operación y no muevas el stop en contra.'
        ]
      }
    ],
    tabla: {
      titulo: 'Ejemplo con 50 % de acierto y 1.000 USDT en pérdidas',
      filas: [
        { br: '0,5:1', acierto: '50 %', ganancia: '500', perdida: '1.000', neto: '−500' },
        { br: '0,75:1', acierto: '50 %', ganancia: '750', perdida: '1.000', neto: '−250' },
        { br: '1:1', acierto: '50 %', ganancia: '1.000', perdida: '1.000', neto: '0' },
        { br: '2:1', acierto: '50 %', ganancia: '2.000', perdida: '1.000', neto: '+1.000' },
        { br: '3:1', acierto: '50 %', ganancia: '3.000', perdida: '1.000', neto: '+2.000' }
      ],
      nota: 'Ejemplo del documento. B:R = beneficio buscado por cada unidad de riesgo. No incluye comisiones ni deslizamiento.'
    },
    ejemplo: {
      titulo: 'Ejemplo 2:1 con precio de compra 100 USDT',
      compra: '100 USDT',
      objetivo: '102 USDT (+2 %)',
      stop: '99 USDT (−1 %)',
      gana: '2 USDT',
      pierde: '1 USDT',
      texto: 'Objetivo = 100 × (1 + 2 %) = 102. Stop = 100 × (1 − 1 %) = 99. Si sale por objetivo ganas 2 USDT; si sale por stop pierdes 1 USDT.'
    },
    oco: {
      titulo: 'Ejemplo de orden OCO (según el documento)',
      inicial: {
        titulo: 'Orden inicial: compra en 100 USDT',
        filas: [['Precio (target)', '102 USDT'], ['Stop', '99 USDT'], ['Limit', '98.9 USDT']]
      },
      ajuste: {
        titulo: 'Si el precio llega a 101 USDT',
        filas: [['Precio (target)', '102 USDT'], ['Stop', '100.5 USDT'], ['Limit', '100.4 USDT']]
      },
      texto: 'Una OCO consiste en dos órdenes simultáneas: una limitada (el target) y una stop-limitada (el stop). Si entra el rango del stop, el sistema cancela la limitada y deja activa la stop-limitada. El documento lo muestra como ejemplo en Binance; verifica los tipos de orden disponibles en tu exchange.'
    },
    cierre: 'La idea final del documento: hacer un buen uso del capital y manejar el riesgo con eficiencia mejora los resultados a lo largo del tiempo; el trading es disciplina y constancia. Nada de esto es una garantía de ganancias ni asesoría financiera.'
  },

  estrategias: {
    titulo: 'Estrategias',
    intro: 'El documento «Descripcion de las estrategias» describe cuatro ideas. El panel las implementa con nombres y parámetros propios; aquí las relacionamos para que sepas qué mirar al elegirlas y cómo probarlas en el backtest. La descripción de cada una es conceptual; los números exactos dependen de los parámetros que ajustes.',
    mapeo: [
      ['RSI + Bollinger Bands', 'Bandas de Bollinger + RSI'],
      ['Cruce de EMAs', 'Cruce de EMA'],
      ['Momentum Estrategia', 'Momentum (3 velas)'],
      ['Cambio en el RSI + Bollinger inferior', 'BB + RSI doble filtro']
    ],
    items: [
      {
        id: 'bb',
        nombre: 'Bandas de Bollinger + RSI',
        tipo: 'Reversión',
        idea: 'Combina el RSI (sobrecompra y sobreventa) con las Bandas de Bollinger (precio relativo a su media) para buscar rebotes.',
        documento: 'El documento llama a esta estrategia «RSI + Bollinger Bands». Asume un RSI en zona normal, sin sobrecompra ni sobreventa, y detecta una anomalía cuando el precio cae por debajo de la banda inferior; esa caída se toma como entrada long.',
        panel: 'En el panel, la estrategia compra cuando el precio rebota en la banda inferior con el RSI en zona neutra. Con «Permitir también cortos (espejo)» activado, vende cuando el precio es rechazado en la banda superior con el RSI neutro.',
        parametros: 'bbLen 20 · bbDesv 2 · rsiLen 14 · rsiPiso 40 · rsiTecho 60 · espejo.'
      },
      {
        id: 'ema',
        nombre: 'Cruce de EMA',
        tipo: 'Tendencia',
        idea: 'Dos medias móviles exponenciales (una rápida y una lenta) para seguir la dirección de la tendencia.',
        documento: 'El documento explica que la EMA rápida y la EMA lenta se cruzan: cuando la rápida cruza por encima de la lenta, se abre una operación long. Es una lectura simple de tendencia.',
        panel: 'En el panel, la estrategia pide además que el precio rebote en la EMA lenta: compra cuando la EMA rápida está por encima de la lenta y el precio rebota en la lenta. Con espejo, vende cuando la rápida está por debajo y el precio choca con la lenta desde abajo.',
        parametros: 'emaRapida 10 · emaLenta 50 · espejo.'
      },
      {
        id: 'momento',
        nombre: 'Momentum (3 velas)',
        tipo: 'Impulso',
        idea: 'Mide la velocidad y la dirección del precio para detectar impulso.',
        documento: 'El documento describe el Momentum como un oscilador: cuando se mueve por encima de 100 sugiere tendencia alcista y se opera en long. Es una lectura de impulso, no de precio relativo a una media.',
        panel: 'En el panel, la estrategia se llama «Momentum (3 velas)» y usa una regla de racha: compra cuando hay 3 cierres consecutivos al alza y vende cuando hay 3 cierres consecutivos a la baja. El parámetro «momento» cambia el número de velas. El nombre se conserva, pero la regla no es el oscilador de 100 del documento.',
        parametros: 'momento 3.'
      },
      {
        id: 'bbrsi',
        nombre: 'BB + RSI doble filtro',
        tipo: 'Reversión',
        idea: 'Pide dos condiciones a la vez: un giro del RSI desde sobreventa y una recuperación de la banda inferior de Bollinger.',
        documento: 'El documento la llama «Cambio en el RSI + Bollinger inferior»: si el RSI sube de golpe en la vela actual o en la anterior, uno de los tres valores previos estaba en sobreventa y el precio acaba de cruzar la banda inferior, se compra (long).',
        panel: 'En el panel, la estrategia busca un salto del RSI mayor al 20 % desde sobreventa con el precio recuperando la banda inferior, o un RSI que confirma el giro y un precio que se sostiene sobre la banda. Con espejo, vende cuando el RSI cae desde sobrecompra y el precio pierde la banda superior.',
        parametros: 'bbrsiBB 100 · bbrsiRsi 8 · bbrsiPiso 50 · bbrsiTecho 50 · espejo.'
      }
    ],
    usar: [
      'Elige la estrategia en la tarjeta Estrategia.',
      'Ajusta sus parámetros y observa cómo cambian las Señales.',
      'Revisa el Motor de análisis y prueba la idea en el Backtest.',
      'Botsito combina las cuatro estrategias en su votación, junto con tendencia, estructura, MACD, RSI y los marcos superiores.'
    ],
    nota: 'Las estrategias son reglas técnicas, no garantías. El backtest usa velas cerradas y añade comisiones y deslizamiento; los resultados pasados no garantizan resultados futuros. El panel no ejecuta órdenes.'
  }
};
