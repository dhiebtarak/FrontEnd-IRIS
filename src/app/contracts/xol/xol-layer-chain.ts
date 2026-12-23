import { XolLayer } from '../../shared/models/xol.model';
import { xolLayerAmounts } from './xol-preview';
export function xolLayerChain(layers: readonly XolLayer[]): XolLayer[] {
  let capacity: string | null = null;
  return layers.map((layer, index) => {
    const retention = index > 0 && capacity !== null ? capacity : layer.retention;
    const amounts = xolLayerAmounts(layer.cover, retention, null);
    capacity = amounts.capacity;
    return { ...layer, retention, capacity };
  });
}
