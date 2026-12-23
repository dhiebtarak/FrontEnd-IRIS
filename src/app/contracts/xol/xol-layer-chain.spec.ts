import { emptyXolLayer } from '../../shared/models/xol.model';
import { xolLayerChain } from './xol-layer-chain';
describe('XOL sequential layer amounts', () => {
  it('propagates preceding capacities through edits and removal without changing cover or source values', () => {
    const layers = [
      { ...emptyXolLayer(), cover: '4000000', retention: '1000000' },
      { ...emptyXolLayer(), cover: '3000000', retention: '0' },
      { ...emptyXolLayer(), cover: '2000000', retention: '0' },
    ];
    const result = xolLayerChain(layers);
    expect(result.map((l) => l.retention)).toEqual(['1000000', '5000000', '8000000']);
    expect(result[2].capacity).toBe('10000000');
    expect(layers[1].retention).toBe('0');
    const changed = xolLayerChain([{ ...result[0], cover: '5000000' }, ...result.slice(1)]);
    expect(changed[2].retention).toBe('9000000');
    const removed = xolLayerChain([changed[0], changed[2]]);
    expect(removed[1].retention).toBe('6000000');
    expect(removed[1].capacity).toBe('8000000');
    expect(removed[1].cover).toBe('2000000');
  });
});
