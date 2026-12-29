import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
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
import { JsonViewerModule } from '@robequiron/json-viewer';
import { ConfigTreeComponent } from './components/config-tree/config-tree.component';
import { KeyValueEditorComponent } from './components/key-value-editor/key-value-editor.component';
import { NodeEditorComponent } from './components/node-editor/node-editor.component';
import { ValueListComponent } from './components/value-list/value-list.component';
import { WidgetGeneratorComponent } from './components/widget-generator/widget-generator.component';

@NgModule({
  declarations: [
    WidgetGeneratorComponent,
    ConfigTreeComponent,
    NodeEditorComponent,
    KeyValueEditorComponent,
    ValueListComponent
  ],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    AutoCompleteModule,
    ButtonModule,
    DropdownModule,
    InputNumberModule,
    InputSwitchModule,
    InputTextModule,
    InputTextareaModule,
    MenuModule,
    SplitterModule,
    TooltipModule,
    TreeModule,
    JsonViewerModule
  ],
  exports: [WidgetGeneratorComponent, KeyValueEditorComponent]
})
export class WidgetConfigGeneratorModule {}
