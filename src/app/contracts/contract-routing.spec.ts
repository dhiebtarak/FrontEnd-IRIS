import { Route } from '@angular/router';
import { firstValueFrom, isObservable } from 'rxjs';
import { routes } from '../app.routes';
import { pendingChangesGuard } from '../shared/guards/pending-changes.guard';
import { workspaceGuard } from '../shared/guards/workspace.guard';
import { FacultativeInformationComponent } from './facultative-information/facultative-information.component';
import { ContractOverviewComponent } from './contract-overview/contract-overview.component';
import { ProportionalContractComponent } from './proportional/proportional-contract.component';
import { XolContractComponent } from './xol/xol-contract.component';

describe('Integrated contract routes', () => {
  const front = routes.find(route => route.path === 'workspace/reassurance/front-officer')!;
  const back = routes.find(route => route.path === 'workspace/reassurance/back-officer')!;
  async function component(route: Route) {
    if (route.component) return route.component;
    const loaded = route.loadComponent!();
    const result = isObservable(loaded) ? await firstValueFrom(loaded) : await loaded;
    return typeof result === 'object' && 'default' in result ? result.default : result;
  }

  it.each([
    ['contracts/new/facultative', FacultativeInformationComponent],
    ['contracts/new/proportional/:kind', ProportionalContractComponent],
    ['contracts/proportional/:contractId', ProportionalContractComponent],
    ['contracts/new/xol', XolContractComponent],
    ['contracts/xol/:contractId', XolContractComponent],
  ])('loads the correct guarded Front Officer form for %s', async (path, expected) => {
    const matching = front.children!.filter(route => route.path === path);
    expect(matching).toHaveLength(1);
    expect(await component(matching[0])).toBe(expected);
    expect(matching[0].canDeactivate).toContain(pendingChangesGuard);
    expect(front.canActivateChild).toContain(workspaceGuard);
  });

  it.each([
    ['contracts/proportional/:contractId', ProportionalContractComponent],
    ['contracts/xol/:contractId', XolContractComponent],
  ])('keeps Back Officer %s read-only and within its workspace guard', async (path, expected) => {
    const route = back.children!.find(route => route.path === path)!;
    expect(await component(route)).toBe(expected);
    expect(route.data).toMatchObject({ workspace: 'back-office', readonly: true });
    expect(back.canActivateChild).toContain(workspaceGuard);
  });

  it('preserves both facultative overview URL forms and both treaty follow-up routes', async () => {
    expect(await component(front.children!.find(route => route.path === 'contracts/new/overview')!)).toBe(ContractOverviewComponent);
    for (const path of ['contracts/:contractId/overview', 'contracts/overview']) {
      const route = back.children!.find(route => route.path === path)!;
      expect(await component(route)).toBe(ContractOverviewComponent);
      expect(route.data?.['readonly']).toBe(true);
    }
    expect(await component(back.children!.find(route => route.path === 'contracts/proportional-closings')!)).toBeTruthy();
    expect(await component(back.children!.find(route => route.path === 'xol-installments')!)).toBeTruthy();
  });
});
