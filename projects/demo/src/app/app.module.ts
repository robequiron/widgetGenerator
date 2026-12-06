import { HttpClientModule } from '@angular/common/http';
import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { DialogModule } from 'primeng/dialog';
import { FHIRPATH_ENGINE, FhirPathEvaluatorModule } from 'fhirpath-evaluator';
import { WidgetConfigGeneratorModule } from 'widget-config-generator';
import { AppComponent } from './app.component';
import { FhirpathJsEngine } from './fhirpath/fhirpath-js.engine';

@NgModule({
  declarations: [AppComponent],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    HttpClientModule,
    DialogModule,
    WidgetConfigGeneratorModule,
    FhirPathEvaluatorModule
  ],
  // Motor del evaluador FHIRPath: cambiar aquí para usar uno propio
  providers: [{ provide: FHIRPATH_ENGINE, useClass: FhirpathJsEngine }],
  bootstrap: [AppComponent]
})
export class AppModule {}
