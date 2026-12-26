/**
 * Quantities as the API shows them (JSON numbers in the product's unit) and
 * as the database stores them (integers in thousandths of the unit, ADR 0005).
 */

const THOUSANDTHS_PER_UNIT = 1000;

/**
 * The quantity in thousandths, or `null` when it has more than 3 decimal
 * places. 2.5 gives 2500, 0.1 gives 100, 1.0005 gives `null`.
 */
export function toThousandths(quantity: number): number | null {
  const thousandths = Math.round(quantity * THOUSANDTHS_PER_UNIT);
  return fromThousandths(thousandths) === quantity ? thousandths : null;
}

/** A stored quantity or sum in thousandths as a JSON number in the unit. */
export function fromThousandths(thousandths: number): number {
  return thousandths / THOUSANDTHS_PER_UNIT;
}
