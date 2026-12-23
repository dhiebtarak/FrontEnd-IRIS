import { CommonModule } from '@angular/common';
import { Component, input } from '@angular/core';
import { XolAdjustment } from '../../shared/models/xol.model';
import { ContractStyleDirective } from '../shared/contract-style.directive';
import { xolDecimalLabel } from './xol-preview';
@Component({
  selector: 'app-xol-adjustment-table',
  standalone: true,
  imports: [CommonModule, ContractStyleDirective],
  template: `<div contractStyle="scroll">
    <table contractStyle="table" aria-label="Layer year-end adjustments">
      <thead>
        <tr>
          @for (title of columns; track title) {
            <th contractStyle="column">{{ title }}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (row of adjustments(); track row.id) {
          <tr>
            <td contractStyle="cell">{{ row.createdAt | date: 'dd/MM/yyyy HH:mm' : 'UTC' }}</td>
            <td contractStyle="cell">{{ row.currencyCode }}</td>
            <td contractStyle="cell">{{ amount(row.epi) }}</td>
            <td contractStyle="cell">{{ amount(row.achievedPremium) }}</td>
            <td contractStyle="cell">{{ amount(row.adjustableRatePct) }}%</td>
            <td contractStyle="cell">{{ amount(row.mdp) }}</td>
            <td contractStyle="cell">{{ amount(row.grossAdjustedPremium) }}</td>
            <td contractStyle="cell">{{ amount(row.additionalPremium) }}</td>
          </tr>
        } @empty {
          <tr>
            <td colspan="8" contractStyle="cell">No year-end adjustment recorded.</td>
          </tr>
        }
      </tbody>
    </table>
  </div>`,
})
export class XolAdjustmentTableComponent {
  readonly adjustments = input<XolAdjustment[]>([]);
  readonly columns = [
    'Recorded (UTC)',
    'Currency',
    'EPI (100%)',
    'Achieved premium (100%)',
    'Adjustable rate',
    'MDP (100%)',
    'Adjusted premium (100%)',
    'Additional premium (100%)',
  ];
  readonly amount = xolDecimalLabel;
}
