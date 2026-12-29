import { PropContract, PropStatement } from '../../shared/models/proportional.model';

export function statementLetter(ordinal: number): string {
  let label = '';
  for (let value = ordinal; value > 0; value = Math.floor((value - 1) / 26))
    label = String.fromCharCode(97 + ((value - 1) % 26)) + label;
  return label;
}

/** Derive proportional labels from period membership, including responses from older API builds. */
export function statementDisplayNumber(contract: PropContract, statement: PropStatement): string {
  const siblings = (contract.statements ?? [])
    .filter(
      (row) => row.periodStart === statement.periodStart && row.periodEnd === statement.periodEnd,
    )
    .sort((a, b) => a.number - b.number || a.id - b.id);
  const index = siblings.findIndex((row) => row.id === statement.id);
  if (index < 0) return statement.displayNumber ?? String(statement.number);
  return index > 0 ? `${siblings[0].number}(${statementLetter(index)})` : String(statement.number);
}
