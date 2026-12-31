import { Pipe, PipeTransform } from '@angular/core';

import { HelpTextPart } from '../models/help-section.model';

/** Separa un texto en trozos normales y en negrita, que van entre `**`. */
@Pipe({ name: 'boldText' })
export class BoldTextPipe implements PipeTransform {
  transform(text: string): HelpTextPart[] {
    // Al partir por los `**`, los trozos impares son los que estaban dentro.
    return text.split('**').map((part, index) => ({ text: part, isBold: index % 2 === 1 }));
  }
}
