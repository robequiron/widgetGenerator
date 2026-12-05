import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DropdownModule } from 'primeng/dropdown';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputSwitchModule } from 'primeng/inputswitch';
import { InputTextModule } from 'primeng/inputtext';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { MenuModule } from 'primeng/menu';
import { SplitterModule } from 'primeng/splitter';
import { TooltipModule } from 'primeng/tooltip';
import { TreeModule } from 'primeng/tree';
import { JsonViewerComponent } from './components/json-viewer/json-viewer.component';
import { ConfigTreeComponent } from './components/config-tree/config-tree.component';
import { KeyValueEditorComponent } from './components/key-value-editor/key-value-editor.component';
import { NodeEditorComponent } from './components/node-editor/node-editor.component';
import { WidgetGeneratorComponent } from './components/widget-generator/widget-generator.component';

@NgModule({
  declarations: [
    WidgetGeneratorComponent,
    ConfigTreeComponent,
    NodeEditorComponent,
    KeyValueEditorComponent,
    JsonViewerComponent
  ],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    ButtonModule,
    DropdownModule,
    InputNumberModule,
    InputSwitchModule,
    InputTextModule,
    InputTextareaModule,
    MenuModule,
    SplitterModule,
    TooltipModule,
    TreeModule
  ],
  exports: [WidgetGeneratorComponent, KeyValueEditorComponent, JsonViewerComponent]
})
export class WidgetConfigGeneratorModule {}
