import { HelpSection } from '../models/help-section.model';

/** Contenido de la ayuda general. Para ampliarla se añade una sección, o un bloque a una que ya existe. */
export const HELP_SECTIONS: HelpSection[] = [
  {
    id: 'primeros-pasos',
    title: 'Primeros pasos',
    blocks: [
      {
        text:
          'Con esta aplicación se crea la configuración JSON de un widget sin escribirla a mano. Los apartados y los ' +
          'campos salen del esquema que esté cargado.',
        steps: [
          'Elige **Archivo > Abrir configuración…** para seguir con una que ya tienes, o **Archivo > Nueva configuración** para empezar otra.',
          'Selecciona un apartado en **Estructura**, a la izquierda.',
          'Rellena sus campos en **Edición**, a la derecha. El JSON del centro cambia a la vez.',
          'Pulsa **Aplicar** para guardarla y ver el widget en la **Vista previa**.',
        ],
      },
      {
        heading: 'Los paneles',
        notes: [
          'Las flechas dobles de cada panel lo contraen, y la franja que queda lo vuelve a abrir.',
          'El botón de la derecha de **Vista previa** deja solo el widget en pantalla.',
          'Arrastra la línea que separa dos paneles para cambiar su tamaño.',
        ],
      },
    ],
  },
  {
    id: 'ficheros',
    title: 'Esquema y configuración',
    blocks: [
      {
        heading: 'Configuración',
        text: 'Es el JSON que estás editando. Su nombre sale en la barra de arriba.',
        notes: [
          'Lo que cambias se recuerda solo en la aplicación. En el fichero abierto se escribe al pulsar **Aplicar**.',
          '**Archivo > Nueva configuración** pregunta antes, porque se pierde la actual.',
          'Para guardar una copia en otro fichero, usa el botón **Descargar** del panel **JSON**.',
        ],
      },
      {
        heading: 'Esquema',
        text: 'Dice qué se puede configurar. La aplicación trae uno, y se puede usar otro.',
        notes: [
          '**Archivo > Cargar esquema…** abre el fichero principal. Los que use tienen que estar en su carpeta o en una de dentro.',
          '**Archivo > Usar el esquema de la aplicación** vuelve al incluido.',
          'El último esquema se recuerda, y cada uno guarda su propia configuración.',
        ],
      },
    ],
  },
  {
    id: 'editar',
    title: 'Editar',
    blocks: [
      {
        heading: 'Estructura',
        notes: [
          'El **+** de una lista añade un elemento. Si puede ser de varios tipos, se elige en un menú.',
          'La papelera, que sale al pasar el ratón, quita ese elemento.',
          'El buscador filtra los apartados por su nombre.',
        ],
      },
      {
        heading: 'Campos',
        notes: [
          'El asterisco rojo marca lo obligatorio.',
          'Un interruptor en **sin definir** no se escribe en el JSON.',
          'Algunos campos aparecen o desaparecen según el valor de otros.',
          'En los campos FHIRPath, el botón de al lado abre el evaluador para probar la expresión con un recurso.',
        ],
      },
      {
        heading: 'JSON',
        notes: [
          'Al pulsar una clave se selecciona su apartado.',
          'El lápiz permite cambiar el JSON a mano.',
        ],
      },
    ],
  },
  {
    id: 'vista-previa',
    title: 'Vista previa',
    blocks: [
      {
        text: 'Enseña la aplicación que pinta el widget, que tiene que estar en marcha en la dirección de la barra de arriba.',
        steps: [
          'Escribe la dirección, por ejemplo **http://localhost:4200**, y pulsa Enter.',
          'Abre con **Archivo > Abrir configuración…** el fichero que lee esa aplicación.',
          'Haz los cambios y pulsa **Aplicar**, o Ctrl + S (Cmd + S en Mac): se guarda el fichero y se recarga la vista previa.',
        ],
        notes: [
          'Sin una configuración abierta, **Aplicar** no tiene dónde guardar.',
          '**Ver > Recargar vista previa** la vuelve a cargar sin guardar.',
        ],
      },
    ],
  },
  {
    id: 'errores',
    title: 'Errores',
    blocks: [
      {
        text: 'La barra de arriba dice si la configuración es válida o cuántos errores tiene.',
        notes: [
          'Los apartados con errores salen en rojo en **Estructura**.',
          'El detalle está encima del JSON. Al pulsar un error se va a su apartado.',
          'Con errores también se puede guardar.',
        ],
      },
    ],
  },
];
