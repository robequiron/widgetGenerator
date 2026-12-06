import {
  Component,
  EventEmitter,
  Inject,
  Input,
  OnChanges,
  OnDestroy,
  Optional,
  Output,
  SimpleChanges
} from '@angular/core';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { FHIRPATH_ENGINE, FhirPathEngine } from './fhirpath-engine';

/** Resultado de la última evaluación. */
export interface FhirPathEvaluation {
  /** Colección resultado (vacía si hubo error). */
  result: unknown[];
  /** Mensaje de error, o null si fue bien. */
  error: string | null;
  /** Tiempo de la evaluación en milisegundos. */
  timeMs: number;
}

/**
 * Evaluador de expresiones FHIRPath: escribes la expresión y el recurso,
 * y ves el resultado al momento, con el número de elementos, el tiempo y los errores.
 */
@Component({
  selector: 'fpe-evaluator',
  templateUrl: './fhirpath-evaluator.component.html',
  styleUrls: ['./fhirpath-evaluator.component.scss']
})
export class FhirPathEvaluatorComponent implements OnChanges, OnDestroy {
  /** Expresión inicial. */
  @Input() expression = '';
  /** Recurso inicial (objeto JSON). */
  @Input() resource: unknown = null;
  /** Variables de entorno (%nombre) que se pasan al motor. */
  @Input() environment: Record<string, unknown> = {};
  /**
   * Niveles del recurso desplegados al mostrarlo. Por defecto, todo desplegado
   * (Infinity); se pueden plegar bloques a mano.
   */
  @Input() resourceDepth = Infinity;
  /** Muestra los botones "Usar expresión" y "Cancelar". */
  @Input() showActions = true;
  @Input() applyText = 'Usar expresión';
  @Input() cancelText = 'Cancelar';

  /** Cada vez que cambia la expresión escrita. */
  @Output() readonly expressionChange = new EventEmitter<string>();
  /** Cada vez que cambia el recurso (solo si es JSON válido). */
  @Output() readonly resourceChange = new EventEmitter<unknown>();
  /** Al pulsar "Usar expresión": la expresión actual. */
  @Output() readonly apply = new EventEmitter<string>();
  @Output() readonly cancel = new EventEmitter<void>();
  /** Tras cada evaluación. */
  @Output() readonly evaluated = new EventEmitter<FhirPathEvaluation>();

  evaluation: FhirPathEvaluation | null = null;
  evaluating = false;
  /** Si el recurso se está editando (en el visor JSON). */
  editingResource = false;

  /** Recurso actual sobre el que se evalúa (el inicial o el último aplicado). */
  currentResource: unknown = null;
  private readonly changes$ = new Subject<void>();
  private readonly sub: Subscription;
  /** Para descartar resultados de evaluaciones anteriores que lleguen tarde (motores asíncronos). */
  private run = 0;

  constructor(@Optional() @Inject(FHIRPATH_ENGINE) readonly engine: FhirPathEngine | null) {
    this.sub = this.changes$.pipe(debounceTime(300)).subscribe(() => this.evaluate());
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['resource']) {
      this.currentResource = this.resource;
    }
    this.changes$.next();
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  onExpressionInput(value: string): void {
    this.expression = value;
    this.expressionChange.emit(value);
    this.changes$.next();
  }

  /**
   * Recurso editado y aplicado en el visor JSON. El visor ya comprueba que sea
   * JSON válido y sin claves repetidas antes de emitirlo.
   */
  onResourceEdit(resource: unknown): void {
    this.currentResource = resource;
    this.resourceChange.emit(resource);
    this.evaluate();
  }

  /** Cmd/Ctrl + Enter en la expresión: usarla. */
  onExpressionKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && this.showActions) {
      event.preventDefault();
      this.apply.emit(this.expression);
    }
  }

  /** Evalúa ahora (sin esperar a que se deje de escribir). */
  async evaluate(): Promise<void> {
    const expression = this.expression.trim();
    if (!this.engine || !expression) {
      this.evaluation = null;
      return;
    }
    const run = ++this.run;
    this.evaluating = true;
    const start = performance.now();
    let evaluation: FhirPathEvaluation;
    try {
      const result = await this.engine.evaluate(this.currentResource ?? {}, expression, this.environment);
      evaluation = { result: Array.isArray(result) ? result : [result], error: null, timeMs: performance.now() - start };
    } catch (e) {
      evaluation = { result: [], error: e instanceof Error ? e.message : String(e), timeMs: performance.now() - start };
    }
    if (run !== this.run) return; // llegó otra evaluación más reciente
    this.evaluating = false;
    this.evaluation = evaluation;
    this.evaluated.emit(evaluation);
  }
}
