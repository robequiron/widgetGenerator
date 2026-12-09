import { Component, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { MenuItem } from 'primeng/api';
import { Menu } from 'primeng/menu';
import { addButtonLabel, deprecationOf } from '../../core/schema-utils';
import { AddRequest, ConfigTreeNode } from '../../models/tree.model';
import { WidgetConfigStore } from '../../services/widget-config.store';

/** Panel izquierdo: árbol de la configuración con "+" en los arrays y papelera en sus elementos. */
@Component({
  selector: 'wg-config-tree',
  templateUrl: './config-tree.component.html'
})
export class ConfigTreeComponent {
  @Input() nodes: ConfigTreeNode[] = [];
  @Input() selection: ConfigTreeNode | null = null;

  @Output() readonly nodeSelect = new EventEmitter<ConfigTreeNode>();
  @Output() readonly add = new EventEmitter<AddRequest>();
  @Output() readonly remove = new EventEmitter<ConfigTreeNode>();
  @Output() readonly expandedChange = new EventEmitter<{ key: string; expanded: boolean }>();

  @ViewChild('addMenu') addMenu?: Menu;
  menuItems: MenuItem[] = [];

  constructor(private readonly store: WidgetConfigStore) {}

  onSelect(node: ConfigTreeNode): void {
    this.nodeSelect.emit(node);
  }

  onToggle(node: ConfigTreeNode, expanded: boolean): void {
    this.expandedChange.emit({ key: node.key, expanded });
  }

  onAddClick(event: Event, node: ConfigTreeNode): void {
    event.stopPropagation();
    const options = node.data.addOptions;
    if (options.length === 1) {
      this.add.emit({ node, option: options[0] });
      return;
    }
    // Varios tipos posibles (oneOf): se elige en un menú.
    this.menuItems = options.map(option => ({
      label: option.label,
      icon: option.icon,
      command: () => this.add.emit({ node, option })
    }));
    this.addMenu?.toggle(event);
  }

  onRemoveClick(event: Event, node: ConfigTreeNode): void {
    event.stopPropagation();
    this.remove.emit(node);
  }

  /** Aviso si el nodo es una propiedad obsoleta ("deprecated": true). */
  deprecation(node: ConfigTreeNode): string | null {
    return deprecationOf(node.data.schema);
  }

  addTooltip(node: ConfigTreeNode): string {
    const options = node.data.addOptions;
    return options.length === 1
      ? addButtonLabel(this.store.schema, node.data.schema, options[0].label)
      : 'Añadir…';
  }
}
