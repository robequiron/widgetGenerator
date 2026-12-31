import { HttpClientModule } from '@angular/common/http';
import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { DialogModule } from 'primeng/dialog';
import { FHIRPATH_ENGINE, FhirPathEvaluatorModule } from '@robequiron/fhirpath-evaluator';
import { WidgetConfigGeneratorModule } from '@robequiron/widget-config-generator';
import { AppComponent } from './app.component';
import { BoldTextPipe } from './help-manual/bold-text.pipe';
import { HelpManualComponent } from './help-manual/help-manual.component';
import { FhirpathJsEngine } from './fhirpath/fhirpath-js.engine';

@NgModule({
  declarations: [AppComponent, HelpManualComponent, BoldTextPipe],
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
