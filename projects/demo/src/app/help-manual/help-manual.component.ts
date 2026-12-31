import { Component, ElementRef, ViewChild } from '@angular/core';

import { HelpSection } from '../models/help-section.model';
import { HELP_SECTIONS } from './help-sections';

/** Manual de ayuda: el índice y la sección elegida. El contenido está en `help-sections.ts`. */
@Component({
  selector: 'app-help-manual',
  templateUrl: './help-manual.component.html',
  styleUrls: ['./help-manual.component.scss'],
})
export class HelpManualComponent {
  readonly sections: HelpSection[] = HELP_SECTIONS;
  selectedSection: HelpSection = HELP_SECTIONS[0];
  @ViewChild('content') content?: ElementRef<HTMLElement>;

  selectSection(section: HelpSection): void {
    this.selectedSection = section;
    // Cada sección se empieza a leer por arriba.
    if (this.content) {
      this.content.nativeElement.scrollTop = 0;
    }
  }
}
