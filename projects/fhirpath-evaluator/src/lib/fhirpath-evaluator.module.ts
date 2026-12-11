import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { JsonViewerModule } from '@robequiron/json-viewer';
import { FhirPathEvaluatorComponent } from './fhirpath-evaluator.component';

@NgModule({
  declarations: [FhirPathEvaluatorComponent],
  imports: [CommonModule, JsonViewerModule],
  exports: [FhirPathEvaluatorComponent]
})
export class FhirPathEvaluatorModule {}
