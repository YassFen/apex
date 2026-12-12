# Versión de PC (≥1024 px, `lg:`) — referencia

Tomada de la app de gestión de proyectos del dueño (vista de escritorio). La versión de teléfono NO cambia: todo lo de aquí va detrás de `lg:` (y `xl:` / `2xl:` para pantallas grandes).

## Principios
1. **Usa todo el ancho.** Nada de una columna de `max-w-2xl` centrada en PC. El contenido llena el espacio a la derecha del menú lateral (240 px) con un margen que crece con la pantalla (`lg:px-8 xl:px-10`). Límite suave solo en monitores enormes (`2xl:max-w-[1600px]`).
2. **Cabecera de página**: título grande a la izquierda (fecha o sección y una bajada chica en gris) y **acciones a la derecha** en la misma fila (botones/píldoras: "Personalizar", "Registrar", "Nuevo WOD"…). En PC no hay botón "+" flotante: las acciones están en la cabecera.
3. **Franja de cifras (KPIs)**: 4–6 cifras grandes en una fila (`grid-cols-4`/`grid-cols-6`), pegadas en un solo bloque redondeado (separación de 4 px), número grande de peso normal, etiqueta chica gris debajo; cada cifra puede ser un link.
4. **Tablero de 12 columnas** (`grid-cols-12 gap-3.5`): cada módulo ocupa `col-span-3|4|6|8|12` según su contenido. En "Personalizar" el usuario puede cambiar el ancho de cada módulo en PC (S=3, M=4, L=6, XL=8, Completo=12) además de ordenarlo y ocultarlo. En teléfono sigue siendo una columna.
5. **Mini-gadget**: tarjeta con ícono redondo + título chico arriba, cifra grande (30–44 px, peso normal) con un mini gráfico (barras o anillo) a la derecha, y pie con etiqueta y una pastilla de variación ("+5 %"). Hover: sube 2 px y aparece una flecha "ir".
6. **Listas → tablas** en PC: filas con columnas alineadas, cabecera, filtros en una fila arriba (búsqueda ancha + selects + botones), y al tocar una fila se abre un **panel lateral derecho** (detalle) en vez de navegar a otra pantalla cuando tenga sentido.
7. **Dos paneles** para editar: formulario a la izquierda y vista previa en vivo a la derecha (ej. Publicar WOD).
8. **Calendarios en grilla** de 7 columnas en PC (semana completa visible), no una tira deslizable.
9. **Banners**: en PC no son un carrusel deslizable de tarjetas anchas; se muestran como una fila de 2–3 tarjetas compactas o como una franja destacada dentro del tablero.
10. Mantener toda la identidad APEX: tokens de color, Geist, títulos anchos en mayúsculas (`font-wide`), tarjetas planas `bg-p` redondeadas, píldoras blancas para la acción principal, temas claro/oscuro y Cristal.
